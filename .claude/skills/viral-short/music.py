"""Original background music made in code, mixed under a reel's voice. Run with the kit's Python ("$PY": numpy, scipy,
soundfile).

    "$PY" music.py <mood> <in.wav> <out.wav> [--voice audio/vo.wav] [--seed 1] [--drama] [--track music.wav]

<in.wav> is the reel's sound so far (the voice, or the voice with its sound effects); <out.wav> is the same sound with
the music under it, just as long. The music sits 14 dB under the voice between lines and dips to 20 dB under it while
someone speaks (it follows --voice, default audio/vo.wav, else <in.wav>). It comes in within 0.4 s, so it is there on
the hook, and eases out over the last 0.8 s. With --drama (a Drama reel, the website's Uri) it is up front, as in the
sad story reels the owner sent on 2026-12-19: 6 dB under the voice, dipping only 1 dB while someone speaks.

--track lays a piece of music made elsewhere (musika.py's, for a Drama reel) under the voice instead of the music made
here, at the same level: cut to the reel's length, or looped with a 2 s crossfade if it runs short, and with its own
swells cut to a quarter (in dB), so a quiet intro is still heard on the hook and a full chorus doesn't crowd the words.
<mood> is then only a label.

Moods:
  pamilya    a sad family story: soft piano arpeggios and strings, A minor, 66 bpm
  pag-ibig   a sad story of a couple: fingerpicked guitar and a soft pad, C major leaning sad, 72 bpm
  kaba       fear or suspense: a low drone, a slow heartbeat, a few high notes far apart
  pag-asa    hope, a win, a happy ending: warm piano, strings and bass, C major, 84 bpm
The chord progressions and patterns are common building blocks, never another song's melody, so the music is the
channel's own and safe to post.
"""
import argparse, os, sys
import numpy as np, soundfile as sf
from scipy import signal

SR = 44100
MOODS = ('pamilya', 'pag-ibig', 'kaba', 'pag-asa')
UNDER, UNDER_SPEECH = 14, 20       # dB under the voice: between lines, and while someone speaks
# A Drama reel's music, measured the same way (voice_rms below) in the reel the owner sent on 2026-12-19 with "may
# background music talaga": a song about 5 dB under the voice and not dipped under the words.
DRAMA_UNDER, DRAMA_UNDER_SPEECH = 6, 7


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def tail(seconds):
    return int((seconds + 2.5) * SR)       # room for a note to ring after it is let go


def piano(m, dur, vel, rng):
    f, n = hz(m), tail(dur)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for k in range(1, 11):
        fk = k * f * np.sqrt(1 + .0003 * k * k)          # a piano's slightly stretched overtones
        if fk > SR * .45:
            break
        y += np.sin(2 * np.pi * fk * t + rng.uniform(0, 6.28)) * np.exp(-t * (.55 + .38 * k) * (f / 262) ** .35) / k ** 1.6
    y *= np.minimum(1, t / .004) * np.where(t < dur, 1, np.exp(-(t - dur) * 7))
    hammer = signal.lfilter(*signal.butter(2, 2500 / (SR / 2)), rng.standard_normal(n)) * np.exp(-t * 90) * .04
    return (y + hammer) * vel


def guitar(m, dur, vel, rng):
    """a plucked string (Karplus-Strong), let ring for dur"""
    f, n = hz(m), tail(dur)
    # the loop's period must be SR / f exactly: p samples of delay, half a sample from the averaging filter, and the
    # rest (d) from an allpass, or high notes come out flat
    period = SR / f
    p = int(np.floor(period - .6))
    d = period - .5 - p
    c, g = (1 - d) / (1 + d), .997
    excite = np.zeros(n)
    excite[:p] = signal.lfilter([.5, .5], [1], rng.uniform(-1, 1, p))       # a softer pluck than plain noise
    a = np.zeros(p + 3)
    a[0], a[1] = 1, c
    a[p] -= .5 * g * c
    a[p + 1] -= .5 * g * (1 + c)
    a[p + 2] -= .5 * g
    y = signal.lfilter([1, c], a, excite)
    t = np.arange(n) / SR
    y *= np.where(t < dur, 1, np.exp(-(t - dur) * 5))
    body = signal.lfilter(*signal.butter(2, [90 / (SR / 2), 3200 / (SR / 2)], 'band'), y)
    return (y * .6 + body * .6) * vel


