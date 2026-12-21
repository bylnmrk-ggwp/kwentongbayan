"""Voice Design on this PC: a new Tagalog voice for voices/, made up from a description alone (nobody's voice cloned),
with no account and no monthly limit. The voice server (tagalog_voice_server.py, VoxCPM2) must be running.

    .venv\\Scripts\\python.exe design_voice.py <name> "<description>" [--tries 8] [--keep 3]
                                              [--words "..."] [--line "..."] [--hz 140] [--replace]

1. The server designs --tries voices from the description, each reading --words (a few Tagalog sentences: a question,
   a turn, an exclamation, as a story has them).
2. Whisper (turbo, Tagalog) writes down what each one said. A design that drops or garbles a word can't be a voice:
   its words become the voice's clip text, and every line the voice ever reads is cloned from them. With --hz, a
   design whose middle pitch is not within HZ_NEAR of it can't be one either: a description alone doesn't hold the
   pitch (on 2026-12-21 "a young man, soft medium-high voice" came out from 142 to 241 Hz in eight designs).
3. The --keep clearest are cloned, the way a reel uses a voice, on the test lines (--line, or a hook, a question and a
   quiet line and more of the channel's narrator: six), and heard by Whisper again.
4. The one heard best over all of them wins; of those heard about as well, the one whose pitch moves the most (the
   most expressive).
5. Its pace is set so it talks at RATE syllables a second at speed 1 on PACE_LINES, as every voice does (set_pace()).
6. It is saved as voices/<name>.wav + .txt (+ .json with its pace), which the server serves at once as voxcpm:<name>.
   Every design and test line is kept in designs/<name>/ to listen to, with sample.mp3: the winner on the test lines.

A voice that already exists is never overwritten, unless --replace: then the old one is kept as <name>-dati.
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.error
import urllib.request
import warnings

os.environ.setdefault('TQDM_DISABLE', '1')
warnings.filterwarnings('ignore')

import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
VOICES = os.path.join(HERE, 'voices')
DESIGNS = os.path.join(HERE, 'designs')
SERVER = os.environ.get('TAGALOG_VOICE_URL', 'http://127.0.0.1:17494').rstrip('/')
FFMPEG = shutil.which('ffmpeg') or os.path.expandvars(
    r'%LOCALAPPDATA%\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.1-full_build\bin\ffmpeg.exe')

WORDS = ('Alam mo ba kung ano ang nangyari sa akin kahapon? Akala ko simpleng araw lang. Pero pagdating ko sa bahay, '
         'may naghihintay na sorpresa. Grabe, hindi ko talaga inasahan!')
# Six, not three: on 2026-12-21 a design heard word for word on 3 lines ran words together on 3 more ("pala ang" as
# "palang", "kaysa" as "kesa"), and its pace, matched on 3 lines, read 12% quicker than the voice it was matched to.
LINES = ['Bigla akong sinigawan ng asawa ko, dahil lang sa isang basang tuwalya.',
         'Naranasan mo na bang mapagod kahit wala ka namang ginagawa?',
         'Tahimik lang siya noon. Pero sa loob, unti-unti na pala siyang bumibitaw.',
         'Grabe, hindi ko talaga inakala na siya pala ang nagpadala ng sulat!',
         'Kaya tuwing Pasko, may bakanteng upuan sa hapag namin.',
         'At doon ko naintindihan, hindi pala pera ang hinihintay ni Nanay.']
# Every voice talks at one pace at speed 1, as people in a story do: RATE syllables a second of sound (talking() leaves
# out the pauses between phrases). Measured so on 2026-12-21: a real radio storyteller reading a letter
# (references/papa-dudut-istilo) talks at 5.6, creatory's two reels at 5.2 and 7.5, and the channel's voices had drifted
# from 4.9 (batang-lalaki) to 7.7 (ElevenLabs' at speed 1.15), too slow and too fast in one reel; the owner asked for
# the speed of a real person talking. 6.0 is a lively storyteller who is still easy to follow. A voice's pace
# (voices/<name>.json, set_pace.py) brings it there; a reel's speed (voicebox_tts.py --speed, 1 for most) goes on top.
RATE = 6.0
# The lines a voice's pace is set on: real lines from the channel's own reels, serious and lively, told and spoken. A
# voice reads a sad story slower than a cheerful one, as a person does (the narrator's own speed ran from 5.8 to 6.75
# over the reels of 2026-12-21), and on made-up test sentences every voice read about 9% quicker than on the reels'
# lines, so a pace set on those left every reel too slow.
PACE_LINES = ['Ilang buwan matapos ang hatol, nagbitiw siya bilang hukom.',
              'At may tanong ang mga abogado: bakit pula pa rin ang mantsa?',
              'Habang dumarami ang tagahanga ng banda, lumiliit naman ako sa buhay niya.',
              'Kinabukasan, ibinenta ko ang makinang panahi ng yumao kong lola.',
              'Sa isang tahimik na barangay nakatira ang pitong taong gulang na si Leo.',
              'Lumapit si Leo habang nagpupunas ng pawis.',
              'Ngumiti ang matanda at hinawakan ang kamay ng apo.',
              'Tumango si Maya, ngunit may isa pa siyang tanong.',
              'Pero kaya bang bayaran ng pera ang isang buong buhay?',
              'Alam mo ba kung bakit tayo nagmamano sa matatanda?',
              'Wala akong dalang kendi ngayon, apo, pero may ibibigay akong mas mahalaga.',
              'Bakit po parang mas seryoso kayo ni Nanay kapag naglilista ng mga plano?',
              'Huwag ka nang pumunta sa tugtog. Maiinip ka lang doon.',
              'Sabi ng hukuman, wala kang sala. Wala kang sala.']
CLEAR = 0.15        # the most of a design's words Whisper may miss before it is set aside
SAME = 0.02         # designs heard within this of the best count as heard as well
HZ_NEAR = 0.15      # with --hz, how far (a share of it, about 2.5 semitones) a design's middle pitch may be from it


def post(path, body):
    req = urllib.request.Request(SERVER + path, data=json.dumps(body).encode(), method='POST',
                                 headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=1800) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        sys.exit(f'the voice server said {e.code}: {e.read().decode(errors="replace")[:300]}')
    except urllib.error.URLError as e:
        sys.exit(f'the voice server is not reachable at {SERVER} ({e.reason}); it starts at logon, or run '
                 'install-startup.ps1')


# --- listening -----------------------------------------------------------------------------------------------------

_whisper = None


def heard(path):
    """What Whisper hears in a clip, in Tagalog. On the graphics card when there is room (VoxCPM2 may be holding it),
    else on the processor, as transcribe.py does."""
    global _whisper
    import torch
    import whisper
    if _whisper is None:
        try:
            _whisper = whisper.load_model('turbo', device='cuda' if torch.cuda.is_available() else 'cpu')
        except RuntimeError:
            torch.cuda.empty_cache()
            _whisper = whisper.load_model('turbo', device='cpu')
    fp16 = next(_whisper.parameters()).is_cuda
    return _whisper.transcribe(path, language='tl', fp16=fp16)['text'].strip()


def words(text):
    """A line's words for comparing: lower case, without marks; "’yan" is "yan" and "unti-unti" is "untiunti"."""
    text = re.sub(r"[’'`-]", '', text.lower())
    return re.sub(r'[^\w\s]', ' ', text).split()


