"""Sets each voice's pace (voices/<name>.json) so it talks at design_voice.RATE syllables a second at speed 1, as
every voice of the channel does: a reel's narrator and characters then speak at one natural speed, none rushed and
none dragging. The voice server must be running; it reads a voice's .json for every line, so it needs no restart.

    .venv\\Scripts\\python.exe set_pace.py [name ...] [--check]

With no names, every voice a reel can ask for (not the -dati ones kept from before). Each reads design_voice.PACE_LINES
(real lines from the channel's reels) at speed 1 with its pace as it is; its new pace is that pace times RATE over the
syllables a second it talked. --check only says how fast each one talks now. The readings are kept in
designs/_pace/<name>/.
"""
import argparse
import os
import sys

import design_voice as dv


def voices():
    return sorted(f[:-4] for f in os.listdir(dv.VOICES)
                  if f.endswith('.wav') and not f.startswith('_') and not f[:-4].endswith('-dati')
                  and os.path.exists(os.path.join(dv.VOICES, f[:-4] + '.txt')))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('names', nargs='*', help='voices to set (default: every voice a reel can ask for)')
    ap.add_argument('--check', action='store_true', help='only say how fast each voice talks now')
    a = ap.parse_args()
    names = a.names or voices()
    missing = [n for n in names if not os.path.exists(os.path.join(dv.VOICES, n + '.wav'))]
    if missing:
        sys.exit(f'no such voice: {", ".join(missing)}')
    for name in names:
        folder = os.path.join(dv.DESIGNS, '_pace', name)
        if a.check:
            print(f'{name:<20} talks at {dv.talks_at(name, folder):.2f} syllables a second', flush=True)
            continue
        rate, old, new = dv.set_pace(name, folder)
        print(f'{name:<20} talked at {rate:.2f} syllables a second: pace {old} -> {new}', flush=True)


if __name__ == '__main__':
    main()
