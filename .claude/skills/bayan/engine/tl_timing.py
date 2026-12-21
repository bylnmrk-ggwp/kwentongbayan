# Word timings for a Tagalog voiceover (bayan engine), run from the reel folder. English speech models (kit/words.py, align.py) fail on Tagalog.
# align.py matches an English speech model against the script; on pure Tagalog it matched 32 of 109
# words and squeezed whole sentences into half a second. This uses what voicebox_tts.py already knows:
# audio/lines.json holds each sentence's exact span in the take. Inside a sentence, the pauses in the
# audio are matched to its commas, colons and question marks, and the words in each piece share its
# time by syllable count (Tagalog is syllable-timed: one syllable per vowel).
# Writes audio/vo.words.json (for captions.py) and src/words.js (WORDS with each word's line, VO_END, and LAKAS: the voice's
# loudness every 10 ms, so a talking mouth opens with the voice and shuts in its pauses: src/bibig.js).
import functools, json, re, sys
import numpy as np, soundfile as sf

vo = sys.argv[1] if len(sys.argv) > 1 else 'audio/vo.wav'
lines = json.load(open('audio/lines.json', encoding='utf-8'))
script = json.load(open('script.json', encoding='utf-8'))
# "[lola] Sino?" is read by Lola's voice, "[lola|scared] Sino?" acted scared: neither tag is said
untag = lambda s: re.sub(r'^\s*\[[A-Za-z0-9-]+(?:\s*\|[^\[\]]*)?\]\s*', '', s).strip()
assert [l['text'] for l in lines] == [untag(s) for s in script if s.strip()], 'audio/lines.json is from another script: make the voice again'
a, sr = sf.read(vo, dtype='float32')
if a.ndim > 1: a = a.mean(1)
dur = len(a) / sr
# vo.wav may have lost its first few ms to make.sh's trim (silenceremove at -45 dB): shift lines.json by as much
take, tsr = sf.read('audio/vo_voicebox.wav', dtype='float32')
if take.ndim > 1: take = take.mean(1)
lead = int(np.argmax(np.abs(take) > 10 ** (-45 / 20))) / tsr if abs(len(take) / tsr - dur) > 1e-3 else 0.0

HOP = .01
n = int(len(a) / (sr * HOP))
rms = np.array([np.sqrt(np.mean(a[int(i * HOP * sr):int((i + 1) * HOP * sr)] ** 2) + 1e-12) for i in range(n)])
db = 20 * np.log10(rms)

def pauses(t0, t1):
    """quiet runs of 80 ms or more inside [t0, t1], as (start, end); the stop before p, t, k or g (50 to 70 ms) is not a pause"""
    i0, i1 = int(t0 / HOP), min(n, int(t1 / HOP))
    seg = db[i0:i1]
    if len(seg) == 0: return []
    floor = np.percentile(seg, 95) - 28          # 28 dB under the loud part of this sentence
    out, run = [], None
    for k, v in enumerate(seg):
        if v < floor:
            run = k if run is None else run
        elif run is not None:
            if k - run >= 8 and run > 3: out.append(((i0 + run) * HOP, (i0 + k) * HOP))
            run = None
    return out

syl = lambda w: max(1, len(re.findall(r'[aeiou]', w.lower())))
weight = lambda w: syl(w) + .15 * len(re.sub(r'[^a-z]', '', w.lower()))

words = []
for li, L in enumerate(lines):
    t0, t1 = max(0.0, L["start"] - lead), L['start'] + L['dur'] - lead - .05
    ws = L['text'].split()
    wt = [weight(w) for w in ws]
    cum = np.cumsum([0] + wt) / sum(wt)
    # breaks after punctuation, each with the time it would fall at if the sentence were spoken evenly
    brk = [k for k, w in enumerate(ws[:-1]) if re.search(r'[,.:;?!…]["”]?$', w)]
    cand = pauses(t0, t1)
    # breaks take pauses in order (a later break never gets an earlier pause), each pause within .6 s of
    # where its break would fall if the sentence were spoken evenly: miss as few breaks as possible, then stay closest
    guess = [t0 + cum[k + 1] * (t1 - t0) for k in brk]
    mid = [(c0 + c1) / 2 for c0, c1 in cand]
    @functools.lru_cache(None)
    def match(i, j):                             # (breaks missed, distance, (break, pause) pairs) for breaks i.. and pauses j..
        if i == len(brk): return (0, 0.0, ())
        m, d, p = match(i + 1, j); opts = [(m + 1, d, p)]
        for c in range(j, len(cand)):
            if abs(mid[c] - guess[i]) < .6:
                m, d, p = match(i + 1, c + 1); opts.append((m, d + abs(mid[c] - guess[i]), ((i, c),) + p))
        return min(opts)
    cuts = [(brk[i] + 1, cand[c][0], cand[c][1]) for i, c in match(0, 0)[2]]   # (word index the next piece starts at, pause start, pause end)
    # pieces: [first word, last word + 1, start time, end time]
    pieces, s_i, s_t = [], 0, t0
    for k, ps, pe in cuts:
        pieces.append((s_i, k, s_t, ps)); s_i, s_t = k, pe
    pieces.append((s_i, len(ws), s_t, t1))
    for i0, i1, p0, p1 in pieces:
        c = np.cumsum([0] + wt[i0:i1]) / sum(wt[i0:i1])
        for j in range(i0, i1):
            words.append({'w': ws[j], 's': round(p0 + c[j - i0] * (p1 - p0), 3), 'line': li, '_end': p0 + c[j - i0 + 1] * (p1 - p0)})
    print(f"{li:2d} {t0:6.2f}-{t1:6.2f}  {len(cuts)}/{len(brk)} pauses  {L['text']}")

for i, w in enumerate(words):
    e = words[i + 1]['s'] if i + 1 < len(words) else dur
    w['e'] = round(min(e, w['s'] + 1.2, max(w['_end'] + .15, w['s'] + .1)), 3) if i + 1 < len(words) and words[i + 1]['line'] != w['line'] else round(min(e, w['s'] + 1.2), 3)
    del w['_end']
words = [{'w': w['w'], 's': w['s'], 'e': w['e'], 'line': w['line']} for w in words]

# the voice's loudness every 10 ms as a digit, 9 the take's loud part and 0 at 30 dB under it or quieter (bibig.js HOP)
top = np.percentile(db, 98)
lakas = ''.join(str(int(v)) for v in np.clip(np.round((db - (top - 30)) / 30 * 9), 0, 9))

# audio/vo.words.json for captions.py, and src/words.js so shots can be timed from the words (shots.js: LS, WS) and
# mouths can follow the voice (bibig.js)
json.dump([{'w': w['w'], 's': w['s'], 'e': w['e']} for w in words], open('audio/vo.words.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
open('src/words.js', 'w', encoding='utf-8').write('export const WORDS = ' + json.dumps(words, ensure_ascii=False) + ';\nexport const VO_END = ' + f'{dur:.3f}' + ";\nexport const LAKAS = '" + lakas + "';\n")
print(f'{len(words)} words, voice ends at {dur:.2f} s: wrote audio/vo.words.json and src/words.js')
