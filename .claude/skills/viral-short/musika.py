"""Real-sounding background music for a Drama reel, made on this PC by ACE-Step 1.5 (a free local music model, MIT
licensed: what it makes is the channel's own). Install it once with install-musika.ps1, then run it with its own
Python ("$MPY", see SKILL.md):

    "$MPY" musika.py <mood> <seconds> <out.wav> [--seed 1] [--style "..." --bpm N --key "A minor"]

It writes an instrumental piece <seconds> long (10 to 600), with no singing, for music.py to lay under the voice:

    "$PY" music.py <mood> audio/mix.wav audio/mix.wav --drama --track audio/musika.wav

It needs about 5 GB of the graphics card, and the voice server holds most of it while it voices (it lets go 10 minutes
after its last line), so make the music BEFORE the voice, as long as the longest the reel can run plus 15 s.
A minute of music takes well under a minute here once the model is loaded (loading takes about a minute).

Moods (the same names as music.py):
  pag-ibig   a couple's sad story: a slow piano and guitar pop ballad with strings, soft drums and bass
  pamilya    a family's sad story: piano and strings, warm and aching, a soft cello, light drums
  pag-asa    a story that ends in hope: piano, guitar and strings building warm and bright
  kaba       fear or suspense: dark low strings, a slow pulse, sparse piano

With a song the owner picked on the website, --style (its genre, instruments and mood, in English), --bpm (its tempo)
and --key (its key) make the channel's own music in that song's feel instead of the mood's: never the song itself,
its title, singer, lyrics or melody. It always stays instrumental.
"""
import argparse, os, re, shutil, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.path.join(os.environ.get('LOCALAPPDATA', ''), 'KwentongBayan', 'musika', 'ACE-Step-1.5')
MOODS = {
    'pag-ibig': ('sad emotional pop piano ballad, soft acoustic guitar, warm strings, gentle drums and bass, '
                 'heartfelt, melancholic, bittersweet, cinematic, no vocals', 72, 'F# minor'),
    'pamilya': ('sad emotional piano and strings, soft cello, light drums, warm and aching, nostalgic, '
                'heartfelt, cinematic, no vocals', 68, 'A minor'),
    'pag-asa': ('hopeful emotional piano, acoustic guitar and strings, soft drums and bass, warm, uplifting, '
                'building, cinematic, no vocals', 84, 'C major'),
    'kaba': ('dark suspenseful cinematic underscore, low strings, slow pulse, sparse piano, tense, eerie, '
             'no vocals', 60, 'D minor'),
}


STYLE_MAX = 200
KEY = re.compile(r'^[A-G](#|b)? (major|minor)$')


def settings(mood, style=None, bpm=None, key=None):
    """The caption, tempo and key to make: the mood's own, or a picked song's feel (--style, --bpm, --key), instrumental."""
    caption, own_bpm, own_key = MOODS[mood]
    style = ' '.join((style or '').split())
    if len(style) > STYLE_MAX:
        raise ValueError(f'style is longer than {STYLE_MAX} letters')
    if bpm is not None and not 50 <= bpm <= 160:
        raise ValueError('bpm must be 50 to 160')
    if key is not None and not KEY.match(key):
        raise ValueError('key must be like "A minor", "F# major" or "Bb minor"')
    if style:
        caption = f'{style}, instrumental, no vocals'
    return caption, own_bpm if bpm is None else bpm, own_key if key is None else key


def make(seconds, out, caption, bpm, key, seed=1):
    sys.path.insert(0, HOME)
    from acestep.handler import AceStepHandler
    from acestep.inference import GenerationParams, GenerationConfig, generate_music

    dit = AceStepHandler()
    # offload: its three models take turns on the graphics card, so a long piece fits in 8 GB next to the desktop
    status, ok = dit.initialize_service(project_root=HOME, config_path='acestep-v15-turbo', device='cuda',
                                        offload_to_cpu=True)
    if not ok:
        sys.exit(f'the music model did not load: {status}')
    params = GenerationParams(
        caption=caption, lyrics='[Instrumental]', instrumental=True, bpm=bpm, keyscale=key, timesignature='4',
        duration=float(seconds), inference_steps=8, shift=3.0, seed=seed, thinking=False,
        use_cot_caption=False, use_cot_language=False, use_cot_metas=False,
    )
    config = GenerationConfig(batch_size=1, use_random_seed=False, seeds=[seed], audio_format='wav')
    with tempfile.TemporaryDirectory() as tmp:
        result = generate_music(dit, None, params, config, save_dir=tmp)       # no planner model: the DiT alone
        path = result.success and result.audios and result.audios[0].get('path')
        if not path or not os.path.exists(path):
            sys.exit(f'no music came out: {result.error or result.status_message}')
        os.makedirs(os.path.dirname(os.path.abspath(out)) or '.', exist_ok=True)
        shutil.copyfile(path, out)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('mood', choices=sorted(MOODS))
    ap.add_argument('seconds', type=float, help='how long, 10 to 600')
    ap.add_argument('out', help='the .wav to write')
    ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--style', help="a picked song's genre, instruments and mood, in English (never its title or singer)")
    ap.add_argument('--bpm', type=int, help="that song's tempo, 50 to 160")
    ap.add_argument('--key', help='that song\'s key, like "A minor"')
    a = ap.parse_args()
    if not 10 <= a.seconds <= 600:
        sys.exit('seconds must be 10 to 600')
    try:
        caption, bpm, key = settings(a.mood, a.style, a.bpm, a.key)
    except ValueError as e:
        sys.exit(str(e))
    if not os.path.isdir(os.path.join(HOME, 'checkpoints', 'acestep-v15-turbo')):
        sys.exit(f'the music maker is not installed: run {os.path.join(HERE, "install-musika.ps1")}')
    out = os.path.abspath(a.out)
    os.chdir(HOME)       # ACE-Step looks for its models and settings from where it runs
    make(a.seconds, out, caption, bpm, key, a.seed)
    what = "music in the picked song's feel" if caption != MOODS[a.mood][0] else f'{a.mood} music'
    print(f'wrote {a.out}: {a.seconds:.0f} s of {what}')


if __name__ == '__main__':
    main()
