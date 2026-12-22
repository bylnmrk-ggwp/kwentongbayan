"""Whisper hears a reel's voiceover and lists the lines to read again. Acting, crying and whispering most of all, now and
then blurs a word ("anak ko" heard as "ako", 2026-12-21), and a voice can skip words or add some of its own. Run it in the
reel folder after voicebox_tts.py:

    <TEST>\\voice\\.venv\\Scripts\\python.exe <TEST>\\voice\\check_acted.py

With a Groq key (groq_listen.py) every line is checked, whoever read it: Groq hears the whole take once, then a second,
better model hears each doubtful line by itself, and only a line both found wrong is listed. Without one, or when Groq
can't be reached, this PC hears only the acted lines it read: a character line with an acting note ("[lola|scared] …").

It prints each line that missed more than a quarter of its words and letters, or has 3 or more words added, with what was
heard, and exits 1 if there is any; 0 when every line checked is clear.
"""
import json, os, re, sys, tempfile
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import design_voice as dv
import groq_listen

TAG = re.compile(r'^\s*\[([A-Za-z0-9-]+)(?:\s*\|([^\[\]]*))?\]\s*')     # as voicebox_tts.py reads a tag
LIMIT = 0.25
ADDED = 3


def acted(script):
    """The numbers of the lines that carry an acting note, counted as voicebox_tts.py counts them (empty lines left out)."""
    lines = [l.strip() for l in script if l.strip()]
    return {i for i, l in enumerate(lines) if (m := TAG.match(l)) and (m.group(2) or '').strip()}


def letters(text):
    """A line's letters, each as a word of its own for dv.missed, so "mind blown" is "mind-blown"."""
    return ' '.join(''.join(dv.words(text)))


def wrong(said, meant):
    """Whether what was heard misses too much of the line, or has words the line doesn't. A line that differs in its
    spelling alone (a name, "comics" for "komiks") is not wrong: most of its letters are there."""
    return (dv.missed(said, meant) > LIMIT and dv.missed(letters(said), letters(meant)) > LIMIT
            or len(dv.words(said)) - len(dv.words(meant)) >= ADDED)


def by_line(words, lines):
    """What was heard in each line: every word goes to the line whose time is nearest the word's middle."""
    said = [[] for _ in lines]
    for w in words:
        t = (w['start'] + w['end']) / 2
        n = min(range(len(lines)), key=lambda n: max(lines[n]['start'] - t, t - lines[n]['start'] - lines[n]['dur'], 0))
        said[n].append(w['word'].strip())
    return [' '.join(s) for s in said]


def report(m, said):
    print(f"line {m['i']} ({m['voice']}): missed {dv.missed(said, m['text']):.0%}, heard \"{said}\" for \"{m['text']}\"")


def main():
    notes = acted(json.load(open('script.json', encoding='utf-8')))
    every = json.load(open('audio/lines.json', encoding='utf-8'))
    path = 'audio/vo_voicebox.wav'
    take, rate = sf.read(path, dtype='float32')
    with tempfile.TemporaryDirectory() as d:
        def clip(m):
            a, b = int(max(0, m['start'] - 0.1) * rate), int((m['start'] + m['dur'] + 0.15) * rate)
            f = os.path.join(d, f"line{m['i']}.wav")
            sf.write(f, take[a:b], rate)
            return f

        whole = groq_listen.hear(path, language='tl') if every else None
        if whole and whole['words']:
            lines, blurred = every, 0
            for m, said in zip(every, by_line(whole['words'], every)):
                if not wrong(said, m['text']):
                    continue
                again = groq_listen.hear(clip(m), language='tl', model=groq_listen.BEST)
                said = again['text'] if again else dv.heard(clip(m))
                if wrong(said, m['text']):
                    blurred += 1
                    report(m, said)
            print(f'{len(lines) - blurred} of {len(lines)} lines clear')
            return 1 if blurred else 0

        lines = [m for m in every if m['i'] in notes and not m['voice'].startswith('elevenlabs:')]
        if not lines:
            print('no acted lines read by the PC')
            return 0
        blurred = 0
        for m in lines:
            said = dv.heard(clip(m))
            if wrong(said, m['text']):
                blurred += 1
                report(m, said)
        print(f'{len(lines) - blurred} of {len(lines)} acted lines clear')
        return 1 if blurred else 0


if __name__ == '__main__':
    sys.exit(main())
