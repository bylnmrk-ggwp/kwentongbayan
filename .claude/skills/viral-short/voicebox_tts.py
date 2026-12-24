"""Voiceover from Voicebox (local voice cloning), run from a reel folder.

Reads script.json (a list of sentences) and writes audio/vo_voicebox.wav plus audio/lines.json (each line's words
without its voice tag, where its speech starts and how long it lasts, and the voice that read it).

It reads like a person telling a story, not lines pasted end to end:
- Lines in a row in the same voice are read in one take (up to 3 lines and 40 words), so the voice carries from one
  sentence to the next with its own pauses and breaths. The hook is a take of its own. Where a take can't be split
  back into its lines (no pause where a line should end), its lines are read one by one instead.
- The Tagalog voices all talk at one natural speed at --speed 1: about 6 syllables a second of sound, as a person
  telling a story does (voice/design_voice.py RATE; each voice's pace in voice/voices brings it there, and ElevenLabs'
  voices are asked for ELEVEN_PACE of the speed). A Tagalog reel is read at --speed 1 --hinto natural (since
  2026-12-21; the defaults below stay as they were for the English voices), and a take is never sped up or slowed
  down afterwards to fit a time.
- Between sentences, four pause styles (--hinto), a little uneven as a person speaks, the same every run:
  natural (every Tagalog story but a scary one or a Drama, since 2026-12-21, when the owner asked for the speed of a
  real person talking): about 0.34 s, a little more after a question, "!" or "…", when another voice takes
  over or where the story turns, never over 0.52 s. Like mabilis, inside a take it also cuts a too-long pause down,
  and between takes the quiet kept at the take edges counts toward the pause.
  kuwento (the default, and scary stories told for dread): about 0.4 s, as the horror storytellers the owner studied
  rest (inside a take too: silence is added where the model ran two sentences together), a beat after the hook, more
  after a question or a trailing "…", and up to 0.7 s where the story turns ("Pero…", "Kasi…", "Kinabukasan…").
  mabilis (quicker and tighter: the everyday pace from 2026-12-18 until it was found rushed): 0.18 to 0.32 s, a question, "!", "…" or a turn word at the top of
  that range. Inside a take it also cuts a too-long pause down (never the breath leading into a word, never a pause
  inside a line), and between takes the quiet kept at the take edges counts toward the pause.
  drama (a Drama: a sad story told by "ako", read like a letter): about 0.9 s, as the radio drama the owner chose on
  2026-12-19 rests (median 0.9 s, 90th percentile 1.34 s), 1.0 s when another voice takes over or the story turns,
  about 1.3 s on a time jump ("Kinaumagahan,", "Nung gabing 'yon,") and a held beat of 1.6 s after a trailing "…"
  (the beat before the quiet last lines). Like kuwento it never shortens a pause inside a take; like mabilis,
  between takes the quiet kept at the take edges counts toward the pause.
- The quiet breath before a take's first word is kept; only plain silence is cut.
- Every take is brought to the same loudness (at most 3 dB either way) and eased in and out, so nothing clicks.

A line that starts with a voice tag, such as "[lola] Sino ’yan?", is read by that character's voice: voxcpm:lola,
one of the Tagalog voices in voice/voices (lolo, lola, batang-lalaki, batang-babae, babae, ginoo, and a -2 of each).
Tags work when the narrator is a voxcpm:* voice; with another narrator, the narrator reads those lines too.
A tag may carry an acting note after a bar, "[lola|scared, trembling, whispering] Sino ’yan?", as ElevenLabs' characters
act their lines: the PC's voice then acts the line that way (the voice server's "instructions", VoxCPM2's Controllable
Cloning) and is read in a take of its own. The note is never read aloud or shown; a note in English is followed best.
A line ElevenLabs reads goes without its note (its eleven_multilingual_v2 takes none).

With an ElevenLabs key (ELEVENLABS_API_KEY: the owner saves it on the studio's Settings page and the worker puts it in
worker/.env), a Tagalog reel's grown-up characters are read by ElevenLabs' own default voices (eleven_multilingual_v2,
which speaks Filipino): each by the voice ELEVEN_CAST below gives the PC voice of that name, [lola] and [babae] too
since 2026-12-22 (the owner liked the PC's narrator but not its character voices, and asked for ElevenLabs'). The
narrator always reads with the PC's voice, and so do the children ([batang-lalaki], [batang-babae]: every ElevenLabs
default voice is a grown-up's). A character is read wholly by ElevenLabs or wholly by the PC, never half and half:
when this month's ElevenLabs characters can't cover the reel, or ElevenLabs refuses a line (a wrong key, no internet),
the PC's own voices read the whole reel and it is still made.
The key is never printed.

    python voicebox_tts.py <voice> [--speed 1] [--hinto natural|kuwento|mabilis|drama] [--model tts-1] [--instructions "fast, punchy, curious"]
    python voicebox_tts.py --list            # every voice Voicebox accepts

<voice> is the narrator: a Voicebox profile name or id (your cloned voice), or a preset such as kokoro:am_michael.
Voicebox must be open: it serves its API on VOICEBOX_URL (default http://127.0.0.1:17493).
A voxcpm:* voice (the channel's Tagalog voice, voice/tagalog_voice_server.py) goes to TAGALOG_VOICE_URL instead
(default http://127.0.0.1:17494), which speaks the same API.
Standard library only.
"""
import argparse
import array
import io
import json
import math
import os
import re
import statistics
import sys
import urllib.error
import urllib.request
import wave

