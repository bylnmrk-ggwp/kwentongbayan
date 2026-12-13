"""Tests transcribe.fetch against a local server, without the internet or Whisper.

  .venv\\Scripts\\python.exe test_transcribe.py
"""
import os, socket, sys, tempfile, threading, unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import transcribe

SOUND = b'\x00' * 4096


class Flaky(BaseHTTPRequestHandler):
    """Serves a sound file, but drops the connection on the second request (the first download): a network blip."""
    requests = 0

    def do_GET(self):
        type(self).requests += 1
        if type(self).requests == 2:
            self.connection.shutdown(socket.SHUT_RDWR)
            return
        self.send_response(200)
        self.send_header('Content-Type', 'audio/mp4')
        self.send_header('Content-Length', str(len(SOUND)))
        self.end_headers()
        self.wfile.write(SOUND)

    def log_message(self, *args):
        pass


class FetchTest(unittest.TestCase):
    def test_a_network_blip_during_the_download_is_retried(self):
        server = ThreadingHTTPServer(('127.0.0.1', 0), Flaky)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with tempfile.TemporaryDirectory() as folder:
                _, sound = transcribe.fetch(f'http://127.0.0.1:{server.server_port}/sound.m4a', folder)
                with open(sound, 'rb') as f:
                    self.assertEqual(f.read(), SOUND)
            self.assertGreaterEqual(Flaky.requests, 3, 'the dropped download was tried again')
        finally:
            server.shutdown()


if __name__ == '__main__':
    unittest.main()
