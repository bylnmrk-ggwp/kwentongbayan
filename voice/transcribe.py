"""Listens to a video from a link and writes down what is said, so the worker can retell its story in a new version.

  .venv\\Scripts\\python.exe transcribe.py <link>

Prints one line of JSON: {"url", "title", "uploader", "seconds", "language", "text"}. On failure it prints the reason
as one line on stderr and exits with code 1, or with code 2 when the link has no video at all (an article, say), so the
worker lets Claude read that page instead. One video only: a playlist, a channel or a live stream is refused.

yt-dlp (Unlicense) fetches only the sound, from YouTube, Facebook, TikTok and most other sites, if the video is public.
TikTok's sound-only download is the music track the video uses (format "audio", the sound's playUrl), not what is said
in it: a 2026-12-19 drama gave a 5-minute song instead of its story. So that one is skipped, and the video with its own
sound is fetched instead (a few MB more).
For YouTube it runs a little JavaScript with Node (already on this PC) and yt-dlp-ejs, from yt-dlp[default].
Whisper writes it down; it knows Tagalog. With a Groq key it runs at Groq, in seconds (groq_listen.py). Without one, or
when Groq can't be reached, it runs here (openai/whisper, MIT, the "turbo" model, about 1.5 GB, downloaded on first
use): it uses the graphics card when there is room, else the processor (slower; the Tagalog voice may be holding
the card). Whisper needs ffmpeg on PATH.
"""
import glob, json, os, sys, tempfile, warnings

import groq_listen

os.environ.setdefault('TQDM_DISABLE', '1')
warnings.filterwarnings('ignore')
MAX_SECONDS = 15 * 60       # reels and shorts are a few minutes; a long video is almost surely the wrong link
# The best sound-only download, but never one named "audio" (TikTok's music track), else the best download that has
# sound in it (TikTok's video with its own sound), else whatever there is.
FORMAT = 'bestaudio[format_id!=audio]/best[acodec!=none]/bestaudio/best'


def fail(reason, code=1):
    print(reason, file=sys.stderr)
    sys.exit(code)


def wait_before_retry(n):
    return min(2 ** n, 30)      # 1, 2, 4 … 30 s: a dropped connection or a slow DNS answer has time to pass


def fetch(url, folder):
    import yt_dlp
    # Called from Python, yt-dlp retries nothing unless told (its 10 retries are a command-line default): a single DNS
    # blip on the video's server failed a reel. So retry as the command line does, with growing waits in between.
    opts = {'format': FORMAT, 'outtmpl': os.path.join(folder, 'sound.%(ext)s'), 'noplaylist': True,
            'extract_flat': 'in_playlist', 'js_runtimes': {'node': {}}, 'quiet': True, 'noprogress': True,
            'retries': 10, 'fragment_retries': 10, 'extractor_retries': 3,
            'retry_sleep_functions': {'http': wait_before_retry, 'fragment': wait_before_retry,
                                      'extractor': wait_before_retry}}
    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=False)
            if info.get('_type') in ('playlist', 'multi_video'):
                fail('the link is a playlist, a channel or a page of several videos; link one video')
            if info.get('is_live'):
                fail('the link is a live stream; link a finished video')
            seconds = info.get('duration')
            if seconds and seconds > MAX_SECONDS:
                fail(f'the video is {round(seconds / 60)} minutes long; the limit is {MAX_SECONDS // 60}')
            ydl.process_ie_result(info, download=True)
    except yt_dlp.utils.DownloadError as e:
        reason = str(e).replace('ERROR: ', '').strip()
        if 'Unsupported URL' in reason:
            fail('no video at the link', code=2)
        fail(f'could not get the video: {reason}')
    files = glob.glob(os.path.join(folder, 'sound.*'))
    if not files:
        fail('could not get the video: no sound was downloaded')
    return info, files[0]


def listen(path):
    said = groq_listen.hear(path)
    if said:
        return said
    import torch, whisper
    if torch.cuda.is_available():
        try:
            return whisper.load_model('turbo', device='cuda').transcribe(path, fp16=True)
        except RuntimeError:            # out of memory, or any other trouble on the card: the processor still works
            torch.cuda.empty_cache()
    return whisper.load_model('turbo', device='cpu').transcribe(path, fp16=False)


def main():
    if len(sys.argv) != 2 or not sys.argv[1].startswith(('http://', 'https://')):
        fail('usage: transcribe.py <http or https link>')
    url = sys.argv[1]
    with tempfile.TemporaryDirectory(prefix='kb-listen-', ignore_cleanup_errors=True) as folder:
        info, sound = fetch(url, folder)
        heard = listen(sound)
    text = ' '.join(heard.get('text', '').split())
    if not text:
        fail('the video has no speech to retell')
    sys.stdout.reconfigure(encoding='utf-8')
    print(json.dumps({'url': url, 'title': info.get('title') or '', 'uploader': info.get('uploader') or '',
                      'seconds': info.get('duration'), 'language': heard.get('language') or '', 'text': text},
                     ensure_ascii=False))


if __name__ == '__main__':
    main()
