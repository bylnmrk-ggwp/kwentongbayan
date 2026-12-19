"""The channel's Tagalog voice: VoxCPM2 (openbmb/VoxCPM2, Apache-2.0, a model trained on Tagalog among 30 languages)
behind the same POST /v1/audio/speech API as Voicebox. voicebox_tts.py sends every voxcpm:* voice here by itself.

    .venv\\Scripts\\python.exe tagalog_voice_server.py [port]        (default 17494; Voicebox keeps 17493)

A voice is a reference clip in voices/: <name>.wav plus <name>.txt, the clip's exact words, and optionally <name>.json
with {"pace": 0.78}: the voice's own speed, multiplied into every request's speed. Ask for it as "voxcpm:<name>".
Every line is cloned from its voice's clip, so a voice sounds like the same person in every reel. kuwentista is the
narrator (since 2026-12-18: a lively young storyteller, made with Voice Design from "A cheerful young Filipino man, about
twenty two, medium-high voice, playful and emotional storytelling, lots of expression, casual Tagalog"); lalaki, the
calm one before it, and lalaki-dati stay for anyone who asks for them.
The character voices (lolo, lola, batang-lalaki, batang-babae, babae, ginoo, and a -2 of each) were made once with
VoxCPM2's Voice Design, from a description alone such as "An elderly Filipino woman in her seventies, gentle, soft and
slightly shaky voice", and kept as clips; voicebox_tts.py gives a script line tagged [lola] the voice voxcpm:lola.
babae was made again on 2026-12-20, when the owner asked for a new one (Whisper misheard 2 of 3 lines read with the
old clip), from "A Filipino woman in her twenties, relaxed natural speaking voice, not high-pitched, clear and
expressive, casual Tagalog": Whisper heard every word of its drama test lines, at 260-330 Hz.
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


def pace(name):
    # VoxCPM2 speaks quickly (lalaki: 6.3 syllables a second, and voicebox_tts.py asks for 1.1 on top); a storyteller
    # is nearer 5 to 5.5. The pace slows a voice whatever speed the caller asks for.
    try:
        return float(json.load(open(os.path.join(VOICES, name + '.json'), encoding='utf-8')).get('pace', 1.0))
    except FileNotFoundError:
        return 1.0


def speak(text, name, speed):
    global last_used
    clip = os.path.join(VOICES, name + '.wav')
    words = open(os.path.join(VOICES, name + '.txt'), encoding='utf-8').read().strip()
    speed = min(4.0, max(0.5, speed * pace(name)))
    with lock:
        m = load()
        wav = m.generate(text=text, prompt_wav_path=clip, prompt_text=words, reference_wav_path=clip,
                         cfg_value=2.0, inference_timesteps=10)
        rate = m.tts_model.sample_rate
        last_used = time.time()
    pcm = io.BytesIO()
    sf.write(pcm, np.asarray(wav), rate, format='WAV', subtype='PCM_16')
    if abs(speed - 1.0) < 0.01:
        return pcm.getvalue()
    # pitch-preserving speed change, as Voicebox does for the speed field
    with tempfile.TemporaryDirectory() as d:
        src, dst = os.path.join(d, 'in.wav'), os.path.join(d, 'out.wav')
        open(src, 'wb').write(pcm.getvalue())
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
        if self.path.rstrip('/') != '/v1/audio/speech':
            return self.fail(404, 'not found')
        try:
            body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        except (ValueError, TypeError):
            return self.fail(400, 'the request body is not JSON')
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


threading.Thread(target=unload_when_idle, daemon=True).start()
log(f'Tagalog voice (VoxCPM2) on 127.0.0.1:{PORT}; voices: {", ".join(f"voxcpm:{v}" for v in voices()) or "none"}')
HTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
