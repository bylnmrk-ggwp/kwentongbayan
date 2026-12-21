"""Whisper hears each acted line of a reel's voiceover: a character line with an acting note ("[lola|scared] …",
voicebox_tts.py) read by the PC. Acting, crying and whispering most of all, now and then blurs a word ("anak ko"
heard as "ako", 2026-12-21). Run it in the reel folder after voicebox_tts.py:

    <TEST>\\voice\\.venv\\Scripts\\python.exe <TEST>\\voice\\check_acted.py

It prints each acted line Whisper missed more than a quarter of, with what it heard, and exits 1 if there is any, so
that line is read again; 0 when every acted line is clear.
"""
import json, os, re, sys, tempfile
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import design_voice as dv

TAG = re.compile(r'^\s*\[([A-Za-z0-9-]+)(?:\s*\|([^\[\]]*))?\]\s*')     # as voicebox_tts.py reads a tag
LIMIT = 0.25


def acted(script):
    """The numbers of the lines that carry an acting note, counted as voicebox_tts.py counts them (empty lines left out)."""
    lines = [l.strip() for l in script if l.strip()]
    return {i for i, l in enumerate(lines) if (m := TAG.match(l)) and (m.group(2) or '').strip()}


def main():
    notes = acted(json.load(open('script.json', encoding='utf-8')))
    lines = [m for m in json.load(open('audio/lines.json', encoding='utf-8'))
             if m['i'] in notes and not m['voice'].startswith('elevenlabs:')]
    if not lines:
        print('no acted lines read by the PC')
        return 0
    take, rate = sf.read('audio/vo_voicebox.wav', dtype='float32')
    blurred = 0
    with tempfile.TemporaryDirectory() as d:
        for m in lines:
            a, b = int(max(0, m['start'] - 0.1) * rate), int((m['start'] + m['dur'] + 0.15) * rate)
            clip = os.path.join(d, f"line{m['i']}.wav")
            sf.write(clip, take[a:b], rate)
            said = dv.heard(clip)
            miss = dv.missed(said, m['text'])
            if miss > LIMIT:
                blurred += 1
                print(f"line {m['i']} ({m['voice']}): missed {miss:.0%}, heard \"{said}\" for \"{m['text']}\"")
    print(f'{len(lines) - blurred} of {len(lines)} acted lines clear')
    return 1 if blurred else 0


if __name__ == '__main__':
    sys.exit(main())