VOICEBOX = os.environ.get('VOICEBOX_URL', 'http://127.0.0.1:17493').rstrip('/')
TAGALOG = os.environ.get('TAGALOG_VOICE_URL', 'http://127.0.0.1:17494').rstrip('/')
ELEVEN = os.environ.get('ELEVENLABS_URL', 'https://api.elevenlabs.io').rstrip('/')
ELEVEN_MODEL = 'eleven_multilingual_v2'            # Filipino among its languages, and it takes a speed
ELEVEN_RATE = 24000                                # PCM every plan gets; brought to the PC voices' rate
# ElevenLabs' voices talk quicker than the PC's at the same speed, and their speed moves them only about three
# quarters as far as it says: asked for 1.15 they talked 7.5 syllables a second (five lines of a reel, 2026-12-21);
# on eight test lines (the six voices), asked for 0.93 they talked 6.4 and for 0.85 5.6. So they are asked for this
# much of the reel's speed, between those two, to talk at the PC voices' 6.0 (voice/design_voice.py RATE).
ELEVEN_PACE = 0.89


def server_for(voice):
    return TAGALOG if voice and voice.startswith('voxcpm:') else VOICEBOX


HEADERS = {'Content-Type': 'application/json', 'X-Voicebox-Client-Id': 'viral-short'}
THRESHOLD = 0.01        # speech: above this fraction of full scale
BREATH = 0.0015         # a breath: quieter than speech, louder than silence
MAX_BREATH = 0.4        # seconds of breath kept before a take's first word
TAKE_LINES, TAKE_WORDS = 3, 40
TAG = re.compile(r'^\s*\[([A-Za-z0-9-]+)(?:\s*\|([^\[\]]*))?\]\s*')
TURN = re.compile(r'^\W*(pero|kasi|hanggang|biglang|bigla|kinabukasan|isang araw|isang gabi|noong|ngayon|makalipas|'
                  r'subalit|ngunit|but|then|suddenly|until|one day|one night)\b', re.I)


def call(url, path, body=None, timeout=600):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(url + path, data=data, headers=HEADERS, method='POST' if data else 'GET')
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        raw = e.read().decode(errors='replace')
        try:
            msg = json.loads(raw)['error']['message']
        except (ValueError, KeyError, TypeError):
            msg = raw[:500]
        sys.exit(f'Voicebox error {e.code}: {msg}')
    except urllib.error.URLError as e:
        if url == TAGALOG:
            sys.exit(f'The Tagalog voice is not reachable at {url} ({e.reason}). It starts at logon; to start it now, '
                     'run voice\\install-startup.ps1 (log: voice\\voice.log).')
        sys.exit(f'Voicebox is not reachable at {url} ({e.reason}). Open the Voicebox app: it serves its API while it runs.')


def list_voices(url):
    voices = json.loads(call(url, '/v1/audio/voices'))['data']
    for v in voices:
        print(f"{v['id']:<40} {v.get('name', '')}  [{v.get('kind', 'preset')}, {v.get('engine', '')}, {v.get('language', '')}]")
    return voices


