"""Tests music.py: every mood, its length, its level under the voice, that it ducks while someone speaks, a Drama's
level, and a track made by musika.py laid under the voice.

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

    def drama_and_plain(self):
        # a steady tone for the music, so its level can be read exactly; 20 s: 3 s of speech, then quiet
        real = music.score
        music.score = lambda mood, seconds, seed: np.sin(2 * np.pi * 220 * np.arange(int(seconds * music.SR)) / music.SR)
        try:
            vo = self.voice20()
            plain = music.mix('pag-ibig', vo, os.path.join(self.dir, 'p.wav'), vo)
            drama = music.mix('pag-ibig', vo, os.path.join(self.dir, 'd.wav'), vo, drama=True)
        finally:
            music.score = real
        return drama, plain

    def voice20(self):
        t = np.arange(20 * SR) / SR
        vo = os.path.join(self.dir, 'vo20.wav')
        sf.write(vo, np.where(t < 3, np.sin(2 * np.pi * 180 * t) * .3, 0) + 1e-4, SR, subtype='PCM_16')
        return vo

    def test_a_drama_has_its_music_up_front_and_hardly_dipped(self):
        drama, plain = self.drama_and_plain()
        part = lambda m, a, b: db(m[int(a * SR):int(b * SR)])
        self.assertAlmostEqual(part(drama, 6, 14) - part(plain, 6, 14), 8, delta=.3, msg='6 dB under the voice, not 14')
        self.assertAlmostEqual(part(drama, .5, 2.5) - part(plain, .5, 2.5), 13, delta=.5, msg='13 dB louder under the words')
        self.assertAlmostEqual(part(drama, 6, 14) - part(drama, .5, 2.5), 1, delta=.3, msg='dips only 1 dB for speech')
        self.assertAlmostEqual(part(drama, 17.2, 19.1), part(drama, 6, 14), delta=.1, msg='steady into the ending')

    def test_a_track_is_resampled_looped_and_evened_out(self):
        # 12 s of 48 kHz stereo: a quiet 4 s intro, then 8 s 12 dB louder; the reel runs 20 s
        t = np.arange(12 * 48000) / 48000
        tone = np.sin(2 * np.pi * 330 * t) * np.where(t < 4, .05, .2)
        track = os.path.join(self.dir, 'musika.wav')
        sf.write(track, np.stack([tone, tone], 1), 48000, subtype='PCM_16')
        vo = self.voice20()
        m = music.mix('pag-ibig', vo, os.path.join(self.dir, 't.wav'), vo, drama=True, track=track)
        part = lambda a, b: db(m[int(a * SR):int(b * SR)])
        self.assertEqual(len(m), 20 * SR)
        self.assertGreater(min(part(a, a + .5) for a in np.arange(1, 19, .5)), part(6, 9) - 15, 'looped, never a gap')
        self.assertAlmostEqual(part(.5, 2.5) - part(6, 9), -4, delta=.5, msg='the intro 3 dB down, not 12 (and 1 for speech)')
        r = subprocess.run([sys.executable, os.path.join(HERE, 'music.py'), 'pag-ibig', vo, os.path.join(self.dir, 'c.wav'),
                            '--voice', vo, '--drama', '--track', track], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn('musika.wav under', r.stdout)
        self.assertEqual(sf.info(os.path.join(self.dir, 'c.wav')).frames, 20 * SR)

    def test_an_unknown_mood_names_the_moods(self):
        r = subprocess.run([sys.executable, os.path.join(HERE, 'music.py'), 'masaya', self.vo, os.path.join(self.dir, 'x.wav')],
                           capture_output=True, text=True)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('pamilya, pag-ibig, kaba, pag-asa', r.stderr)


if __name__ == '__main__':
    unittest.main()