def pad(chord, dur, vel):
    """strings: three slightly detuned saws per note, filtered soft, slow in and out"""
    n = tail(dur)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for m in chord:
        for d in (-.004, 0, .0045):
            y += signal.sawtooth(2 * np.pi * hz(m) * (1 + d) * t + 3 * d * np.sin(2 * np.pi * 5 * t))
    y = signal.lfilter(*signal.butter(2, 1500 / (SR / 2)), y) / (3 * len(chord))
    y *= np.minimum(1, t / .9) * np.where(t < dur, 1, np.exp(-(t - dur) * 2.2))
    return y * vel


def thump(f0=52, dur=.35):
    t = np.arange(int(dur * SR)) / SR
    return np.sin(2 * np.pi * f0 * t * (1 - .25 * t / dur)) * np.exp(-t * 14)


def reverb(x, seconds=2.0, wet=.28, seed=5):
    n = int(seconds * SR)
    t = np.arange(n) / SR
    ir = np.random.default_rng(seed).standard_normal(n) * np.exp(-t * 6.9 / seconds)
    ir = signal.lfilter(*signal.butter(1, 4200 / (SR / 2)), ir)
    ir /= np.sqrt(np.sum(ir ** 2))
    return x * (1 - wet) + signal.fftconvolve(x, ir)[:len(x)] * wet * 2.2


def place(buf, x, at):
    i = int(at * SR)
    if 0 <= i < len(buf):
        j = min(len(buf), i + len(x))
        buf[i:j] += x[:j - i]


# chords as MIDI notes, lowest first; the bass plays the first note two octaves down
A_MIN, F_MAJ, C_MAJ, G_MAJ, E_MIN = (57, 60, 64), (53, 57, 60), (48, 52, 55), (55, 59, 62), (52, 55, 59)


def score(mood, seconds, seed):
    rng = np.random.default_rng(seed)
    n = int(seconds * SR) + SR
    out = np.zeros(n)
    if mood == 'kaba':
        t = np.arange(n) / SR
        swell = .6 + .4 * np.sin(2 * np.pi * t / 11)
        out += (np.sin(2 * np.pi * 55 * t) + .7 * np.sin(2 * np.pi * 58.27 * t)) * .22 * swell   # A and B flat rub
        out += signal.lfilter(*signal.butter(2, [200 / (SR / 2), 900 / (SR / 2)], 'band'), rng.standard_normal(n)) * .05 * swell
        beat = 1.15
        for k in range(int(seconds / beat) + 1):
            place(out, thump() * .55, k * beat)
            place(out, thump(48) * .35, k * beat + .28)
        at = 2.0
        while at < seconds:
            place(out, piano(rng.choice([81, 82, 88, 76]), 1.2, .22, rng), at)
            at += rng.uniform(3.5, 6.0)
        return reverb(out, 3.0, .35)

    if mood == 'pamilya':
        bpm, chords, inst = 66, [A_MIN, F_MAJ, C_MAJ, G_MAJ], 'piano'
    elif mood == 'pag-ibig':
        bpm, chords, inst = 72, [C_MAJ, E_MIN, A_MIN, F_MAJ], 'guitar'
    else:
        bpm, chords, inst = 84, [C_MAJ, G_MAJ, A_MIN, F_MAJ], 'piano'
    beat = 60 / bpm
    bar = 4 * beat
    play = piano if inst == 'piano' else guitar
    for b in range(int(seconds / bar) + 1):
        ch = chords[b % len(chords)]
        t0 = b * bar
        full = b >= len(chords)                     # the first time round is softer: it builds
        tones = [ch[0], ch[1], ch[2], ch[0] + 12, ch[1] + 12, ch[2] + 12]
        if inst == 'piano':
            pattern = [0, 2, 3, 4, 5, 4, 3, 2]                # broken chord in eighths
            place(out, piano(ch[0] - 24, bar, .55, rng) + piano(ch[0] - 12, bar, .3, rng), t0)
        else:
            pattern = [3, 1, 4, 2, 5, 2, 4, 1]                # fingerpicking over the thumb
            place(out, guitar(ch[0] - 12, 2 * beat, .8, rng), t0)
            place(out, guitar(ch[2] - 12, 2 * beat, .6, rng), t0 + 2 * beat)
        for k, idx in enumerate(pattern):
            vel = (.34 if k % 2 == 0 else .26) * (1.0 if full else .8) * rng.uniform(.9, 1.1)
            place(out, play(tones[idx], beat * .9, vel, rng), t0 + k * beat / 2 + rng.uniform(0, .012))
        if full or mood == 'pag-asa':
            place(out, pad(ch, bar, .16 if mood != 'pag-ibig' else .1), t0)
        if full and b % 2 == 0:                                # a single high note now and then, never a tune
            place(out, play(ch[rng.integers(0, 3)] + 24, beat * 1.8, .18, rng), t0 + rng.choice([0, 2]) * beat)
    return reverb(out)