def missed(said, meant):
    """The share of the meant words Whisper didn't hear as they are (word error rate)."""
    a, b = words(meant), words(said)
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            prev, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, prev + (x != y))
    return row[-1] / max(1, len(a))


def speech(path):
    """The clip's samples, its rate, and how long it speaks from its first sound to its last, in seconds."""
    y, sr = sf.read(path, dtype='float32')
    if y.ndim > 1:
        y = y.mean(axis=1)
    loud = np.flatnonzero(np.abs(y) > 0.02)
    return y, sr, ((loud[-1] - loud[0]) / sr if len(loud) else 0.0)


def talking(y, sr):
    """seconds a clip speaks, leaving out the quiet before its first sound, after its last, and every quiet longer than
    0.12 s between (a pause between phrases): how fast a voice says its words, whatever its pauses"""
    hop = max(1, int(sr * .01))
    n = len(y) // hop
    if not n:
        return 0.0
    db = 20 * np.log10(np.sqrt((y[:n * hop].reshape(n, hop) ** 2).mean(axis=1)) + 1e-9)
    frames, gap, seen = 0, 0, False
    for on in db > np.percentile(db, 98) - 32:
        if on:
            if seen and gap <= 12:
                frames += gap              # a stop inside a word or between two, not a pause
            frames, gap, seen = frames + 1, 0, True
        else:
            gap += 1
    return frames * hop / sr


