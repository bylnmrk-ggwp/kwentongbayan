"""Runs voicebox_tts.py against a fake Voicebox that speaks the documented /v1 API.

    python test_voicebox_tts.py
"""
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
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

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

    def test_voices_every_line_and_assembles_one_take(self):
        r = self.run_tool('Me', '--speed', '1.2', '--instructions', 'punchy')
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual([b['input'] for _, b in FakeVoicebox.requests], self.lines)
        headers, body = FakeVoicebox.requests[0]
        self.assertEqual(body, {'model': 'tts-1', 'voice': 'Me', 'input': self.lines[0], 'response_format': 'wav',
                                'speed': 1.2, 'instructions': 'punchy'})
        self.assertEqual(headers.get('X-Voicebox-Client-Id'), 'viral-short')

        with wave.open(os.path.join(self.dir, 'audio', 'vo_voicebox.wav')) as w:
            self.assertEqual((w.getnchannels(), w.getsampwidth(), w.getframerate()), (1, 2, RATE))
            total = w.getnframes() / RATE
        line = TONE + 0.02 + 0.05                       # speech plus the kept 20 ms lead-in and 50 ms tail
        gaps = 0.24 + 0.24 + 0.12                       # a beat after the hook (line 0) and after the question (line 1)
        self.assertAlmostEqual(total, 3 * line + gaps, delta=0.01)
        meta = json.load(open(os.path.join(self.dir, 'audio', 'lines.json')))
        self.assertEqual([m['text'] for m in meta], self.lines)
        self.assertAlmostEqual(meta[1]['start'], line + 0.24, delta=0.01)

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


if __name__ == '__main__':
    unittest.main()
