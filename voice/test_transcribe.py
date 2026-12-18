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


def chosen(formats):
    """the format_id yt-dlp picks with transcribe.FORMAT from these formats (nothing is downloaded)"""
    import yt_dlp
    info = {'id': '1', 'title': 't', 'extractor': 'TikTok', 'extractor_key': 'TikTok',
            'webpage_url': 'https://www.tiktok.com/@a/video/1',
            'formats': [{'url': f'https://v.example/{f["format_id"]}', **f} for f in formats]}
    with yt_dlp.YoutubeDL({'format': transcribe.FORMAT, 'quiet': True}) as ydl:
        return ydl.process_ie_result(info, download=False)['format_id']


class FormatTest(unittest.TestCase):
    def test_a_tiktok_link_gets_the_videos_own_sound_not_its_music_track(self):
        # as yt-dlp lists a TikTok video: its music track ("audio"), the watermarked download, videos with sound
        # (h264) and videos without (h265)
        self.assertEqual(chosen([
            {'format_id': 'audio', 'ext': 'mp3', 'acodec': 'mp3', 'vcodec': 'none'},
            {'format_id': 'download', 'ext': 'mp4', 'acodec': 'aac', 'vcodec': 'h264', 'preference': -2},
            {'format_id': 'h264_540p_699809-0', 'ext': 'mp4', 'acodec': 'aac', 'vcodec': 'h264', 'preference': -1,
             'quality': 1, 'tbr': 699, 'width': 576, 'height': 1024},
            {'format_id': 'bytevc1_720p_234257-0', 'ext': 'mp4', 'acodec': 'none', 'vcodec': 'h265', 'preference': -1,
             'quality': 2, 'tbr': 234, 'width': 720, 'height': 1280},
        ]), 'h264_540p_699809-0')

    def test_other_sites_still_get_only_the_sound(self):
        self.assertEqual(chosen([
            {'format_id': '251', 'ext': 'webm', 'acodec': 'opus', 'vcodec': 'none', 'abr': 130},
            {'format_id': '18', 'ext': 'mp4', 'acodec': 'aac', 'vcodec': 'h264', 'tbr': 500, 'height': 360},
        ]), '251')

    def test_a_tiktok_slideshow_with_only_its_music_still_gets_that(self):
        self.assertEqual(chosen([{'format_id': 'audio', 'ext': 'mp3', 'acodec': 'mp3', 'vcodec': 'none'}]), 'audio')


if __name__ == '__main__':
    unittest.main()