def read_wav(blob):
    with wave.open(io.BytesIO(blob)) as w:
        if w.getsampwidth() != 2:
            sys.exit(f'Voicebox returned {8 * w.getsampwidth()}-bit audio; expected 16-bit PCM')
        rate, channels = w.getframerate(), w.getnchannels()
        samples = array.array('h', w.readframes(w.getnframes()))
    if sys.byteorder == 'big':
        samples.byteswap()
    if channels > 1:            # downmix to mono
        samples = array.array('h', (sum(samples[i:i + channels]) // channels for i in range(0, len(samples), channels)))
    return samples, rate


# --- what each line is and who reads it ---------------------------------------------------------------------------

def split_tag(line):
    """'[lola] Sino ’yan?' -> ('lola', 'Sino ’yan?', ''); '[lola|scared, whispering] Sino ’yan?' -> ('lola', 'Sino ’yan?',
    'scared, whispering'), the note being how the line is acted; a line without a tag -> (None, line, '')"""
    m = TAG.match(line)
    if not m:
        return None, line.strip(), ''
    return m.group(1).lower(), line[m.end():].strip(), ' '.join((m.group(2) or '').split())


def voice_for(tag, narrator, eleven=False):
    """The voice that reads a line: the narrator's own for an untagged line (always the PC's), the character's for a
    tagged one (on the PC's Tagalog voice server), or with an ElevenLabs key, the ElevenLabs default voice ELEVEN_CAST
    gives that character. A narrator that is not a voxcpm:* voice reads every line itself."""
    if tag is None or not narrator.startswith('voxcpm:'):
        return narrator
    return f'elevenlabs:{tag}' if eleven and tag in ELEVEN_CAST else f'voxcpm:{tag}'


def on_pc(items):
    """The same lines, each read by the PC's own voice of that name instead of ElevenLabs."""
    return [('voxcpm:' + v.split(':', 1)[1] if v.startswith('elevenlabs:') else v, t, n) for v, t, n in items]


# --- ElevenLabs' default voices -------------------------------------------------------------------------------------

# The ElevenLabs default ("premade") voice that reads in place of a character's PC voice (voice/voices). Every account
# has them, the free plan too (the free plan can't use library voices or design one through the API). Their ids are
# fixed (GET /v1/voices, category premade); each is picked for who the character is, and a -2 differs from its first.
# Left out, and so read by the PC: the narrator (the owner's pick) and the children (ElevenLabs has no child's voice).
# lola and babae were on the PC from 2026-12-21 to 2026-12-22, when the owner asked for ElevenLabs' character voices.
ELEVEN_CAST = {
    'lolo': 'pqHfZKP75CvOlQylNhV4',         # Bill: old, wise, mature
    'lolo-2': 'JBFqnCBsd6RMkjVDRZzb',       # George: warm, captivating storyteller
    'lola': 'pFZP5JQG7iQjIQuC4Bku',         # Lily: velvety, warm
    'lola-2': 'XrExE9yKIg1WjnnlVkGX',       # Matilda: upbeat, brisk
    'babae': 'EXAVITQu4vr4xnSDxMaL',        # Sarah: young woman, reassuring
    'babae-2': 'hpp4J3VqNfWAUOO0d1Us',      # Bella: warm, a mother's age
    'ginoo': 'nPczCjzI2devNBz1zQrb',        # Brian: deep, resonant, comforting
    'ginoo-2': 'pNInz6obpgDQGcFmaJgB',      # Adam: dominant, firm
}


class ElevenError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def eleven_call(key, path, body=None):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(ELEVEN + path, data=data, method='GET' if data is None else 'POST',
                                 headers={'Content-Type': 'application/json', 'xi-api-key': key})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        raw = e.read().decode(errors='replace')
        try:
            d = json.loads(raw)['detail']
            msg = (d.get('message') or d.get('status')) if isinstance(d, dict) else str(d)
        except (ValueError, KeyError, TypeError):
            msg = raw[:300]
        raise ElevenError(e.code, str(msg)[:300])
    except (urllib.error.URLError, OSError) as e:
        raise ElevenError(None, f'not reachable ({getattr(e, "reason", e)})')


def eleven_left(key):
    """This month's ElevenLabs characters left, or None when ElevenLabs doesn't say (the reading itself then decides)."""
    try:
        sub = json.loads(eleven_call(key, '/v1/user/subscription'))
        return int(sub['character_limit']) - int(sub['character_count'])
    except (ElevenError, ValueError, KeyError, TypeError):
        return None


def resample(samples, src, dst):
    """16-bit samples at src Hz, at dst Hz instead (straight lines between samples: plenty for a voice)."""
    if src == dst or not samples:
        return samples
    n, step, last = int(len(samples) * dst / src), src / dst, len(samples) - 1
    out = array.array('h', bytes(2 * n))
    for i in range(n):
        x = i * step
        j = int(x)
        a0 = samples[j]
        a1 = samples[j + 1] if j < last else a0
        out[i] = int(a0 + (a1 - a0) * (x - j))
    return out


# ElevenLabs' voices learned English, where "Tay" is "tey" (the owner heard it, 2026-12-22). Measured on ElevenLabs'
# Sarah ([babae]), the most open frames of the word: "Tay," before a comma was mostly right, but before trailing dots
# "Tay…" was cut to about 0.12 s and came out "tey" (F1 570-680 Hz, F2 2000-2490) in 6 takes of 6. Sent "Tai…" it was
# open (F1 >= 740) in 4 of 8, "Tai,…" in 5 of 7, "Taai…" in 8 of 8 ("Naai…" 6 of 7, once drawn out "na-a"), about
# 0.3 s long like a "Tay," before a comma. So a Tagalog word ending in -ay is sent spelled -ai ("Tai,", "bahai",
# 6 of 7 open), and -aai before trailing dots ("Taai…"); the dots and their pause stay. The PC's voices say a longer
# word right as written ("Nanay", "bahay") and "mai bahai" came out "Na i-mai…", so they get the script's own spelling,
# but for "Nay" and "Tay" alone (pc_spoken below); "-aw" (ikaw, araw) ElevenLabs already says right. English words and the particle "ay" stay.
ENGLISH_AY = frozenset('''okay day today yesterday birthday holiday everyday someday payday weekday midday monday tuesday
    wednesday thursday friday saturday sunday play display replay gameplay cosplay roleplay screenplay overlay way anyway
    highway subway hallway doorway runway railway gateway getaway pay stay delay relay essay spray tray gray ray jay pray
    array hooray slay clay sway decay stray say gay'''.split())


def spoken(text):
    """A line as ElevenLabs is sent it: 'Tay… nasa bahay ka?' -> 'Taai… nasa bahai ka?' (see ENGLISH_AY)."""
    def ai(m):
        word, dots = m.group(1), m.group(2) or ''
        if word.lower() in ENGLISH_AY:
            return m.group(0)
        a, i = word[-2], ('I' if word[-1] == 'Y' else 'i')
        return word[:-1] + (a + i if dots else i) + dots
    return re.sub(r'\b(\w+ay)\b(…|\.\.\.)?', ai, text, flags=re.IGNORECASE)


def pc_spoken(text):
    """A line as a PC voice is sent it. "Nay" and "Tay" alone, calling a parent, came out "ney" (the owner heard "niy",
    2026-12-22; "Nay," shut, F1 about 400 Hz, in 4 takes of 4 by [ginoo]); spelled "Nai" and "Tai" the a was open in
    all 26 takes, by 5 voices."""
    return re.sub(r"[’‘']?\b([NT])ay\b", r'\1ai', text, flags=re.IGNORECASE)


def speak_eleven(key, name, text, a, rate):
    body = {'text': spoken(text), 'model_id': ELEVEN_MODEL,
            'voice_settings': {'stability': 0.5, 'similarity_boost': 0.75, 'speed': round(min(1.2, max(0.7, a.speed * ELEVEN_PACE)), 2)}}
    raw = eleven_call(key, f'/v1/text-to-speech/{ELEVEN_CAST[name]}?output_format=pcm_{ELEVEN_RATE}', body)
    samples = array.array('h')
    samples.frombytes(raw[:len(raw) // 2 * 2])
    if sys.byteorder == 'big':
        samples.byteswap()
    if not samples:
        raise ElevenError(None, 'no audio came back')
    return (resample(samples, ELEVEN_RATE, rate), rate) if rate else (samples, ELEVEN_RATE)


def takes(items):
    """items: [(voice, text, note)]. Groups of line numbers read in one take: lines in a row in one voice, up to
    TAKE_LINES lines and TAKE_WORDS words; the hook (line 0) and an acted line (one with a note) alone."""
    out = []
    for i, (voice, text, note) in enumerate(items):
        last = out[-1] if out else None
        if (last and last[0] != 0 and not note and not items[last[-1]][2] and items[last[-1]][0] == voice
                and len(last) < TAKE_LINES
                and sum(len(items[j][1].split()) for j in last) + len(text.split()) <= TAKE_WORDS):
            last.append(i)
        else:
            out.append([i])
    return out


HINTO = ('natural', 'kuwento', 'mabilis', 'drama')
# A time jump that starts a line. A Drama rests about 1.3 s before it: the radio drama the owner chose on 2026-12-19
# lets a time jump breathe longer than a sentence (its 90th percentile rest is 1.34 s).
JUMP = re.compile(r'^\W*(kinabukasan|kinaumagahan|kinagabihan|kinahapunan|makalipas|lumipas|'
                  r'isang (araw|gabi|hapon|umaga|linggo|buwan|taon)|(noong|nung|nong) (gabing|araw na|hapong|umagang)|'
                  r'the next (day|morning)|one (day|night|morning)|that night)\b', re.I)


def drama_pause(prev, nxt, jitter, new_voice=False):
    """seconds between two lines of a Drama, as the letter-style radio drama the owner chose on 2026-12-19 rests:
    0.9 s between sentences (its median), a little more after a question, 1.0 s when another voice takes over or
    the story turns, about 1.3 s before a time jump (its 90th percentile rest is 1.34 s), and 1.6 s after a
    trailing "…" (the held beat before the quiet last lines). jitter keeps it a little uneven."""
    end = prev.rstrip().rstrip('"”’\'')
    p = .9
    if end.endswith(('?', '!')):
        p += .06
    if new_voice or TURN.match(nxt):
        p = max(p, 1.0)
    if JUMP.match(nxt):
        p = max(p, 1.3)
    if end.endswith(('…', '...')):
        p = max(p, 1.6)
    return round(p + jitter, 3)


def pause_before(prev, nxt, i, new_voice, hinto='kuwento'):
    """seconds of air before line i (the first line of a take), after line i - 1 (prev). A storyteller lets every
    sentence land: the horror narrators the owner studied (2026-12-16) rest about 0.4 s between sentences (median),
    up to 0.6 s, longer where the story turns. hinto='mabilis' is the quicker, tighter delivery for everyday
    stories (0.18-0.32 s, measured 2026-12-18 in another studio's samples); hinto='drama' is drama_pause();
    hinto='natural' is a person telling a story to a friend: about 0.34 s, up to 0.52 s where a sentence lands harder."""
    if hinto == 'drama':
        return drama_pause(prev, nxt, ((i * 37) % 9 - 4) / 100, new_voice)
    if hinto == 'natural':
        p = .36 if i == 1 else .34           # a breath more after the hook
        end = prev.rstrip().rstrip('"”’\'')
        if end.endswith(('?', '!')):
            p = max(p, .42)
        if end.endswith(('…', '...')):
            p = max(p, .48)
        if new_voice:
            p = max(p, .38)                  # another person answers
        if TURN.match(nxt):
            p = max(p, .46)
        p += ((i * 37) % 9 - 4) / 150        # a little uneven (+-0.027 s), the same every run
        return round(min(p, .52), 3)
    if hinto == 'mabilis':
        p = .24 if i == 1 else .22
        end = prev.rstrip().rstrip('"”’\'')
        if end.endswith(('?', '!', '…', '...')):
            p = max(p, .30)                  # a question, an exclamation or a trailing "…" lands at the top
        if new_voice:
            p = max(p, .24)
        if TURN.match(nxt):
            p = max(p, .30)
        p += ((i * 37) % 9 - 4) / 200        # a little uneven (+-0.02 s), the same every run
        return round(min(p, .32), 3)         # never below .20 (.22 - .02), so the .18 floor needs no clamp
    p = .46 if i == 1 else .40
    end = prev.rstrip().rstrip('"”’\'')
    if end.endswith(('?', '!')):
        p += .08
    if end.endswith(('…', '...')):
        p += .12
    if new_voice:
        p = max(p, .42)
    if TURN.match(nxt):
        p = max(p, .56)
    p += ((i * 37) % 9 - 4) / 100        # a little uneven, as a person speaks; the same every run
    return round(min(p, .7), 3)


def line_rest(prev, nxt, i, hinto='kuwento'):
    """the least quiet, in seconds, between line i - 1 (prev) and line i when one take reads both"""
    if hinto == 'drama':
        return drama_pause(prev, nxt, ((i * 53) % 7 - 3) / 100)
    if hinto == 'natural':
        p = .32
        end = prev.rstrip().rstrip('"”’\'')
        if end.endswith(('?', '!')):
            p = max(p, .42)
        if end.endswith(('…', '...')):
            p = max(p, .48)
        if TURN.match(nxt):
            p = max(p, .44)
        p += ((i * 53) % 7 - 3) / 100        # +-0.03 s
        return round(min(p, .5), 3)
    if hinto == 'mabilis':
        p = .21
        end = prev.rstrip().rstrip('"”’\'')
        if end.endswith(('?', '!', '…', '...')) or TURN.match(nxt):
            p = max(p, .29)                  # the top of the range, as for a turn word
        p += ((i * 53) % 7 - 3) / 200        # +-0.015 s: never below .195
        return round(min(p, .32), 3)
    p = .40
    end = prev.rstrip().rstrip('"”’\'')
    if end.endswith(('?', '!')):
        p += .06
    if end.endswith(('…', '...')):
        p += .12
    if TURN.match(nxt):
        p = max(p, .54)
    p += ((i * 53) % 7 - 3) / 100
    return round(min(p, .7), 3)


def breath_start(samples, rate, at, floor, ms=10):
    """sample where the breath that leads into the word at sample `at` begins (not before `floor`)"""
    n, loud = max(1, int(rate * ms / 1000)), BREATH * 32767
    while at - n >= floor and max(map(abs, samples[at - n:at])) > loud:
        at -= n
    return at


def gap_padding(want, trail, lead, hinto='kuwento'):
    """the silence to put between two takes. Under 'kuwento' that is pause_before() as it always was; under 'natural',
    'mabilis' and 'drama' the quiet already kept at the take edges (trail after the last word before, lead before the first word
    after, in seconds) counts toward it, so the audible gap is want, or the edges' own quiet when that is longer (a
    breath is never cut)."""
    return want if hinto == 'kuwento' else max(0.0, round(want - trail - lead, 3))


def breathe(samples, rate, spans, texts, first, hinto='kuwento'):
    """A take that reads several lines, with at least line_rest() of quiet between them: the model runs sentences
    together, a storyteller doesn't. Silence goes into the middle of each pause that is too short, with a 5 ms fade
    either side so nothing clicks; the spans move to match. A pause is never shortened, except under
    hinto='natural' or 'mabilis', which also cut a too-long pause down from its middle, never the breath that leads into the next
    word and never a pause inside a line. first is the take's first line number."""
    if len(spans) < 2:
        return samples, spans
    fade = max(1, int(.005 * rate))
    out, new, done, shift = array.array('h'), [], 0, 0
    for k, (st, en) in enumerate(spans):
        if k:
            have = st - spans[k - 1][1]
            want = line_rest(texts[k - 1], texts[k], first + k, hinto)
            add = int(max(0.0, want - have) * rate)
            if add:
                mid = int((spans[k - 1][1] + st) / 2 * rate)
                out.extend(samples[done:mid - fade])
                out.extend(int(samples[j] * (mid - j) / fade) for j in range(mid - fade, mid))
                out.extend(array.array('h', bytes(2 * add)))
                out.extend(int(samples[j] * (j - mid) / fade) for j in range(mid, mid + fade))
                done, shift = mid + fade, shift + add
            elif hinto in ('natural', 'mabilis') and have > want:
                # these styles also shorten: cut from the middle of the plain quiet, never the breath before the word
                lo = int(spans[k - 1][1] * rate) + fade
                hi = breath_start(samples, rate, int(st * rate), lo) - fade
                cut = min(int((have - want) * rate), hi - lo)
                if cut > 0:
                    c0 = (lo + hi - cut) // 2
                    c1 = c0 + cut
                    out.extend(samples[done:c0 - fade])
                    out.extend(int(samples[j] * (c0 - j) / fade) for j in range(c0 - fade, c0))
                    out.extend(int(samples[j] * (j - c1) / fade) for j in range(c1, c1 + fade))
                    done, shift = c1 + fade, shift - cut
        new.append((round(st + shift / rate, 3), round(en + shift / rate, 3)))
    out.extend(samples[done:])
    return out, new


# --- measuring a take ---------------------------------------------------------------------------------------------

def frame_peaks(samples, rate, ms=10):
    n = max(1, int(rate * ms / 1000))
    return [max(map(abs, samples[i:i + n])) for i in range(0, len(samples), n)], n


def edges(samples, rate):
    """(first, last) sample of a take worth keeping: from just before a breath that leads into the first word (up to
    MAX_BREATH s of it), to 50 ms after the last word"""
    loud, soft = THRESHOLD * 32767, BREATH * 32767
    first = next((i for i, s in enumerate(samples) if abs(s) > loud), None)
    if first is None:
        return 0, len(samples)
    last = next(i for i in range(len(samples) - 1, -1, -1) if abs(samples[i]) > loud)
    n = int(.01 * rate)
    start = first
    while start - n >= 0 and first - (start - n) <= MAX_BREATH * rate and max(map(abs, samples[start - n:start])) > soft:
        start -= n
    return max(0, start - int(.02 * rate)), min(len(samples), last + int(.05 * rate))


def split_take(samples, rate, texts):
    """[(start, end)] in seconds, where each line's speech starts and ends in a take that reads all of texts, or None
    when the take has no pause where a line should end. A line ends at a pause of 0.12 s or more near where its share
    of the words (by letters) runs out."""
    peaks, n = frame_peaks(samples, rate)
    loud = THRESHOLD * 32767
    on = [p > loud for p in peaks]
    if not any(on):
        return None
    a, b = on.index(True), len(on) - 1 - on[::-1].index(True)
    gaps, run = [], None                 # quiet stretches inside the speech: (first quiet frame, first loud frame after)
    for f in range(a, b + 1):
        if not on[f] and run is None:
            run = f
        elif on[f] and run is not None:
            if f - run >= 12:
                gaps.append((run, f))
            run = None
    sizes = [max(1, len(t)) for t in texts]
    total, frames = sum(sizes), b + 1 - a
    tol = max(60, .35 * frames / len(texts))      # how far (in frames) from its expected place a line may end
    cuts, done = [], 0
    for k in range(len(texts) - 1):
        want = a + frames * sum(sizes[:k + 1]) / total
        options = [g for g in gaps if g[0] > (cuts[-1][1] if cuts else a) and abs((g[0] + g[1]) / 2 - want) <= tol]
        if not options:
            return None
        cuts.append(min(options, key=lambda g: abs((g[0] + g[1]) / 2 - want)))
    spans, start = [], a
    for g in cuts:
        spans.append((start, g[0]))
        start = next(f for f in range(g[1], b + 1) if on[f])
    spans.append((start, b + 1))
    sec = n / rate
    return [(round(s * sec, 3), round(e * sec, 3)) for s, e in spans]


def level(samples):
    """loudness of the voiced part of a take (frames above a fifth of the loudest)"""
    n = 1024
    rms = [math.sqrt(sum(x * x for x in samples[i:i + n]) / n) for i in range(0, len(samples) - n + 1, n)]
    if not rms:
        return 1.0
    top = max(rms)
    voiced = [r for r in rms if r > top * .2]
    return math.sqrt(sum(r * r for r in voiced) / len(voiced)) or 1.0


def finish(samples, rate, gain):
    """a take at a given gain, eased in (8 ms) and out (30 ms) so it never clicks"""
    out = array.array('h', samples)
    n_in, n_out, total = int(.008 * rate), int(.03 * rate), len(out)
    for i in range(total):
        g = gain
        if i < n_in:
            g *= i / n_in
        if total - i <= n_out:
            g *= (total - i) / n_out
        out[i] = max(-32768, min(32767, int(out[i] * g)))
    return out


NOTE_MAX = 200          # letters of acting note the Tagalog voice server takes (voice/tagalog_voice_server.py)


def fit_note(note):
    """an acting note as long as the voice takes: a longer one ends at its last whole phrase or word, and says so"""
    if len(note) <= NOTE_MAX:
        return note
    cut = note[:NOTE_MAX + 1]
    at = max(cut.rfind(','), cut.rfind(';'))
    at = at if at > NOTE_MAX // 2 else cut.rfind(' ')
    short = note[:at if at > 0 else NOTE_MAX].rstrip(' ,;')
    print(f'an acting note of {len(note)} letters is longer than the voice takes ({NOTE_MAX}): it acts "{short}"', file=sys.stderr, flush=True)
    return short


# --- the take ----------------------------------------------------------------------------------------------------

def speak(voice, text, a, rate, note=''):
    if voice.startswith('voxcpm:'):
        text = pc_spoken(text)
    body = {'model': a.model, 'voice': voice, 'input': text, 'response_format': 'wav', 'speed': a.speed}
    if note or a.instructions:
        body['instructions'] = fit_note(note or a.instructions)
    samples, r = read_wav(call(server_for(voice), '/v1/audio/speech', body))
    if rate is not None and r != rate:
        sys.exit(f'"{voice}" came back at {r} Hz, the other voices at {rate} Hz')
    return samples, r


def read_takes(items, a, key):
    """Every take of the voiceover in line order, [(line numbers, samples, [(start, end)] seconds within samples,
    voice)], and their rate. A take that can't be split back into its lines is read again line by line. The PC's
    voices go first, so ElevenLabs' lines are brought to their rate. ElevenLabs refusing a line raises ElevenError."""
    def say(voice, text, rate, note):
        if voice.startswith('elevenlabs:'):
            return speak_eleven(key, voice.split(':', 1)[1], text, a, rate)
        return speak(voice, text, a, rate, note)

    groups = takes(items)
    order = sorted(range(len(groups)), key=lambda k: items[groups[k][0]][0].startswith('elevenlabs:'))
    done, rate = {}, None
    for k in order:
        group = groups[k]
        voice = items[group[0]][0]
        texts = [items[i][1] for i in group]
        samples, rate = say(voice, ' '.join(texts), rate, items[group[0]][2])
        s, e = edges(samples, rate)
        samples = samples[s:e]
        spans = split_take(samples, rate, texts)
        new = [(group, samples, spans, voice)]
        if spans is None:
            new = []
            for i in group:
                one, rate = say(voice, items[i][1], rate, items[i][2])
                s, e = edges(one, rate)
                one = one[s:e]
                new.append(([i], one, split_take(one, rate, [items[i][1]]) or [(0.0, len(one) / rate)], voice))
        for g, _, sp, _ in new:
            for i, (st, en) in zip(g, sp):
                acted = f'  ({items[i][2]})' if items[i][2] and not voice.startswith('elevenlabs:') else ''
                print(f'{i:2d} {en - st:5.2f}s  {voice:<26} {items[i][1]}{acted}', flush=True)
        done[k] = new
    return [p for k in range(len(groups)) for p in done[k]], rate


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('voice', nargs='?', help='the narrator: a Voicebox profile name or id, or a preset like kokoro:am_michael')
    ap.add_argument('--speed', type=float, default=1.1,
                    help='pitch-preserving speed, 0.25 to 4 (default 1.1; 1 is every Tagalog voice at its natural '
                         'pace, about 6 syllables a second)')
    ap.add_argument('--hinto', choices=HINTO, default='kuwento',
                    help='pauses between sentences: natural (about 0.34 s, up to 0.52 s, as a person tells a story; '
                         'every Tagalog story but a scary one or a Drama), kuwento (default, 0.4-0.7 s, for scary '
                         'stories), mabilis (0.18-0.32 s, quicker and tighter) or drama (about 0.9 s, 1.3 s on a time '
                         'jump, 1.6 s after a trailing "…", for a Drama)')
    ap.add_argument('--model', default='tts-1', help="Voicebox engine or model id; tts-1 means the profile's own engine")
    ap.add_argument('--instructions', help='delivery direction for engines that take it (Qwen)')
    ap.add_argument('--list', action='store_true', help='list the voices Voicebox accepts and exit')
    a = ap.parse_args()
    if a.list:
        list_voices(server_for(a.voice))
        return
    if not a.voice:
        ap.error('give a voice (run with --list to see them)')

    raw = [l.strip() for l in json.load(open('script.json', encoding='utf-8')) if l.strip()]
    if not raw:
        sys.exit('script.json has no sentences')
    key = os.environ.get('ELEVENLABS_API_KEY', '').strip()
    items = [(voice_for(tag, a.voice, eleven=bool(key)), text, note) for tag, text, note in map(split_tag, raw)]
    os.makedirs('audio', exist_ok=True)

    need = sum(len(t) for v, t, _ in items if v.startswith('elevenlabs:'))
    left = eleven_left(key) if need else None
    if left is not None and left < need:
        print(f"ElevenLabs has {max(0, left):,} characters left this month and this reel needs about {need:,}: "
              "the PC's voices read the whole reel", file=sys.stderr, flush=True)
        items = on_pc(items)
    try:
        parts, rate = read_takes(items, a, key)
    except ElevenError as e:
        print(f"ElevenLabs could not read a line ({e.status or 'no answer'}: {e}); the PC's voices read the whole reel "
              "instead, so no voice changes halfway", file=sys.stderr, flush=True)
        items = on_pc(items)
        parts, rate = read_takes(items, a, key)

    target = statistics.median(level(p[1]) for p in parts)
    out, meta, t = array.array('h'), [], 0.0
    trail = 0.0                       # the quiet after the last word of the take before
    for k, (group, samples, spans, used) in enumerate(parts):
        if k:
            prev = group[0] - 1
            gap = pause_before(items[prev][1], items[group[0]][1], group[0], items[prev][0] != items[group[0]][0],
                               a.hinto)
        gain = min(10 ** (3 / 20), max(10 ** (-3 / 20), target / level(samples)))
        samples, spans = breathe(samples, rate, spans, [items[i][1] for i in group], group[0], a.hinto)
        if k:
            gap = gap_padding(gap, trail, spans[0][0], a.hinto)
            out.extend(array.array('h', bytes(2 * int(gap * rate))))
            t += gap
        trail = len(samples) / rate - spans[-1][1]
        out.extend(finish(samples, rate, gain))
        for i, (st, en) in zip(group, spans):
            meta.append({'i': i, 'text': items[i][1], 'start': round(t + st, 3), 'dur': round(en - st, 3),
                         'voice': used})
        t += len(samples) / rate

    if sys.byteorder == 'big':
        out.byteswap()
    with wave.open('audio/vo_voicebox.wav', 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(out.tobytes())
    json.dump(meta, open('audio/lines.json', 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    voices = sorted({m['voice'] for m in meta})
    print(f'wrote audio/vo_voicebox.wav: {len(out) / rate:.2f}s, voices {", ".join(voices)}')


if __name__ == '__main__':
    main()
