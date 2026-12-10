"""Voiceover from Voicebox (local voice cloning), run from a reel folder.

Reads script.json (a list of sentences) and writes audio/vo_voicebox.wav plus audio/lines.json,
the same way the stick-figure engine's tts_kokoro.py does: one take per line, silence trimmed,
near-gapless, with a short beat after the hook and after questions.

    python voicebox_tts.py <voice> [--speed 1.1] [--model tts-1] [--instructions "fast, punchy, curious"]
    python voicebox_tts.py --list            # every voice Voicebox accepts

<voice> is a Voicebox profile name or id (your cloned voice), or a preset such as kokoro:am_michael.
Voicebox must be open: it serves its API on VOICEBOX_URL (default http://127.0.0.1:17493).
A voxcpm:* voice (the channel's Tagalog voice, voice/tagalog_voice_server.py) goes to TAGALOG_VOICE_URL instead
(default http://127.0.0.1:17494), which speaks the same API.
Standard library only.
"""
import argparse
import array
import io
import json
import os
import sys
import urllib.error
import urllib.request
import wave

VOICEBOX = os.environ.get('VOICEBOX_URL', 'http://127.0.0.1:17493').rstrip('/')
TAGALOG = os.environ.get('TAGALOG_VOICE_URL', 'http://127.0.0.1:17494').rstrip('/')
URL = VOICEBOX


def server_for(voice):
    return TAGALOG if voice and voice.startswith('voxcpm:') else VOICEBOX
HEADERS = {'Content-Type': 'application/json', 'X-Voicebox-Client-Id': 'viral-short'}
THRESHOLD = 0.01        # trim below this fraction of full scale, as tts_kokoro.py does
GAP = 0.12              # seconds of air between lines
BEAT = 0.12             # extra pause after the hook and after questions or exclamations


def call(path, body=None, timeout=600):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(URL + path, data=data, headers=HEADERS, method='POST' if data else 'GET')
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
        if URL == TAGALOG:
            sys.exit(f'The Tagalog voice is not reachable at {URL} ({e.reason}). It starts at logon; to start it now, '
                     'run voice\\install-startup.ps1 (log: voice\\voice.log).')
        sys.exit(f'Voicebox is not reachable at {URL} ({e.reason}). Open the Voicebox app: it serves its API while it runs.')


def list_voices():
    voices = json.loads(call('/v1/audio/voices'))['data']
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


def trim(samples, rate):
    """drop leading and trailing silence, keeping 20 ms before and 50 ms after the speech"""
    limit = THRESHOLD * 32767
    loud = [i for i, s in enumerate(samples) if abs(s) > limit]
    if not loud:
        return samples
    return samples[max(0, loud[0] - int(0.02 * rate)): loud[-1] + int(0.05 * rate)]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('voice', nargs='?', help='Voicebox profile name or id, or a preset like kokoro:am_michael')
    ap.add_argument('--speed', type=float, default=1.1, help='pitch-preserving speed-up, 0.25 to 4 (default 1.1)')
    ap.add_argument('--model', default='tts-1', help="Voicebox engine or model id; tts-1 means the profile's own engine")
    ap.add_argument('--instructions', help='delivery direction for engines that take it (Qwen)')
    ap.add_argument('--list', action='store_true', help='list the voices Voicebox accepts and exit')
    a = ap.parse_args()
    if a.list:
        list_voices()
        return
    if not a.voice:
        ap.error('give a voice (run with --list to see them)')
    global URL
    URL = server_for(a.voice)

    lines = [l.strip() for l in json.load(open('script.json', encoding='utf-8')) if l.strip()]
    if not lines:
        sys.exit('script.json has no sentences')
    os.makedirs('audio', exist_ok=True)
    out, meta, rate, t = array.array('h'), [], None, 0.0
    for i, line in enumerate(lines):
        body = {'model': a.model, 'voice': a.voice, 'input': line, 'response_format': 'wav', 'speed': a.speed}
        if a.instructions:
            body['instructions'] = a.instructions
        samples, r = read_wav(call('/v1/audio/speech', body))
        if rate is None:
            rate = r
        elif r != rate:
            sys.exit(f'line {i} came back at {r} Hz, the others at {rate} Hz')
        samples = trim(samples, rate)
        dur = len(samples) / rate
        meta.append({'i': i, 'text': line, 'start': round(t, 3), 'dur': round(dur, 3)})
        print(f'{i:2d} {dur:5.2f}s  {line}', flush=True)
        gap = GAP + (BEAT if i == 0 or line.endswith(('?', '!')) else 0)
        out.extend(samples)
        out.extend(array.array('h', bytes(2 * int(gap * rate))))
        t += dur + gap

    if sys.byteorder == 'big':
        out.byteswap()
    with wave.open('audio/vo_voicebox.wav', 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(out.tobytes())
    json.dump(meta, open('audio/lines.json', 'w', encoding='utf-8'), indent=1)
    print(f'wrote audio/vo_voicebox.wav: {len(out) / rate:.2f}s, voice {a.voice}')


if __name__ == '__main__':
    main()
