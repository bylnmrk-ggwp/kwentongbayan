"""The channel's Tagalog voice: VoxCPM2 (openbmb/VoxCPM2, Apache-2.0, a model trained on Tagalog among 30 languages)
behind the same POST /v1/audio/speech API as Voicebox. voicebox_tts.py sends every voxcpm:* voice here by itself.

    .venv\\Scripts\\python.exe tagalog_voice_server.py [port]        (default 17494; Voicebox keeps 17493)

A voice is a reference clip in voices/: <name>.wav plus <name>.txt, the clip's exact words, and optionally <name>.json
with its own settings, as ElevenLabs keeps speed and stability for a voice: {"pace": 0.78, "cfg": 2.5}. pace is the
voice's own speed, multiplied into every request's speed. cfg is how steady or free it reads (VoxCPM2's guidance,
1.0 to 3.5, default 2.0): higher keeps closer to its clip and the words, steadier; lower lets it vary more, freer and
more expressive, with more chance of a slurred word. Ask for it as "voxcpm:<name>".
Every line is cloned from its voice's clip, so a voice sounds like the same person in every reel. kuwentista is the
narrator. Since 2026-12-21 (the owner's pick) it is a deeper young storyteller made with design_voice.py from "A
confident young Filipino man in his mid twenties, clear and warm medium voice, energetic and expressive storyteller,
crisp pronunciation, natural casual Tagalog": the 5th of 8 designs, about 110-120 Hz, at pace 0.72 to read as quickly
as the one before (timed on 6 lines). It talks casually, as asked: Whisper hears about 1 word in 10 run together
("pala ang" as "palang", "doon" as "dun"), against 1 in 50 for the one before; a steadier cfg (2.5, 3.0) didn't change
that. The one before (2026-12-18, a lively medium-high voice from "A cheerful young Filipino man, about twenty two,
medium-high voice, playful and emotional storytelling, lots of expression, casual Tagalog") is kuwentista-dati;
lalaki, the calm one before that, and lalaki-dati stay for anyone who asks for them.
The character voices (lolo, lola, batang-lalaki, batang-babae, babae, ginoo, and a -2 of each) were made once with
VoxCPM2's Voice Design, from a description alone such as "An elderly Filipino woman in her seventies, gentle, soft and
slightly shaky voice", and kept as clips; voicebox_tts.py gives a script line tagged [lola] the voice voxcpm:lola.
babae was made again on 2026-12-20, when the owner asked for a new one (Whisper misheard 2 of 3 lines read with the
old clip), from "A Filipino woman in her twenties, relaxed natural speaking voice, not high-pitched, clear and
expressive, casual Tagalog": Whisper heard every word of its drama test lines, at 260-330 Hz.
POST /v1/voices/design {"description": "...", "input": "..."} is Voice Design itself: a new voice, made up from the
description alone (nobody's voice cloned), reading the input once, as WAV. design_voice.py uses it to make a voice for
voices/ and keep the clearest of several.
The model loads on the first request and leaves the graphics card after VOICE_IDLE_SECONDS (default 600) of quiet.
"""
import gc, io, json, os, shutil, subprocess, sys, tempfile, threading, time, warnings

os.environ.setdefault('TQDM_DISABLE', '1')       # VoxCPM's progress bars would fill voice.log
warnings.filterwarnings('ignore', category=FutureWarning)
from http.server import BaseHTTPRequestHandler, HTTPServer

import numpy as np
import soundfile as sf
import torch
from voxcpm import VoxCPM

HERE = os.path.dirname(os.path.abspath(__file__))
VOICES = os.path.join(HERE, 'voices')
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 17494
IDLE = float(os.environ.get('VOICE_IDLE_SECONDS', 600))
FFMPEG = shutil.which('ffmpeg') or os.path.expandvars(
    r'%LOCALAPPDATA%\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.1-full_build\bin\ffmpeg.exe')

lock = threading.Lock()          # one model, one graphics card: one line at a time, and never unloaded mid-line
model, last_used = None, 0.0


def log(msg):
    print(f'{time.strftime("%Y-%m-%d %H:%M:%S")} {msg}', flush=True)


def load():
    global model
    if model is None:
        log('loading VoxCPM2 onto the graphics card')
        # optimize=False skips torch.compile, which spent minutes warming up on Windows before the first word.
        # The model files are cached after the first download, so a network drop doesn't stop the voice.
        try:
            model = VoxCPM.from_pretrained('openbmb/VoxCPM2', load_denoiser=False, optimize=False, local_files_only=True)
        except Exception:
            model = VoxCPM.from_pretrained('openbmb/VoxCPM2', load_denoiser=False, optimize=False)
    return model


def unload_when_idle():
    global model
    while True:
        time.sleep(15)
        with lock:
            if model is not None and time.time() - last_used > IDLE:
                model = None
                gc.collect()
                torch.cuda.empty_cache()
                log('idle: freed the graphics card')


def voices():
    return sorted(f[:-4] for f in os.listdir(VOICES) if f.endswith('.wav') and os.path.exists(os.path.join(VOICES, f[:-4] + '.txt')))


