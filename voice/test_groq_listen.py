"""Tests groq_listen.hear against a local server, without the internet:  .venv\\Scripts\\python.exe -m unittest test_groq_listen"""
import json, os, tempfile, threading, unittest, wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock
import groq_listen as g

SAID = {'text': ' Sino ka? ', 'language': 'Tagalog', 'words': [{'word': 'Sino', 'start': 0, 'end': .4}]}


class Groq(BaseHTTPRequestHandler):
    answers, asked = [], []

    def do_POST(self):
        self.asked.append((self.headers['Authorization'], self.rfile.read(int(self.headers['Content-Length']))))
        code, headers = self.answers.pop(0)
        body = json.dumps(SAID if code == 200 else {'error': {}}).encode()
        self.send_response(code)
        for h in {**headers, 'Content-Length': str(len(body))}.items():
            self.send_header(*h)
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


class Hear(unittest.TestCase):
    def setUp(self):
        self.server = ThreadingHTTPServer(('127.0.0.1', 0), Groq)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.clip = os.path.join(d.name, 'a.wav')
        with wave.open(self.clip, 'wb') as w:
            w.setparams((1, 2, 8000, 0, 'NONE', ''))
            w.writeframes(b'\0\0' * 8000)
        Groq.asked.clear()

    def hear(self, *answers, key='k', url=None):
        Groq.answers[:] = answers
        with mock.patch.dict(os.environ, {'GROQ_API_KEY': key}), \
                mock.patch.object(g, 'URL', url or f'http://127.0.0.1:{self.server.server_port}/'), \
                mock.patch.object(g.time, 'sleep') as self.slept:
            return g.hear(self.clip, language='tl')

    def test_what_groq_heard(self):
        self.assertEqual(self.hear((200, {})), {**SAID, 'text': 'Sino ka?'})
        auth, body = Groq.asked[0]
        self.assertEqual(auth, 'Bearer k')
        self.assertIn(b'fLaC', body)

    def test_none_without_a_key_and_nothing_is_sent(self):
        self.assertIsNone(self.hear((200, {}), key=''))
        self.assertEqual(Groq.asked, [])

    def test_none_when_refused_or_out_of_reach(self):
        self.assertIsNone(self.hear((401, {})))
        self.assertIsNone(self.hear(url='http://127.0.0.1:9/'))

    def test_a_short_wait_is_waited_out_and_a_long_one_is_not(self):
        self.assertIsNotNone(self.hear((429, {'retry-after': '7'}), (200, {})))
        self.slept.assert_called_once_with(8)
        self.assertIsNone(self.hear((429, {'retry-after': '900'})))
        self.slept.assert_not_called()


if __name__ == '__main__':
    unittest.main()
