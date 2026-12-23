"""Has Groq's Whisper write down what a sound file says: about a second for a whole reel, and the graphics card stays free.

hear() answers None when there is no key (GROQ_API_KEY in worker/.env) or Groq can't be used just now (no internet, the
day's requests are used up, about 100 for each model), and the caller then listens on this PC as before. The sound is
sent to Groq, so only send what is or will be public: a reel's voiceover, or a public video the owner linked.
"""
import os, subprocess, sys, tempfile, time

URL = 'https://api.groq.com/openai/v1/audio/transcriptions'
FAST, BEST = 'whisper-large-v3-turbo', 'whisper-large-v3'      # each has its own daily requests
ENV_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'worker', '.env')
MAX_BYTES = 24_000_000      # Groq takes files up to 25 MB
MAX_WAIT = 60               # seconds


def key():
    """From the environment, else from worker/.env (a worker started before the key was saved doesn't have it yet)."""
    if 'GROQ_API_KEY' in os.environ:
        return os.environ['GROQ_API_KEY'].strip()
    try:
        with open(ENV_FILE, encoding='utf-8') as f:
            return next((l.split('=', 1)[1].strip().strip('"\'') for l in f if l.startswith('GROQ_API_KEY=')), '')
    except OSError:
        return ''


def hear(path, language=None, model=FAST):
    """{'text', 'language', 'words': [{'word', 'start', 'end'}, …]}, or None (see above)."""
    k = key()
    if not k:
        return None
    try:
        import requests
        with tempfile.TemporaryDirectory(prefix='kb-groq-') as d:
            small = os.path.join(d, 'sound.flac')       # 16 kHz mono is what Whisper hears anyway
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-vn', '-ac', '1', '-ar', '16000', small],
                           check=True, capture_output=True)
            if os.path.getsize(small) > MAX_BYTES:
                raise ValueError('the sound is too long for Groq')
            with open(small, 'rb') as f:
                sound = f.read()
            data = {'model': model, 'response_format': 'verbose_json', 'timestamp_granularities[]': 'word',
                    **({'language': language} if language else {})}
            for last in (False, True):
                r = requests.post(URL, headers={'Authorization': f'Bearer {k}'}, data=data,
                                  files={'file': ('sound.flac', sound)}, timeout=(10, 120))
                wait = r.headers.get('retry-after', '')
                if last or r.status_code != 429 or not wait.isdigit() or int(wait) > MAX_WAIT:
                    break
                time.sleep(int(wait) + 1)       # too many in one minute, not in the day
        if r.status_code != 200:
            raise ValueError(f'Groq answered {r.status_code}')
        said = r.json()
        return {'text': said['text'].strip(), 'language': said.get('language') or '', 'words': said.get('words') or []}
    except (OSError, ValueError, KeyError, subprocess.CalledProcessError) as e:      # requests' errors are OSErrors
        # only the kind of a connection error: its message is long
        print(f'Groq not used ({e if type(e) is ValueError else type(e).__name__}); listening on this PC', file=sys.stderr)
        return None
