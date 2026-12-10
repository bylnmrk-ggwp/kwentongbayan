"""Listens to a video from a link and writes down what is said, so the worker can retell its story in a new version.

  .venv\\Scripts\\python.exe transcribe.py <link>

Prints one line of JSON: {"url", "title", "uploader", "seconds", "language", "text"}. On failure it prints the reason
as one line on stderr and exits with code 1.

yt-dlp (Unlicense) fetches only the sound, from YouTube, Facebook, TikTok and most other sites, if the video is public.
Whisper (openai/whisper, MIT, the "turbo" model, about 1.5 GB, downloaded on first use) writes it down; it knows
Tagalog. It uses the graphics card when there is room, else the processor (slower; the Tagalog voice may be holding
the card). Whisper needs ffmpeg on PATH.
"""
import glob, json, os, sys, tempfile, warnings

os.environ.setdefault('TQDM_DISABLE', '1')
warnings.filterwarnings('ignore')
MAX_SECONDS = 15 * 60       # reels and shorts are a few minutes; a long video is almost surely the wrong link


def fail(reason):
    print(reason, file=sys.stderr)
    sys.exit(1)


def fetch(url, folder):
    import yt_dlp
    opts = {'format': 'bestaudio/best', 'outtmpl': os.path.join(folder, 'sound.%(ext)s'), 'noplaylist': True,
            'quiet': True, 'no_warnings': True, 'noprogress': True}
    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=False)
            seconds = info.get('duration')
            if seconds and seconds > MAX_SECONDS:
                fail(f'the video is {round(seconds / 60)} minutes long; the limit is {MAX_SECONDS // 60}')
            ydl.download([url])
    except yt_dlp.utils.DownloadError as e:
        fail(f'could not get the video: {str(e).replace("ERROR: ", "").strip()}')
    files = glob.glob(os.path.join(folder, 'sound.*'))
    if not files:
        fail('could not get the video: no sound was downloaded')
    return info, files[0]


def listen(path):
    import torch, whisper
    if torch.cuda.is_available():
        try:
            return whisper.load_model('turbo', device='cuda').transcribe(path, fp16=True)
        except torch.cuda.OutOfMemoryError:
            torch.cuda.empty_cache()
    return whisper.load_model('turbo', device='cpu').transcribe(path, fp16=False)


def main():
    if len(sys.argv) != 2 or not sys.argv[1].startswith(('http://', 'https://')):
        fail('usage: transcribe.py <http or https link>')
    url = sys.argv[1]
    with tempfile.TemporaryDirectory(prefix='kb-listen-') as folder:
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
