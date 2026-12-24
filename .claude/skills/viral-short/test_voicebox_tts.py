"""Runs voicebox_tts.py against a fake Voicebox that speaks the documented /v1 API.

    python test_voicebox_tts.py
"""
import array
import io
import json
import math
import os
import socket
import subprocess
import sys
import tempfile
import threading
import unittest
import wave
import array
import random
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import voicebox_tts as vt  # noqa: E402

TOOL = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'voicebox_tts.py')
RATE = 24000
LEAD, TONE, TAIL = 0.1, 0.5, 0.2          # each fake line: silence, speech, silence


def fake_line():
    n = lambda s: int(s * RATE)  # noqa: E731
    frames = [0] * n(LEAD) + [int(16000 * math.sin(2 * math.pi * 220 * i / RATE)) or 1 for i in range(n(TONE))] + [0] * n(TAIL)
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE)
        w.writeframes(b''.join(f.to_bytes(2, 'little', signed=True) for f in frames))
    return buf.getvalue()


class FakeVoicebox(BaseHTTPRequestHandler):
    requests = []

    def log_message(self, *a):
        pass

    def reply(self, code, body, ctype='application/json'):
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == '/v1/audio/voices':
            data = [{'id': 'p1', 'object': 'voice', 'name': 'Me', 'language': 'en', 'engine': 'qwen', 'kind': 'cloned'}]
            return self.reply(200, json.dumps({'object': 'list', 'data': data}).encode())
        self.reply(404, b'{}')

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        FakeVoicebox.requests.append((dict(self.headers), body))
        if body.get('voice') != 'Me':
            err = {'error': {'message': f"Voice '{body.get('voice')}' is not a Voicebox voice.", 'type': 'invalid_request_error',
                             'param': 'voice', 'code': 'voice_not_found'}}
            return self.reply(400, json.dumps(err).encode())
        self.reply(200, fake_line(), 'audio/wav')