def settings(name):
    """A voice's pace and cfg (<name>.json), each 1.0 and 2.0 when it doesn't say.
    VoxCPM2 speaks quickly (lalaki: 6.3 syllables a second, and voicebox_tts.py asks for 1.1 on top); a storyteller
    is nearer 5 to 5.5. The pace slows a voice whatever speed the caller asks for."""
    try:
        own = json.load(open(os.path.join(VOICES, name + '.json'), encoding='utf-8'))
    except FileNotFoundError:
        own = {}
    return float(own.get('pace', 1.0)), min(3.5, max(1.0, float(own.get('cfg', 2.0))))


def generate(text, cfg=2.0, **clip):
    """VoxCPM2 reading the text, as 16-bit WAV: cloned from a clip, or with no clip, designed from a "(description)"
    in front of the text."""
    global last_used
    with lock:
        m = load()
        wav = m.generate(text=text, cfg_value=cfg, inference_timesteps=10, **clip)
        rate = m.tts_model.sample_rate
        last_used = time.time()
    pcm = io.BytesIO()
    sf.write(pcm, np.asarray(wav), rate, format='WAV', subtype='PCM_16')
    return pcm.getvalue()


def design(description, text):
    # VoxCPM2 reads a control instruction in brackets before the words (its CLI's `design --control`); a bracket inside
    # the description would end it early.
    description = ' '.join(description.replace('(', ' ').replace(')', ' ').split())
    return generate(f'({description}){text}')


def speak(text, name, speed):
    clip = os.path.join(VOICES, name + '.wav')
    words = open(os.path.join(VOICES, name + '.txt'), encoding='utf-8').read().strip()
    pace, cfg = settings(name)
    speed = min(4.0, max(0.5, speed * pace))
    audio = generate(text, cfg, prompt_wav_path=clip, prompt_text=words, reference_wav_path=clip)
    if abs(speed - 1.0) < 0.01:
        return audio
    # pitch-preserving speed change, as Voicebox does for the speed field
    with tempfile.TemporaryDirectory() as d:
        src, dst = os.path.join(d, 'in.wav'), os.path.join(d, 'out.wav')
        open(src, 'wb').write(audio)
        subprocess.run([FFMPEG, '-v', 'error', '-y', '-i', src, '-filter:a', f'atempo={speed}', '-c:a', 'pcm_s16le', dst],
                       check=True)
        return open(dst, 'rb').read()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):        # the request lines are noise in voice.log; speak() logs what matters
        pass

    def reply(self, code, body, kind='application/json'):
        self.send_response(code)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def fail(self, code, message):
        log(f'refused: {message}')
        self.reply(code, json.dumps({'error': {'message': message}}).encode())

    def do_GET(self):
        if self.path.rstrip('/') != '/v1/audio/voices':
            return self.fail(404, 'not found')
        data = [{'id': f'voxcpm:{v}', 'name': v, 'kind': 'clone', 'engine': 'voxcpm2', 'language': 'tl'} for v in voices()]
        self.reply(200, json.dumps({'data': data}).encode())

    def do_POST(self):
        path = self.path.rstrip('/')
        if path not in ('/v1/audio/speech', '/v1/voices/design'):
            return self.fail(404, 'not found')
        try:
            body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        except (ValueError, TypeError):
            return self.fail(400, 'the request body is not JSON')
        if path == '/v1/voices/design':
            return self.design(body)
        name = str(body.get('voice', '')).split(':', 1)[-1]
        if name not in voices():
            return self.fail(400, f'unknown voice "{body.get("voice")}"; this server has: '
                                  + ', '.join(f'voxcpm:{v}' for v in voices()))
        text = str(body.get('input', '')).strip()
        if not text:
            return self.fail(400, 'input is empty')
        speed = min(4.0, max(0.25, float(body.get('speed', 1.0))))
        try:
            t = time.time()
            audio = speak(text, name, speed)
            log(f'voxcpm:{name} {len(text)} characters in {time.time() - t:.1f} s')
            self.reply(200, audio, 'audio/wav')
        except Exception as e:      # report it to the caller instead of dropping the connection
            self.fail(500, f'{type(e).__name__}: {e}')

    def design(self, body):
        description, text = (str(body.get(k, '')).strip() for k in ('description', 'input'))
        if not description or not text:
            return self.fail(400, 'give a description and an input')
        if len(description) > 500:
            return self.fail(400, 'the description is longer than 500 letters')
        try:
            t = time.time()
            audio = design(description, text)
            log(f'designed a voice ({len(description)} letters of description) reading {len(text)} characters in {time.time() - t:.1f} s')
            self.reply(200, audio, 'audio/wav')
        except Exception as e:
            self.fail(500, f'{type(e).__name__}: {e}')


threading.Thread(target=unload_when_idle, daemon=True).start()
log(f'Tagalog voice (VoxCPM2) on 127.0.0.1:{PORT}; voices: {", ".join(f"voxcpm:{v}" for v in voices()) or "none"}')
HTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