def pace_rate(texts, seconds):
    """syllables a second over lines read in so many seconds of sound (talking())"""
    secs = sum(seconds)
    return sum(syllables(t) for t in texts) / secs if secs else 0.0


def syllables(text):
    return len(re.findall(r'[aeiou]', text.lower()))       # a Tagalog syllable has one vowel


def near(hz, target):
    """whether a middle pitch is within HZ_NEAR of the target (any pitch is, when there is no target)"""
    return not target or abs(hz / target - 1) <= HZ_NEAR


def pitch(y, sr):
    """The voice's middle pitch in Hz and how far it moves, in semitones (the spread of the voiced frames)."""
    import librosa
    f0, voiced, _ = librosa.pyin(y, fmin=65, fmax=600, sr=sr)
    f0 = f0[voiced & np.isfinite(f0)]
    if len(f0) < 10:
        return 0.0, 0.0
    mid = float(np.median(f0))
    return mid, float(np.std(12 * np.log2(f0 / mid)))


# --- the steps -----------------------------------------------------------------------------------------------------

def clone_lines(voice, lines, folder, tag):
    """voice reads each line as a reel would (speed 1: its own pace only); [(file, heard, missed, seconds of sound)]."""
    out = []
    for k, line in enumerate(lines):
        path = os.path.join(folder, f'{tag}-line{k + 1}.wav')
        open(path, 'wb').write(post('/v1/audio/speech', {'model': 'tts-1', 'voice': f'voxcpm:{voice}', 'input': line,
                                                         'response_format': 'wav', 'speed': 1.0}))
        said = heard(path)
        y, sr, _ = speech(path)
        out.append((path, said, missed(said, line), talking(y, sr)))
    return out


def talks_at(name, folder):
    """syllables a second voxcpm:<name> talks on PACE_LINES at speed 1, with its pace as it is (kept in folder)"""
    os.makedirs(folder, exist_ok=True)
    seconds = []
    for k, line in enumerate(PACE_LINES):
        path = os.path.join(folder, f'pace{k + 1}.wav')
        open(path, 'wb').write(post('/v1/audio/speech', {'model': 'tts-1', 'voice': f'voxcpm:{name}', 'input': line,
                                                         'response_format': 'wav', 'speed': 1.0}))
        y, sr, _ = speech(path)
        seconds.append(talking(y, sr))
    return pace_rate(PACE_LINES, seconds)


