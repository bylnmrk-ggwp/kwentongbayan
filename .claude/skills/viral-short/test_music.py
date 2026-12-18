"""Tests music.py: every mood, its length, its level under the voice, and that it ducks while someone speaks.

    "$PY" test_music.py          (the kit's Python: numpy, scipy, soundfile)
"""
import os, subprocess, sys, tempfile, unittest
import numpy as np, soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import music

SR = 44100


def db(x):
    return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)


class Music(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        rng = np.random.default_rng(0)
        t = np.arange(8 * SR) / SR
        # a "voice": 4 s of speech-like sound, then 4 s of quiet
        voice = np.where(t < 4, np.sin(2 * np.pi * 180 * t) * (.5 + .5 * np.sin(2 * np.pi * 3 * t)) * .3, 0)
        voice += rng.standard_normal(len(t)) * 1e-4
        self.vo = os.path.join(self.dir, 'vo.wav')
        sf.write(self.vo, voice, SR, subtype='PCM_16')
        self.voice = sf.read(self.vo)[0]

    def test_every_mood_makes_music_as_long_as_the_reel_and_never_clips(self):
        for mood in music.MOODS:
            out = os.path.join(self.dir, f'{mood}.wav')
            m = music.mix(mood, self.vo, out, self.vo)
            y, sr = sf.read(out)
            self.assertEqual((sr, len(y)), (SR, len(self.voice)), mood)
            self.assertLess(np.max(np.abs(y)), 1.0, mood)
            self.assertGreater(db(m[5 * SR:7 * SR]), -60, f'{mood} is audible')

    def test_music_sits_under_the_voice_and_dips_further_while_someone_speaks(self):
        m = music.mix('pamilya', self.vo, os.path.join(self.dir, 'o.wav'), self.vo)
        speech, gap = m[int(1 * SR):int(3.5 * SR)], m[int(5 * SR):int(7.5 * SR)]
        voice_db = db(self.voice[int(1 * SR):int(3.5 * SR)])
        self.assertLess(db(speech), voice_db - 16, 'well under the voice while it speaks')
        self.assertGreater(db(gap) - db(speech), 3, 'louder between lines than under them')

    def test_the_same_seed_makes_the_same_music(self):
        a = music.score('pag-ibig', 6, 3)
        self.assertTrue(np.array_equal(a, music.score('pag-ibig', 6, 3)))
        self.assertFalse(np.array_equal(a, music.score('pag-ibig', 6, 4)))

    def test_it_comes_in_on_the_hook_and_eases_out_at_the_end(self):
        m = music.mix('pag-asa', self.vo, os.path.join(self.dir, 'o.wav'), self.vo)
        self.assertGreater(np.max(np.abs(m[int(.4 * SR):int(.9 * SR)])), 0, 'there by 0.4 s')
        self.assertLess(np.max(np.abs(m[-int(.02 * SR):])), np.max(np.abs(m[-int(2 * SR):-int(1 * SR)])) * .1)

    def test_a_drama_has_its_music_up_front_hardly_dipped_and_rising_into_the_ending(self):
        # a steady tone for the music, so its level can be read exactly; 20 s: 3 s of speech, then quiet
        real = music.score
        music.score = lambda mood, seconds, seed: np.sin(2 * np.pi * 220 * np.arange(int(seconds * music.SR)) / music.SR)
        try:
            t = np.arange(20 * SR) / SR
            vo = os.path.join(self.dir, 'vo20.wav')
            sf.write(vo, np.where(t < 3, np.sin(2 * np.pi * 180 * t) * .3, 0) + 1e-4, SR, subtype='PCM_16')
            plain = music.mix('pag-ibig', vo, os.path.join(self.dir, 'p.wav'), vo)
            drama = music.mix('pag-ibig', vo, os.path.join(self.dir, 'd.wav'), vo, drama=True)
        finally:
            music.score = real
        part = lambda m, a, b: db(m[int(a * SR):int(b * SR)])
        self.assertAlmostEqual(part(drama, .5, 2.5) - part(plain, .5, 2.5), 8, delta=.5, msg='8 dB louder under the words')
        self.assertAlmostEqual(part(drama, 6, 14) - part(drama, .5, 2.5), 1, delta=.3, msg='dips only 1 dB for speech')
        # 3 dB up from 15 to 17 s (75 to 85 % of 20 s), then held until the 0.8 s ease out
        self.assertAlmostEqual(part(drama, 17.2, 19.1) - part(drama, 6, 14), 3, delta=.3, msg='up in the last quarter')
        self.assertAlmostEqual(part(drama, 15.9, 16.1) - part(drama, 6, 14), 1.5, delta=.3, msg='rising, not a jump')
        self.assertAlmostEqual(part(plain, 17.2, 19.1), part(plain, 6, 14), delta=.1, msg='no rise without --drama')

    def test_an_unknown_mood_names_the_moods(self):
        r = subprocess.run([sys.executable, os.path.join(HERE, 'music.py'), 'masaya', self.vo, os.path.join(self.dir, 'x.wav')],
                           capture_output=True, text=True)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('pamilya, pag-ibig, kaba, pag-asa', r.stderr)


if __name__ == '__main__':
    unittest.main()