def envelope(x, sr, window=.05):
    """how much someone is speaking, 0 to 1, rising fast and falling over about 0.3 s"""
    k = max(1, int(window * sr))
    e = np.convolve(np.abs(x), np.ones(k) / k, mode='same')
    top = np.percentile(e, 95) or 1.0
    e = np.clip(e / (top * .25), 0, 1)
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    return uniform_filter1d(maximum_filter1d(e, int(.3 * sr)), int(.1 * sr))


def mono(path):
    x, sr = sf.read(path, dtype='float64', always_2d=True)
    return x.mean(axis=1), sr


def fit(music, n, sr, fade=2.0):
    """music cut to n samples, or looped with a crossfade until it is that long"""
    k = max(1, min(int(fade * sr), len(music) // 4))
    ramp = np.linspace(0, 1, k)
    out = music
    while len(out) < n:
        out = np.concatenate([out[:-k], out[-k:] * (1 - ramp) + music[:k] * ramp, music[k:]])
    return out[:n]


def level(music, sr, window=3.0, keep=.25, most=12):
    """a piece's slow swells cut to `keep` of their size in dB (never lifting a part by more than `most` dB)"""
    from scipy.ndimage import uniform_filter1d
    env = np.sqrt(np.maximum(uniform_filter1d(music ** 2, int(window * sr)), 0)) + 1e-9
    return music * np.minimum((np.median(env) / env) ** (1 - keep), 10 ** (most / 20))


def mix(mood, src, dst, voice_path=None, seed=1, drama=False, track=None):
    base, sr = mono(src)
    voice, vsr = mono(voice_path) if voice_path and os.path.exists(voice_path) else (base, sr)
    if vsr != sr:
        voice = signal.resample_poly(voice, sr, vsr)
    voice = np.pad(voice, (0, max(0, len(base) - len(voice))))[:len(base)]
    seconds = len(base) / sr
    music, msr = mono(track) if track else (score(mood, seconds, seed), SR)
    if msr != sr:
        music = signal.resample_poly(music, sr, msr)
    music = fit(music, len(base), sr)
    if track:
        music = level(music, sr)
    speaking = envelope(voice, sr)
    loud = np.abs(voice) > np.percentile(np.abs(voice), 90) * .3
    voice_rms = np.sqrt(np.mean(voice[loud] ** 2)) if loud.any() else .1
    under, under_speech = (DRAMA_UNDER, DRAMA_UNDER_SPEECH) if drama else (UNDER, UNDER_SPEECH)
    music *= voice_rms * 10 ** (-under / 20) / (np.sqrt(np.mean(music ** 2)) or 1)
    music *= 10 ** (-(under_speech - under) / 20 * speaking)
    t = np.arange(len(base)) / sr
    music *= np.minimum(1, t / .4) * np.clip((seconds - t) / .8, 0, 1)
    out = base + music
    peak = np.max(np.abs(out))
    if peak > .98:
        out *= .98 / peak
    sf.write(dst, out.astype(np.float32), sr, subtype='PCM_16')
    return music


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('mood')
    ap.add_argument('src', help="the reel's sound so far (voice, or voice and sound effects)")
    ap.add_argument('dst', help='where the sound with music goes')
    ap.add_argument('--voice', default='audio/vo.wav', help='the voice alone, for ducking (default audio/vo.wav)')
    ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--drama', action='store_true', help='a Drama reel: up front, hardly dipped')
    ap.add_argument('--track', help="music made elsewhere (musika.py's) to lay under the voice instead")
    a = ap.parse_args()
    if a.mood not in MOODS:
        sys.exit(f'unknown mood "{a.mood}": use one of {", ".join(MOODS)}')
    mix(a.mood, a.src, a.dst, a.voice, a.seed, a.drama, a.track)
    print(f'wrote {a.dst}: {a.track or a.mood + " music"} under {a.src}{" (drama)" if a.drama else ""}')


if __name__ == '__main__':
    main()
