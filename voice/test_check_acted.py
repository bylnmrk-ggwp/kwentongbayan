"""check_acted.py finds the acted lines as voicebox_tts.py numbers them:  .venv\\Scripts\\python.exe -m unittest test_check_acted"""
import unittest
import check_acted as ca


class Acted(unittest.TestCase):
    def test_only_lines_with_a_note_and_counted_without_empty_lines(self):
        script = ['Hatinggabi na.', '', '[lola|scared, whispering] Sino?', '[lolo] Ako.', '  [babae | crying ] Anak!',
                  '[ginoo|] Wala.', 'Sabi niya [lola|x] raw.']
        self.assertEqual(ca.acted(script), {1, 3})

    def test_a_blurred_or_padded_line_is_wrong_but_another_spelling_is_not(self):
        self.assertTrue(ca.wrong('Mahal ako', 'Mahal kita, anak ko'))
        self.assertTrue(ca.wrong('Una na sir. Wala akong kasalanan', 'Wala akong kasalanan.'))
        self.assertTrue(ca.wrong('', 'Tatay!'))
        self.assertFalse(ca.wrong('Mind blown ka ba?', 'Mind-blown ka ba?'))
        self.assertFalse(ca.wrong('Ito si Jong Won Seop', 'Ito si Jeong Won-seop.'))

    def test_each_word_heard_goes_to_the_line_it_was_said_in(self):
        lines = [{'start': 0, 'dur': 1}, {'start': 1.4, 'dur': 1}, {'start': 3, 'dur': 1}]
        words = [{'word': 'Sino', 'start': 0, 'end': .5}, {'word': 'ba', 'start': .9, 'end': 1.3},
                 {'word': 'Ako', 'start': 1.4, 'end': 1.8}]
        self.assertEqual(ca.by_line(words, lines), ['Sino ba', 'Ako', ''])


if __name__ == '__main__':
    unittest.main()
