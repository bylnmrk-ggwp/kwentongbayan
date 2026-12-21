"""How design_voice.py hears a design: which words count as heard, and how a voice's speed is counted.

    .venv\\Scripts\\python.exe test_design_voice.py
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import design_voice as dv  # noqa: E402


class Hearing(unittest.TestCase):
    def test_marks_case_and_the_ways_whisper_writes_a_word_do_not_count_as_missed(self):
        self.assertEqual(dv.missed('alam mo ba kung ano ang nangyari', 'Alam mo ba, kung ano ang nangyari?'), 0)
        self.assertEqual(dv.missed("Sino 'yan? Unti-unti!", 'Sino ’yan? Untiunti!'), 0)

    def test_a_dropped_or_changed_word_is_missed(self):
        self.assertAlmostEqual(dv.missed('anak ka bina', 'Anak, gabi na.'), 2 / 3)
        self.assertEqual(dv.missed('', 'Grabe talaga'), 1)
        self.assertAlmostEqual(dv.missed('grabe hindi talaga', 'Grabe, hindi ko talaga inasahan!'), 2 / 5)

    def test_a_tagalog_syllable_is_a_vowel(self):
        self.assertEqual(dv.syllables('Naranasan mo na bang mapagod?'), 10)


class Pitch(unittest.TestCase):
    def test_a_design_near_the_asked_pitch_is_kept_and_one_far_from_it_is_not(self):
        self.assertTrue(dv.near(159, 140))         # 14% over
        self.assertTrue(dv.near(121, 140))         # 14% under
        self.assertFalse(dv.near(211, 140))        # a man's voice asked for, a high one designed
        self.assertFalse(dv.near(0, 140))          # no pitch heard at all

    def test_with_no_pitch_asked_any_design_is_kept(self):
        self.assertTrue(dv.near(241, None))
        self.assertTrue(dv.near(0, None))


if __name__ == '__main__':
    unittest.main()