def set_pace(name, folder):
    """sets voices/<name>.json's pace (keeping its other settings) so the voice talks at RATE at speed 1; the
    syllables a second it talked, and its pace before and after"""
    path = os.path.join(VOICES, name + '.json')
    own = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
    old = float(own.get('pace', 1.0))
    rate = talks_at(name, folder)
    if not rate:
        return rate, old, old
    own['pace'] = round(min(1.4, max(0.6, old * RATE / rate)), 2)
    json.dump(own, open(path, 'w', encoding='utf-8'))
    return rate, old, own['pace']


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('name', help='the new voice, as reels ask for it: voxcpm:<name>')
    ap.add_argument('description', help='who the voice is, in English: age, kind of voice, how it speaks')
    ap.add_argument('--tries', type=int, default=8, help='designs to make (default 8)')
    ap.add_argument('--keep', type=int, default=3, help='clearest designs cloned on the test lines (default 3)')
    ap.add_argument('--words', default=WORDS, help="what each design reads: the voice's clip and its words")
    ap.add_argument('--line', action='append', help='a test line (again for more); default: 6 narrator lines')
    ap.add_argument('--hz', type=float, help="the voice's middle pitch: only designs within HZ_NEAR of it are kept")
    ap.add_argument('--replace', action='store_true', help='replace a voice of that name, keeping the old as <name>-dati')
    a = ap.parse_args()

    if not re.fullmatch(r'[a-z0-9]+(-[a-z0-9]+)*', a.name):
        ap.error('a name is lower-case letters and digits, with - between words (like kuwentista or lola-2)')
    target = os.path.join(VOICES, a.name)
    if os.path.exists(target + '.wav'):
        if not a.replace:
            ap.error(f'voxcpm:{a.name} exists; give --replace to replace it (the old one is kept as {a.name}-dati)')
        if os.path.exists(target + '-dati.wav'):
            ap.error(f'{a.name}-dati exists already; move it away first')
    lines = a.line or LINES
    folder = os.path.join(DESIGNS, a.name)
    os.makedirs(folder, exist_ok=True)

    # 1-2. designs, each heard by Whisper
    designs = []
    for k in range(1, a.tries + 1):
        path = os.path.join(folder, f'design{k}.wav')
        open(path, 'wb').write(post('/v1/voices/design', {'description': a.description, 'input': a.words}))
        said = heard(path)
        miss = missed(said, a.words)
        y, sr, _ = speech(path)
        hz, _ = pitch(y, sr)
        print(f'design {k}: missed {miss:.0%}, {hz:.0f} Hz  heard: {said}', flush=True)
        designs.append((miss, k, path, hz))
    clear = sorted((m, k, p) for m, k, p, hz in designs if m <= CLEAR and near(hz, a.hz))[:a.keep]
    if not clear:
        pitched = f' near {a.hz:.0f} Hz (within {HZ_NEAR:.0%})' if a.hz else ''
        sys.exit(f'no design{pitched} was heard clearly enough (each missed more than {CLEAR:.0%} of its words): '
                 'try again, or say the description differently')

    # 3. the clearest, cloned on the test lines. Each is a voice of its own for a moment (_try-<k>), then taken away.
    results = []
    for miss, k, path in clear:
        tryname = f'_try-{a.name}-{k}'
        shutil.copy(path, os.path.join(VOICES, tryname + '.wav'))
        open(os.path.join(VOICES, tryname + '.txt'), 'w', encoding='utf-8').write(a.words)
        try:
            read = clone_lines(tryname, lines, folder, f'design{k}')
        finally:
            for ext in ('.wav', '.txt'):
                os.remove(os.path.join(VOICES, tryname + ext))
        ys = [speech(p) for p, *_ in read]
        hz, spread = pitch(np.concatenate([y for y, _, _ in ys]), ys[0][1])
        score = (miss + sum(m for _, _, m, _ in read)) / (1 + len(read))
        rate = pace_rate(lines, [s for *_, s in read])
        print(f'design {k} cloned: missed {score:.0%} over all, {hz:.0f} Hz, moves {spread:.1f} semitones, '
              f'{rate:.1f} syllables a second', flush=True)
        for _, said, m, _ in read:
            print(f'    missed {m:.0%}: {said}', flush=True)
        results.append((score, spread, k, read, rate, hz))

    # 4. the winner
    best = min(r[0] for r in results)
    score, spread, k, read, rate, hz = max((r for r in results if r[0] <= best + SAME), key=lambda r: r[1])

    # 5-6. saved, its pace set, and a sample to listen to
    if os.path.exists(target + '.wav'):
        for ext in ('.wav', '.txt', '.json'):
            if os.path.exists(target + ext):
                os.replace(target + ext, f'{target}-dati{ext}')
    shutil.copy(os.path.join(folder, f'design{k}.wav'), target + '.wav')
    open(target + '.txt', 'w', encoding='utf-8').write(a.words)
    if os.path.exists(target + '.json'):
        os.remove(target + '.json')
    talked, _, pace = set_pace(a.name, os.path.join(folder, 'pace'))
    print(f'it talks at {talked:.1f} syllables a second: pace {pace}, for {RATE}', flush=True)
    json.dump({'description': a.description, 'design': k, 'missed': round(score, 3), 'hz': round(hz), 'pace': pace,
               'semitones': round(spread, 2)}, open(os.path.join(folder, 'chosen.json'), 'w', encoding='utf-8'), indent=1)

    sample = os.path.join(folder, 'sample.mp3')
    inputs = sum((['-i', p] for p, *_ in read), [])
    gaps = ''.join(f'[{i}:a]apad=pad_dur=0.45[a{i}];' for i in range(len(read)))
    joined = ''.join(f'[a{i}]' for i in range(len(read)))
    subprocess.run([FFMPEG, '-v', 'error', '-y', *inputs, '-filter_complex',
                    f'{gaps}{joined}concat=n={len(read)}:v=0:a=1,atempo={pace}[out]', '-map', '[out]',
                    '-c:a', 'libmp3lame', '-b:a', '96k', sample], check=True)
    print(f'saved voxcpm:{a.name} (design {k}: missed {score:.0%}, {hz:.0f} Hz, pace {pace}); listen: {sample}')


if __name__ == '__main__':
    main()
