"""Tests musika.py's settings (no music model needed): a mood's own, or the feel of a song the owner picked (--style,
--bpm, --key), always instrumental, and bad settings stopped before anything loads.

    python test_musika.py
"""
import os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import musika


class Settings(unittest.TestCase):
    def test_a_mood_alone_keeps_its_own_caption_tempo_and_key(self):
        for mood, own in musika.MOODS.items():
            self.assertEqual(musika.settings(mood), own, mood)
            self.assertEqual(musika.settings(mood, style='  '), own, 'a blank style is none')

    def test_a_picked_song_s_feel_replaces_the_caption_and_stays_instrumental(self):
        caption, bpm, key = musika.settings('pag-ibig', style='slow OPM pop ballad,  piano and strings', bpm=76, key='G minor')
        self.assertEqual(caption, 'slow OPM pop ballad, piano and strings, instrumental, no vocals')
        self.assertEqual((bpm, key), (76, 'G minor'))
        caption, bpm, key = musika.settings('pamilya', style='acoustic guitar ballad')
        self.assertEqual((bpm, key), musika.MOODS['pamilya'][1:], 'without --bpm and --key, the mood\'s')
        self.assertEqual(musika.settings('pamilya', key='F# major')[2], 'F# major')
        self.assertEqual(musika.settings('pamilya', key='Bb minor')[2], 'Bb minor')

    def test_bad_settings_are_refused(self):
        for bad in [dict(bpm=40), dict(bpm=200), dict(key='H minor'), dict(key='A dorian'), dict(style='x' * 201)]:
            with self.assertRaises(ValueError, msg=str(bad)):
                musika.settings('pag-ibig', **bad)

    def test_the_command_stops_on_a_bad_setting_before_loading_anything(self):
        out = os.path.join(tempfile.mkdtemp(), 'm.wav')
        r = subprocess.run([sys.executable, os.path.join(HERE, 'musika.py'), 'pag-ibig', '30', out, '--bpm', '300'],
                           capture_output=True, text=True)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('bpm must be 50 to 160', r.stderr)
        self.assertFalse(os.path.exists(out))


if __name__ == '__main__':
    unittest.main()
