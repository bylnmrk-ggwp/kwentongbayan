"""check_acted.py finds the acted lines as voicebox_tts.py numbers them:  .venv\\Scripts\\python.exe -m unittest test_check_acted"""
import unittest
import check_acted as ca


class Acted(unittest.TestCase):
    def test_only_lines_with_a_note_and_counted_without_empty_lines(self):
        script = ['Hatinggabi na.', '', '[lola|scared, whispering] Sino?', '[lolo] Ako.', '  [babae | crying ] Anak!',
                  '[ginoo|] Wala.', 'Sabi niya [lola|x] raw.']
        self.assertEqual(ca.acted(script), {1, 3})


if __name__ == '__main__':
    unittest.main()