class VoiceboxTTS(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(('127.0.0.1', 0), FakeVoicebox)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.url = f'http://127.0.0.1:{cls.server.server_address[1]}'

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()

    def setUp(self):
        FakeVoicebox.requests.clear()
        self.dir = tempfile.mkdtemp()
        self.lines = ['Cats were never meant to be pets.', 'So did they choose us?', 'Not exactly.']
        json.dump(self.lines, open(os.path.join(self.dir, 'script.json'), 'w'))

    def run_tool(self, *args, url=None):
        env = dict(os.environ, VOICEBOX_URL=url or self.url)
        return subprocess.run([sys.executable, TOOL, *args], cwd=self.dir, env=env, capture_output=True, text=True, timeout=60)

    def audible_gap(self, *args):
        r = self.run_tool('Me', *args)
        self.assertEqual(r.returncode, 0, r.stderr)
        m = json.load(open(os.path.join(self.dir, 'audio', 'lines.json')))
        return m[1]['start'] - (m[0]['start'] + m[0]['dur'])

    def test_the_gap_after_the_hook_counts_the_quiet_kept_at_the_take_edges(self):
        want = vt.pause_before(self.lines[0], self.lines[1], 1, False, hinto='mabilis')
        quick = self.audible_gap('--hinto', 'mabilis')
        self.assertTrue(.18 <= quick <= .32, quick)                   # was .07 s over the injected pause
        self.assertAlmostEqual(quick, want, delta=.012)
        # kuwento keeps adding the whole pause on top of the edges, as it always did
        self.assertAlmostEqual(self.audible_gap(), vt.pause_before(self.lines[0], self.lines[1], 1, False) + .07, delta=.012)
        # the natural pace counts the edges as mabilis does
        self.assertAlmostEqual(self.audible_gap('--hinto', 'natural'),
                               vt.pause_before(self.lines[0], self.lines[1], 1, False, hinto='natural'), delta=.012)

    def test_reads_the_lines_in_takes_and_assembles_one_voiceover(self):
        r = self.run_tool('Me', '--speed', '1.2', '--instructions', 'punchy')
        self.assertEqual(r.returncode, 0, r.stderr)
        # the hook alone, then lines 1 and 2 in one take; the fake's take has no pause where line 1 ends, so those two
        # are read again one by one
        self.assertEqual([b['input'] for _, b in FakeVoicebox.requests],
                         [self.lines[0], f'{self.lines[1]} {self.lines[2]}', self.lines[1], self.lines[2]])
        headers, body = FakeVoicebox.requests[0]
        self.assertEqual(body, {'model': 'tts-1', 'voice': 'Me', 'input': self.lines[0], 'response_format': 'wav',
                                'speed': 1.2, 'instructions': 'punchy'})
        self.assertEqual(headers.get('X-Voicebox-Client-Id'), 'viral-short')

        with wave.open(os.path.join(self.dir, 'audio', 'vo_voicebox.wav')) as w:
            self.assertEqual((w.getnchannels(), w.getsampwidth(), w.getframerate()), (1, 2, RATE))
            total = w.getnframes() / RATE
        line = TONE + 0.02 + 0.05                       # speech plus the kept 20 ms lead-in and 50 ms tail
        gap1 = vt.pause_before(self.lines[0], self.lines[1], 1, False)      # the beat after the hook
        gap2 = vt.pause_before(self.lines[1], self.lines[2], 2, False)      # after the question
        self.assertAlmostEqual(total, 3 * line + gap1 + gap2, delta=0.01)
        meta = json.load(open(os.path.join(self.dir, 'audio', 'lines.json')))
        self.assertEqual([m['text'] for m in meta], self.lines)
        self.assertEqual({m['voice'] for m in meta}, {'Me'})
        self.assertAlmostEqual(meta[1]['start'], line + gap1 + 0.02, delta=0.015)   # where line 1's speech starts
        self.assertAlmostEqual(meta[1]['dur'], TONE, delta=0.015)

    def test_a_voice_tag_is_never_read_aloud(self):
        json.dump(['Hook.', '[lola] Sino ’yan?'], open(os.path.join(self.dir, 'script.json'), 'w', encoding='utf-8'))
        r = self.run_tool('Me')
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual([b['input'] for _, b in FakeVoicebox.requests], ['Hook.', 'Sino ’yan?'])
        meta = json.load(open(os.path.join(self.dir, 'audio', 'lines.json'), encoding='utf-8'))
        self.assertEqual(meta[1]['text'], 'Sino ’yan?')

    def test_unknown_voice_shows_voiceboxs_message(self):
        r = self.run_tool('Nobody')
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("Voicebox error 400: Voice 'Nobody' is not a Voicebox voice.", r.stderr)
        self.assertFalse(os.path.exists(os.path.join(self.dir, 'audio', 'vo_voicebox.wav')))

    def test_voicebox_closed(self):
        s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
        r = self.run_tool('Me', url=f'http://127.0.0.1:{port}')
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('Open the Voicebox app', r.stderr)

    def test_list(self):
        r = self.run_tool('--list')
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn('p1', r.stdout)
        self.assertIn('Me', r.stdout)


# --- take planning and timing, without a server ---

FS = 32767


def sound(seconds, level, seed=1):
    """noise at a fraction of full scale: speech at 0.3, a breath at 0.004, silence at 0"""
    rnd = random.Random(seed)
    return array.array('h', (int(rnd.uniform(-1, 1) * level * FS) for _ in range(int(seconds * RATE))))


def join(*parts):
    out = array.array('h')
    for p in parts:
        out.extend(p)
    return out


class Tags(unittest.TestCase):
    def test_a_tag_names_the_voice_and_leaves_the_words(self):
        self.assertEqual(vt.split_tag('[lola] Sino ’yan?'), ('lola', 'Sino ’yan?', ''))
        self.assertEqual(vt.split_tag('[Batang-Lalaki]  Lola!'), ('batang-lalaki', 'Lola!', ''))

    def test_a_tag_may_carry_how_the_line_is_acted(self):
        self.assertEqual(vt.split_tag('[lola|scared,  whispering] Sino ’yan?'), ('lola', 'Sino ’yan?', 'scared, whispering'))
        self.assertEqual(vt.split_tag('[ginoo-2 | furious, shouting ]  Sino?'), ('ginoo-2', 'Sino?', 'furious, shouting'))
        self.assertEqual(vt.split_tag('[lola|] Sino?'), ('lola', 'Sino?', ''))

    def test_a_line_without_a_tag_is_the_narrator(self):
        self.assertEqual(vt.split_tag('Walang tauhan dito.'), (None, 'Walang tauhan dito.', ''))
        self.assertEqual(vt.split_tag('Sabi niya [raw] ay totoo.'), (None, 'Sabi niya [raw] ay totoo.', ''))

    def test_a_character_speaks_in_the_tagalog_voice_of_that_name(self):
        self.assertEqual(vt.voice_for('lola', 'voxcpm:lalaki'), 'voxcpm:lola')
        self.assertEqual(vt.voice_for(None, 'voxcpm:lalaki'), 'voxcpm:lalaki')

    def test_with_another_narrator_the_narrator_reads_the_character_lines(self):
        # the character voices live on the Tagalog voice server only, at its own sample rate
        self.assertEqual(vt.voice_for('lola', 'kokoro:am_michael'), 'kokoro:am_michael')


class FakeEleven(BaseHTTPRequestHandler):
    """ElevenLabs as its API reference documents it: the month's characters, and text to speech (PCM)."""
    requests = []
    refuse = None                 # an HTTP status every request gets, to test the PC's voices taking over
    refuse_after = None           # or the number of lines read before it starts refusing
    left = 10000                  # this month's characters left

    def log_message(self, *a):
        pass

    def reply(self, code, body, ctype='application/json'):
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def refused(self):
        return self.reply(FakeEleven.refuse, json.dumps({'detail': {'status': 'quota_exceeded', 'message': 'No characters left'}}).encode())

    def do_GET(self):
        FakeEleven.requests.append((self.path, {k.lower(): v for k, v in self.headers.items()}, None))
        if FakeEleven.refuse:
            return self.refused()
        if self.path == '/v1/user/subscription':
            return self.reply(200, json.dumps({'tier': 'free', 'character_count': 10000 - FakeEleven.left,
                                               'character_limit': 10000}).encode())
        self.reply(404, b'{}')

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        FakeEleven.requests.append((self.path, {k.lower(): v for k, v in self.headers.items()}, body))
        spoken = sum(p.startswith('/v1/text-to-speech/') for p, _, _ in FakeEleven.requests)
        if FakeEleven.refuse_after is not None and spoken > FakeEleven.refuse_after:
            FakeEleven.refuse = 401
        if FakeEleven.refuse:
            return self.refused()
        if self.path.startswith('/v1/text-to-speech/'):
            wav = fake_line()
            pcm = wav[44:]                        # the same tone as the fake Voicebox, without its header
            return self.reply(200, pcm, 'audio/pcm')
        self.reply(404, b'{}')


class FakeTagalog(FakeVoicebox):
    """The PC's Tagalog voice server: every voxcpm:* voice speaks."""
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        FakeVoicebox.requests.append((dict(self.headers), body))
        self.reply(200, fake_line(), 'audio/wav')


class ElevenLabsVoices(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.servers = [ThreadingHTTPServer(('127.0.0.1', 0), h) for h in (FakeEleven, FakeTagalog)]
        for srv in cls.servers:
            threading.Thread(target=srv.serve_forever, daemon=True).start()
        cls.eleven, cls.tagalog = (f'http://127.0.0.1:{srv.server_address[1]}' for srv in cls.servers)

    @classmethod
    def tearDownClass(cls):
        for srv in cls.servers:
            srv.shutdown()

    def setUp(self):
        FakeEleven.requests.clear()
        FakeEleven.refuse = FakeEleven.refuse_after = None
        FakeEleven.left = 10000
        FakeVoicebox.requests.clear()
        self.dir = tempfile.mkdtemp()
        self.lines = ['Hatinggabi na nang may kumatok.', '[lolo] Sino ’yan?', '[batang-lalaki] Ako po, Lolo!',
                      'Walang sumagot.', '[lolo] Sino ’yan, sabi ko!']
        json.dump(self.lines, open(os.path.join(self.dir, 'script.json'), 'w', encoding='utf-8'))

    def run_tool(self, *args, key='sk_test_key_0123456789abcdef', narrator='voxcpm:kuwentista'):
        env = dict(os.environ, TAGALOG_VOICE_URL=self.tagalog, ELEVENLABS_URL=self.eleven)
        env.pop('ELEVENLABS_API_KEY', None)
        if key:
            env['ELEVENLABS_API_KEY'] = key
        return subprocess.run([sys.executable, TOOL, narrator, *args], cwd=self.dir, env=env, capture_output=True, text=True, timeout=60)

    def meta(self):
        return json.load(open(os.path.join(self.dir, 'audio', 'lines.json'), encoding='utf-8'))

    def speech(self):
        return [(p, b) for p, _, b in FakeEleven.requests if p.startswith('/v1/text-to-speech/')]

    def test_with_a_key_the_grown_up_characters_read_with_elevenlabs_and_the_narrator_and_the_children_with_the_pc(self):
        r = self.run_tool('--speed', '1.15')
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertFalse(any(p.startswith('/v1/text-to-voice') or p.startswith('/v1/voices/add') for p, _, _ in FakeEleven.requests),
                         'no voice is designed or added to the account')
        self.assertTrue(all(h.get('xi-api-key') == 'sk_test_key_0123456789abcdef' for _, h, _ in FakeEleven.requests))
        by_voice = {}
        for p, b in self.speech():
            self.assertIn(f'?output_format=pcm_{vt.ELEVEN_RATE}', p)
            by_voice.setdefault(p.split('/')[3].split('?')[0], []).append(b['text'])
            self.assertEqual(b['model_id'], vt.ELEVEN_MODEL)
            self.assertEqual(b['voice_settings']['speed'], 1.02)    # 1.15 x ELEVEN_PACE: as fast as the PC's voices
        self.assertEqual(set(by_voice), {vt.ELEVEN_CAST['lolo']})
        self.assertIn('Sino ’yan?', by_voice[vt.ELEVEN_CAST['lolo']])
        self.assertEqual([m['voice'] for m in self.meta()],
                         ['voxcpm:kuwentista', 'elevenlabs:lolo', 'voxcpm:batang-lalaki', 'voxcpm:kuwentista', 'elevenlabs:lolo'])
        self.assertEqual(sorted({b['voice'] for _, b in FakeVoicebox.requests}), ['voxcpm:batang-lalaki', 'voxcpm:kuwentista'])
        with wave.open(os.path.join(self.dir, 'audio', 'vo_voicebox.wav')) as w:
            self.assertEqual(w.getframerate(), RATE, 'ElevenLabs is brought to the PC voice\'s own rate')

    def test_elevenlabs_is_sent_tay_spelled_tai_so_it_never_says_tey_and_the_captions_keep_tay(self):
        lines = ['Umuwi na si Tatay.', '[babae] Tay, nasa bahay na po kayo?', '[lolo] Okay lang, anak. May birthday ka bukas.']
        json.dump(lines, open(os.path.join(self.dir, 'script.json'), 'w', encoding='utf-8'))
        r = self.run_tool()
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(sorted(b['text'] for _, b in self.speech()),
                         ['Okay lang, anak. Mai birthday ka bukas.', 'Tai, nasa bahai na po kayo?'])
        self.assertEqual([m['text'] for m in self.meta()], [vt.split_tag(t)[1] for t in lines], 'the captions keep the real spelling')

    def test_an_acting_note_goes_to_the_pc_voice_and_is_never_read_or_sent_to_elevenlabs(self):
        self.lines = ['Hatinggabi na.', '[batang-babae|scared, whispering] Sino ’yan?', '[lolo|angry, shouting] Buksan mo!',
                      '[batang-babae] Ikaw ba ’yan?']
        json.dump(self.lines, open(os.path.join(self.dir, 'script.json'), 'w', encoding='utf-8'))
        r = self.run_tool()
        self.assertEqual(r.returncode, 0, r.stderr)
        pc = [(b['voice'], b['input'], b.get('instructions')) for _, b in FakeVoicebox.requests]
        self.assertIn(('voxcpm:batang-babae', 'Sino ’yan?', 'scared, whispering'), pc)
        self.assertIn(('voxcpm:batang-babae', 'Ikaw ba ’yan?', None), pc, 'a line without a note is read as before')
        self.assertEqual([b['text'] for _, b in self.speech()], ['Buksan mo!'])
        self.assertNotIn('instructions', self.speech()[0][1])
        self.assertEqual([m['text'] for m in self.meta()], ['Hatinggabi na.', 'Sino ’yan?', 'Buksan mo!', 'Ikaw ba ’yan?'])

    def test_when_the_pc_reads_the_reel_instead_of_elevenlabs_its_lines_keep_their_notes(self):
        json.dump(['Hatinggabi na.', '[lolo|angry, shouting] Buksan mo!'], open(os.path.join(self.dir, 'script.json'), 'w', encoding='utf-8'))
        FakeEleven.left = 3
        r = self.run_tool()
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(self.speech(), [])
        self.assertIn(('voxcpm:lolo', 'Buksan mo!', 'angry, shouting'),
                      [(b['voice'], b['input'], b.get('instructions')) for _, b in FakeVoicebox.requests])

    def test_without_a_key_nothing_goes_to_elevenlabs(self):
        r = self.run_tool(key='')
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(FakeEleven.requests, [])
        self.assertEqual({m['voice'] for m in self.meta()}, {'voxcpm:kuwentista', 'voxcpm:lolo', 'voxcpm:batang-lalaki'})

    def test_a_reel_the_months_characters_cannot_cover_is_read_by_the_pc_without_spending_any(self):
        FakeEleven.left = 20
        r = self.run_tool()
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn('characters left', r.stderr)
        self.assertEqual(self.speech(), [])
        self.assertEqual({m['voice'] for m in self.meta()}, {'voxcpm:kuwentista', 'voxcpm:lolo', 'voxcpm:batang-lalaki'})

    def test_when_elevenlabs_says_no_the_pcs_own_voices_read_the_reel_and_it_is_still_made(self):
        FakeEleven.refuse = 401
        r = self.run_tool()
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn('ElevenLabs', r.stderr)
        self.assertNotIn('sk_test_key', r.stderr + r.stdout, 'the key is never printed')
        self.assertEqual({m['voice'] for m in self.meta()}, {'voxcpm:kuwentista', 'voxcpm:lolo', 'voxcpm:batang-lalaki'})
        self.assertEqual(len(self.speech()), 1, 'asked once, then left alone')

    def test_when_elevenlabs_stops_partway_the_whole_reel_is_read_again_by_the_pc_so_no_voice_changes_midway(self):
        FakeEleven.refuse_after = 1               # the first [lolo] line is read, the second refused
        r = self.run_tool()
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual({m['voice'] for m in self.meta()}, {'voxcpm:kuwentista', 'voxcpm:lolo', 'voxcpm:batang-lalaki'})
        self.assertEqual(len(self.meta()), len(self.lines))

    def test_which_voice_reads_a_line(self):
        self.assertEqual(vt.voice_for('lolo', 'kokoro:am_michael', eleven=True), 'kokoro:am_michael', 'an English narrator reads it all')
        self.assertEqual(vt.voice_for(None, 'voxcpm:kuwentista', eleven=True), 'voxcpm:kuwentista', 'the narrator is the PC\'s')
        self.assertEqual(vt.voice_for(None, 'voxcpm:lolo', eleven=True), 'voxcpm:lolo', 'whichever PC voice narrates')
        self.assertEqual(vt.voice_for('lolo', 'voxcpm:kuwentista', eleven=True), 'elevenlabs:lolo')
        self.assertEqual(vt.voice_for('ginoo-2', 'voxcpm:kuwentista', eleven=True), 'elevenlabs:ginoo-2')
        self.assertEqual(vt.voice_for('lola', 'voxcpm:kuwentista', eleven=True), 'elevenlabs:lola', 'the owner\'s pick, 2026-12-22')
        self.assertEqual(vt.voice_for('babae', 'voxcpm:kuwentista', eleven=True), 'elevenlabs:babae')
        for pc in ('batang-babae', 'batang-lalaki-2', 'multo'):
            self.assertEqual(vt.voice_for(pc, 'voxcpm:kuwentista', eleven=True), f'voxcpm:{pc}')
        self.assertEqual(vt.voice_for('lolo', 'voxcpm:kuwentista'), 'voxcpm:lolo')

    def test_every_elevenlabs_character_is_a_pc_voice_with_its_own_default_voice(self):
        here = os.path.join(os.path.dirname(TOOL), '..', '..', '..', 'voice', 'voices')
        self.assertEqual(set(vt.ELEVEN_CAST), {'lolo', 'lolo-2', 'lola', 'lola-2', 'babae', 'babae-2', 'ginoo', 'ginoo-2'})
        if os.path.isdir(here):
            for name in vt.ELEVEN_CAST:
                self.assertTrue(os.path.exists(os.path.join(here, f'{name}.wav')), f'{name} is a PC voice')
        self.assertEqual(len(set(vt.ELEVEN_CAST.values())), len(vt.ELEVEN_CAST), 'no two voices share one')
        self.assertTrue(all(len(v) == 20 and v.isalnum() for v in vt.ELEVEN_CAST.values()))


class Spoken(unittest.TestCase):
    """ElevenLabs' voices learned English, where "Tay" is "tey": a Tagalog word ending in -ay is sent spelled -ai."""
    def test_a_tagalog_ay_ending_is_spelled_ai_in_any_case(self):
        self.assertEqual(vt.spoken('Tay, Nay! TATAY, nasa bahay si Inday; may buhay pa.'),
                         'Tai, Nai! TATAI, nasa bahai si Indai; mai buhai pa.')

    def test_before_trailing_dots_its_a_is_long_or_elevenlabs_cuts_it_to_tey(self):
        self.assertEqual(vt.spoken('Tay… para sa akin po ba ’to?'), 'Taai… para sa akin po ba ’to?')
        self.assertEqual(vt.spoken('Nay... gutom na po ako.'), 'Naai... gutom na po ako.')
        self.assertEqual(vt.spoken('Okay… sige.'), 'Okay… sige.')

    def test_english_words_ay_alone_and_ay_inside_a_word_stay(self):
        for text in ('Okay lang.', 'Happy birthday, Ray!', 'Sa Friday, mag-play tayo.', 'X-ray', 'Ay, naku!',
                     'Kayo at tayo.'):
            self.assertEqual(vt.spoken(text), text)
        self.assertEqual(vt.spoken('sumakay'), 'sumakai')

    def test_a_pc_voice_gets_only_nay_and_tay_alone_respelled(self):
        self.assertEqual(vt.pc_spoken('Nay, ako ’to. ’Tay… Opo, nay!'), 'Nai, ako ’to. Tai… Opo, nai!')
        for text in ('Si Nanay at si Tatay, nasa bahay.', 'Inay, may tao po.', 'Buhay pa, tayo na.'):
            self.assertEqual(vt.pc_spoken(text), text)


class LongNotes(unittest.TestCase):
    def test_a_note_longer_than_the_voice_takes_ends_at_a_whole_phrase(self):
        self.assertEqual(vt.fit_note('scared, whispering'), 'scared, whispering')
        for note in ('very scared, whispering, ' * 40, 'takot ' * 100, 'x' * 500):
            short = vt.fit_note(note)
            self.assertTrue(0 < len(short) <= vt.NOTE_MAX)
            self.assertTrue(note.startswith(short))
        self.assertTrue(vt.fit_note('very scared, whispering, ' * 40).endswith(('scared', 'whispering')))


class Takes(unittest.TestCase):
    def test_lines_in_one_voice_share_a_take_and_the_hook_stands_alone(self):
        n, lola = 'voxcpm:lalaki', 'voxcpm:lola'
        items = [(n, 'Hook.', ''), (n, 'Isa.', ''), (n, 'Dalawa.', ''), (n, 'Tatlo.', ''), (n, 'Apat.', ''),
                 (lola, 'Sino ’yan?', ''), (n, 'Lima.', '')]
        self.assertEqual(vt.takes(items), [[0], [1, 2, 3], [4], [5], [6]])

    def test_an_acted_line_is_a_take_of_its_own(self):
        lola = 'voxcpm:lola'
        items = [('n', 'Hook.', ''), (lola, 'Sino ’yan?', ''), (lola, 'Anong oras na?', 'angry'), (lola, 'Ah!', ''),
                 (lola, 'Ah!', 'scared'), (lola, 'Ha?', 'scared')]
        self.assertEqual(vt.takes(items), [[0], [1], [2], [3], [4], [5]])

    def test_a_take_stops_before_it_runs_too_long(self):
        n = 'voxcpm:lalaki'
        long = ' '.join(['salita'] * 25)
        self.assertEqual(vt.takes([(n, 'Hook.', ''), (n, long, ''), (n, long, ''), (n, 'Maikli.', '')]), [[0], [1], [2, 3]])


class Pauses(unittest.TestCase):
    def test_the_hook_gets_a_beat_after_it(self):
        self.assertGreaterEqual(vt.pause_before('Hook ito.', 'Si Efren ay bata pa.', 1, False), .36)

    def test_a_turn_in_the_story_gets_a_longer_pause(self):
        plain = vt.pause_before('Umuwi siya.', 'Kumain siya.', 5, False)
        turn = vt.pause_before('Umuwi siya.', 'Pero walang tao sa bahay.', 5, False)
        self.assertGreater(turn, plain)
        self.assertGreaterEqual(turn, .46)

    def test_pauses_are_never_long_and_come_out_the_same_every_run(self):
        for i in range(1, 40):
            p = vt.pause_before('Bakit?…', 'Kasi wala na siya.', i, True)
            self.assertLessEqual(p, .7)
            self.assertEqual(p, vt.pause_before('Bakit?…', 'Kasi wala na siya.', i, True))


class QuickPauses(unittest.TestCase):
    """--hinto mabilis: 0.18-0.32 s between sentences; the functions' own default (kuwento) is unchanged."""

    def test_default_is_unchanged(self):
        cases = [('Hook ito.', 'Si Efren ay bata pa.', 1, False, .46),('Umuwi siya.', 'Kumain siya.', 5, False, .4),
                 ('Umuwi siya.', 'Pero walang tao.', 5, False, .56)]
        for prev, nxt, i, nv, base in cases:
            expect = round(min(max(base, .42 if nv else 0), .7) + ((i * 37) % 9 - 4) / 100, 3)
            self.assertEqual(vt.pause_before(prev, nxt, i, nv), vt.pause_before(prev, nxt, i, nv, hinto='kuwento'))
            self.assertAlmostEqual(vt.pause_before(prev, nxt, i, nv), expect, places=3)
        self.assertEqual(vt.line_rest('Bakit?', 'Kasi wala.', 4), vt.line_rest('Bakit?', 'Kasi wala.', 4, hinto='kuwento'))
        self.assertAlmostEqual(vt.line_rest('Umuwi siya.', 'Kumain siya.', 5), .4 + ((5 * 53) % 7 - 3) / 100, places=3)

    def test_mabilis_stays_in_range(self):
        ends = ['Umuwi siya.', 'Bakit?', 'Grabe!', 'Hindi ko alam…', 'Hindi ko alam...']
        nxts = ['Kumain siya.', 'Pero walang tao.', 'Kasi wala na.']
        for i in range(1, 60):
            for e in ends:
                for n in nxts:
                    for nv in (False, True):
                        p = vt.pause_before(e, n, i, nv, hinto='mabilis')
                        self.assertTrue(.18 <= p <= .32, (e, n, i, p))
                    r = vt.line_rest(e, n, i, hinto='mabilis')
                    self.assertTrue(.18 <= r <= .32, (e, n, i, r))

    def test_mabilis_question_and_turn_sit_higher_and_it_is_not_flat(self):
        for i in range(1, 60):
            plain = vt.pause_before('Umuwi siya.', 'Kumain siya.', i, False, hinto='mabilis')
            self.assertGreater(vt.pause_before('Bakit?', 'Kumain siya.', i, False, hinto='mabilis'), plain)
            self.assertGreater(vt.pause_before('Umuwi siya.', 'Pero wala.', i, False, hinto='mabilis'), plain)
            self.assertGreater(vt.pause_before('Hindi ko alam…', 'Kumain siya.', i, False, hinto='mabilis'), plain)
            self.assertGreater(vt.line_rest('Umuwi siya.', 'Pero wala.', i, hinto='mabilis'),
                               vt.line_rest('Umuwi siya.', 'Kumain siya.', i, hinto='mabilis'))
            for end in ('Bakit?', 'Grabe!', 'Hindi ko alam…', 'Hindi ko alam...'):    # the top of the range, like a turn
                self.assertEqual(vt.pause_before(end, 'Kumain siya.', i, False, hinto='mabilis'),
                                 vt.pause_before('Umuwi siya.', 'Pero wala.', i, False, hinto='mabilis'))
                self.assertEqual(vt.line_rest(end, 'Kumain siya.', i, hinto='mabilis'),
                                 vt.line_rest('Umuwi siya.', 'Pero wala.', i, hinto='mabilis'))
                self.assertGreaterEqual(vt.pause_before(end, 'Kumain siya.', i, False, hinto='mabilis'), .28)
        self.assertGreater(len({vt.pause_before('Umuwi siya.', 'Kumain siya.', i, False, hinto='mabilis')
                                for i in range(1, 30)}), 3)

    def test_mabilis_is_quicker_than_kuwento_and_repeatable(self):
        for i in range(1, 30):
            a = vt.pause_before('Umuwi siya.', 'Kumain siya.', i, False, hinto='mabilis')
            self.assertLess(a, vt.pause_before('Umuwi siya.', 'Kumain siya.', i, False))
            self.assertEqual(a, vt.pause_before('Umuwi siya.', 'Kumain siya.', i, False, hinto='mabilis'))


class NaturalPauses(unittest.TestCase):
    """--hinto natural (every Tagalog story but a scary one or a Drama, since 2026-12-21): a person telling a story, about 0.34 s between sentences and
    never over 0.52 s, between the rushed mabilis and the slow kuwento."""
    ENDS = ['Umuwi siya.', 'Bakit?', 'Grabe!', 'Hindi ko alam…', 'Hindi ko alam...']
    NEXT = ['Kumain siya.', 'Pero walang tao.', 'Kasi wala na.']

    def test_natural_stays_in_range(self):
        for i in range(1, 60):
            for e in self.ENDS:
                for n in self.NEXT:
                    for nv in (False, True):
                        p = vt.pause_before(e, n, i, nv, hinto='natural')
                        self.assertTrue(.3 <= p <= .52, (e, n, i, p))
                    r = vt.line_rest(e, n, i, hinto='natural')
                    self.assertTrue(.29 <= r <= .5, (e, n, i, r))

    def test_a_question_a_trailing_dots_a_turn_and_another_voice_rest_longer_and_it_is_not_flat(self):
        for i in range(1, 60):
            plain = vt.pause_before('Umuwi siya.', 'Kumain siya.', i, False, hinto='natural')
            for prev, nxt, nv in (('Bakit?', 'Kumain siya.', False), ('Grabe!', 'Kumain siya.', False),
                                  ('Hindi ko alam…', 'Kumain siya.', False), ('Umuwi siya.', 'Pero wala.', False),
                                  ('Umuwi siya.', 'Kumain siya.', True)):
                self.assertGreater(vt.pause_before(prev, nxt, i, nv, hinto='natural'), plain, (prev, nxt, nv))
            rest = vt.line_rest('Umuwi siya.', 'Kumain siya.', i, hinto='natural')
            self.assertGreater(vt.line_rest('Bakit?', 'Kumain siya.', i, hinto='natural'), rest)
            self.assertGreater(vt.line_rest('Umuwi siya.', 'Pero wala.', i, hinto='natural'), rest)
        self.assertGreater(len({vt.pause_before('Umuwi siya.', 'Kumain siya.', i, False, hinto='natural')
                                for i in range(1, 30)}), 3)

    def test_natural_sits_between_mabilis_and_kuwento_and_is_repeatable(self):
        for i in range(1, 30):
            n = vt.pause_before('Umuwi siya.', 'Kumain siya.', i, False, hinto='natural')
            self.assertGreater(n, vt.pause_before('Umuwi siya.', 'Kumain siya.', i, False, hinto='mabilis'))
            self.assertLessEqual(n, vt.pause_before('Umuwi siya.', 'Kumain siya.', i, False) + .03)
            self.assertEqual(n, vt.pause_before('Umuwi siya.', 'Kumain siya.', i, False, hinto='natural'))

    def test_a_too_long_pause_inside_a_take_is_cut_down_to_the_natural_rest(self):
        rate = 1000
        samples = array.array('h', [9000] * 1000 + [0] * 1500 + [9000] * 1000)      # 1.5 s of quiet between two lines
        out, spans = vt.breathe(samples, rate, [(0.0, 1.0), (2.5, 3.5)], ['Umuwi siya.', 'Kumain siya.'], 3, 'natural')
        self.assertAlmostEqual(spans[1][0] - spans[0][1], vt.line_rest('Umuwi siya.', 'Kumain siya.', 4, 'natural'),
                               delta=.012)
        kept, _ = vt.breathe(samples, rate, [(0.0, 1.0), (2.5, 3.5)], ['Umuwi siya.', 'Kumain siya.'], 3, 'kuwento')
        self.assertEqual(len(kept), len(samples))                                    # kuwento never shortens


class DramaPauses(unittest.TestCase):
    """--hinto drama: the rests of the letter-style radio drama the owner chose on 2026-12-19 (median 0.9 s between
    sentences, 90th percentile 1.34 s)."""

    def both(self, prev, nxt, i, nv=False):
        return vt.pause_before(prev, nxt, i, nv, hinto='drama'), vt.line_rest(prev, nxt, i, hinto='drama')

    def test_sentences_rest_about_nine_tenths_of_a_second_a_little_unevenly(self):
        seen = set()
        for i in range(1, 60):
            for p in self.both('Rider ako.', 'Siya, bagong pasok sa opisina.', i):
                self.assertTrue(.86 <= p <= .94, (i, p))
                seen.add(p)
        self.assertGreater(len(seen), 3)

    def test_a_question_another_voice_and_a_turn_rest_longer(self):
        for i in range(1, 30):
            plain = vt.pause_before('Rider ako.', 'Siya, bagong pasok.', i, False, hinto='drama')
            self.assertGreater(vt.pause_before('Boyfriend mo?', 'Siya, bagong pasok.', i, False, hinto='drama'), plain)
            self.assertGreaterEqual(vt.pause_before('Rider ako.', 'Siya, bagong pasok.', i, True, hinto='drama'), .96)
            for p in self.both('Rider ako.', 'Pero sa kanto lang.', i):
                self.assertGreaterEqual(p, .96, (i, p))

    def test_a_time_jump_rests_about_a_second_and_a_third(self):
        for nxt in ('Kinaumagahan, hinatid ko ulit siya.', "Nung gabing 'yon, nag-text siya.",
                    'Isang hapon, may pumasok na booking.', 'Makalipas ang isang linggo, umuwi siya.',
                    'Makalipas ang isang taon, umuwi siya.'):
            for i in range(1, 30):
                for p in self.both('Proud ako sa iyo.', nxt, i):
                    self.assertTrue(1.26 <= p <= 1.34, (nxt, i, p))
        self.assertLess(vt.pause_before('Rider ako.', 'Isa pa.', 3, False, hinto='drama'), .96, 'not every "isa"')

    def test_a_trailing_ellipsis_holds_the_beat_before_the_quiet_ending(self):
        for end in ('Doon niya ako nakilala…', 'Doon niya ako nakilala...'):
            for i in range(1, 30):
                for p in self.both(end, 'Ang hina.', i):
                    self.assertTrue(1.56 <= p <= 1.64, (end, i, p))

    def test_between_takes_the_edges_quiet_counts_and_the_other_styles_are_unchanged(self):
        self.assertEqual(vt.gap_padding(.5, .2, .1, 'drama'), .2)
        self.assertEqual(vt.gap_padding(.5, .4, .3, 'drama'), 0, 'a breath is never cut')
        self.assertEqual(vt.gap_padding(.5, .2, .1, 'kuwento'), .5)
        self.assertEqual(vt.pause_before('Umuwi siya.', 'Kumain siya.', 5, False),
                         round(.4 + ((5 * 37) % 9 - 4) / 100, 3))


class Edges(unittest.TestCase):
    def test_the_breath_before_the_first_word_stays_in(self):
        take = join(sound(.3, 0), sound(.2, .004, 2), sound(.5, .3, 3), sound(.3, 0))
        a, b = vt.edges(take, RATE)
        self.assertAlmostEqual(a / RATE, .3 - .02, delta=.03)       # from just before the breath
        self.assertAlmostEqual(b / RATE, 1.0 + .05, delta=.02)      # to just after the last word

    def test_plain_silence_before_the_first_word_is_cut(self):
        take = join(sound(.4, 0), sound(.5, .3, 3))
        a, _ = vt.edges(take, RATE)
        self.assertAlmostEqual(a / RATE, .4 - .02, delta=.02)


class Split(unittest.TestCase):
    def test_finds_where_each_line_starts_and_ends_in_a_shared_take(self):
        texts = ['Isang maikling linya.', 'Ito naman ay mas mahabang linya kaysa sa una.', 'Huli.']
        take = join(sound(1.0, .3, 4), sound(.35, 0), sound(2.0, .3, 5), sound(.3, .004, 6), sound(.5, .3, 7))
        spans = vt.split_take(take, RATE, texts)
        self.assertEqual(len(spans), 3)
        want = [(0, 1.0), (1.35, 3.35), (3.65, 4.15)]
        for (s, e), (ws, we) in zip(spans, want):
            self.assertAlmostEqual(s, ws, delta=.03)
            self.assertAlmostEqual(e, we, delta=.06)

    def test_gives_up_when_the_take_has_no_pause_where_a_line_should_end(self):
        texts = ['Isang linya.', 'Isa pang linya.']
        self.assertIsNone(vt.split_take(sound(3.0, .3, 8), RATE, texts))

    def test_one_line_needs_no_split(self):
        take = join(sound(.2, 0), sound(1.0, .3, 9))
        self.assertEqual(len(vt.split_take(take, RATE, ['Isa lang.'])), 1)


class Breathe(unittest.TestCase):
    def test_sentences_in_one_take_get_a_storytellers_rest_between_them(self):
        texts = ['Hapon pa nang mawala siya.', 'Gabi na, wala pa rin siya.']
        take = join(sound(1.0, .3, 4), sound(.15, 0), sound(1.0, .3, 5))
        spans = vt.split_take(take, RATE, texts)
        out, moved = vt.breathe(array.array('h', take), RATE, spans, texts, 3)
        rest = vt.line_rest(texts[0], texts[1], 4)
        self.assertAlmostEqual(moved[1][0] - moved[0][1], rest, delta=.02)
        self.assertAlmostEqual(len(out) / RATE, len(take) / RATE + rest - (spans[1][0] - spans[0][1]), delta=.002)
        self.assertEqual(moved[0], spans[0])

    def test_a_long_pause_is_never_shortened(self):
        texts = ['Isa.', 'Dalawa.']
        take = join(sound(.5, .3, 4), sound(.9, 0), sound(.5, .3, 5))
        spans = vt.split_take(take, RATE, texts)
        out, moved = vt.breathe(array.array('h', take), RATE, spans, texts, 1)
        self.assertEqual(len(out), len(take))
        self.assertEqual(moved, spans)

    def test_a_turn_rests_longer_and_one_line_is_left_alone(self):
        self.assertGreater(vt.line_rest('Umuwi siya.', 'Pero walang tao.', 5), vt.line_rest('Umuwi siya.', 'Kumain siya.', 5))
        take = array.array('h', join(sound(.5, .3, 4)))
        self.assertEqual(vt.breathe(take, RATE, [(0.0, .5)], ['Isa lang.'], 0), (take, [(0.0, .5)]))

def legacy_breathe(samples, rate, spans, texts, first):
    """breathe() as it was before --hinto: only ever adds silence"""
    fade = max(1, int(.005 * rate))
    out, new, done, shift = array.array('h'), [], 0, 0
    for k, (st, en) in enumerate(spans):
        if k:
            add = int(max(0.0, vt.line_rest(texts[k - 1], texts[k], first + k) - (st - spans[k - 1][1])) * rate)
            if add:
                mid = int((spans[k - 1][1] + st) / 2 * rate)
                out.extend(samples[done:mid - fade])
                out.extend(int(samples[j] * (mid - j) / fade) for j in range(mid - fade, mid))
                out.extend(array.array('h', bytes(2 * add)))
                out.extend(int(samples[j] * (j - mid) / fade) for j in range(mid, mid + fade))
                done, shift = mid + fade, shift + add
        new.append((round(st + shift / rate, 3), round(en + shift / rate, 3)))
    out.extend(samples[done:])
    return out, new


class GapPadding(unittest.TestCase):
    def test_kuwento_pads_the_whole_pause_as_always(self):
        for want in (.4, .56, .7):
            self.assertEqual(vt.gap_padding(want, .15, .2), want)
            self.assertEqual(vt.gap_padding(want, .15, .2, 'kuwento'), want)

    def test_mabilis_counts_the_quiet_kept_at_the_take_edges(self):
        for want in (.2, .26, .3, .32):
            for trail, lead in ((0, 0), (.08, 0), (.05, .12), (.2, .2), (0, .4)):
                pad = vt.gap_padding(want, trail, lead, 'mabilis')
                self.assertGreaterEqual(pad, 0)
                self.assertAlmostEqual(trail + lead + pad, max(want, trail + lead), places=3)   # never below the want
                if trail + lead <= want:
                    self.assertAlmostEqual(trail + lead + pad, want, places=3)


class QuickBreathe(unittest.TestCase):
    texts = ['Hapon pa nang mawala siya.', 'Gabi na, wala pa rin siya.', 'Bakit kaya?']

    def test_mabilis_shortens_long_gaps_into_range(self):
        take = join(sound(1.0, .3, 4), sound(.5, 0), sound(1.0, .3, 5), sound(.5, 0), sound(.8, .3, 6))
        spans = vt.split_take(take, RATE, self.texts)
        out, moved = vt.breathe(array.array('h', take), RATE, spans, self.texts, 3, hinto='mabilis')
        for k in (1, 2):
            gap = moved[k][0] - moved[k - 1][1]
            self.assertTrue(.18 <= gap <= .32, gap)
            self.assertAlmostEqual(gap, vt.line_rest(self.texts[k - 1], self.texts[k], 3 + k, 'mabilis'), delta=.02)
        self.assertAlmostEqual(moved[2][1] - moved[2][0], spans[2][1] - spans[2][0], delta=.001)
        self.assertAlmostEqual(len(out) / RATE, moved[2][1] + (len(take) / RATE - spans[2][1]), delta=.002)

    def test_kuwento_is_byte_identical_to_before(self):
        for gap in (.5, .15):
            take = join(sound(1.0, .3, 4), sound(gap, 0), sound(1.0, .3, 5), sound(gap, 0), sound(.8, .3, 6))
            spans = vt.split_take(take, RATE, self.texts)
            now = vt.breathe(array.array('h', take), RATE, spans, self.texts, 3)
            self.assertEqual(now, legacy_breathe(array.array('h', take), RATE, spans, self.texts, 3))
            self.assertEqual(now, vt.breathe(array.array('h', take), RATE, spans, self.texts, 3, hinto='kuwento'))
        take = join(sound(1.0, .3, 4), sound(.5, 0), sound(1.0, .3, 5), sound(.5, 0), sound(.8, .3, 6))
        spans = vt.split_take(take, RATE, self.texts)
        self.assertEqual(vt.breathe(array.array('h', take), RATE, spans, self.texts, 3)[0], take)

    def test_mabilis_keeps_the_breath_before_a_word_and_still_tops_up_a_too_short_gap(self):
        breath = sound(.15, .004, 9)
        take = join(sound(1.0, .3, 4), sound(.5, 0), breath, sound(1.0, .3, 5))
        texts = self.texts[:2]
        spans = vt.split_take(take, RATE, texts)
        out, moved = vt.breathe(array.array('h', take), RATE, spans, texts, 3, hinto='mabilis')
        whole = int(.15 * RATE)
        at = out.tobytes().find(breath[:whole].tobytes())                         # the whole breath survives...
        self.assertGreaterEqual(at, 0)
        self.assertEqual(at % 2, 0)
        gap = int(moved[1][0] * RATE) - (at // 2 + whole)                         # ...and sits right before line 2
        self.assertTrue(-int(.001 * RATE) <= gap <= int(.01 * RATE), gap)      # spans are rounded to 1 ms
        self.assertLess(len(out), len(take))
        short = join(sound(1.0, .3, 4), sound(.13, 0), sound(1.0, .3, 5))
        sp = vt.split_take(short, RATE, texts)
        self.assertGreater(len(vt.breathe(array.array('h', short), RATE, sp, texts, 3, hinto='mabilis')[0]), len(short))


if __name__ == '__main__':
    unittest.main()
