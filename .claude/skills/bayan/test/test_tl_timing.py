"""tl_timing.py on a made-up reel folder: run with the kit's Python,
    claude-animation-skills/kit/.venv/Scripts/python.exe -m unittest discover -s .claude/skills/bayan/test
"""
import json, os, re, subprocess, sys, tempfile, unittest
import numpy as np, soundfile as sf

ENGINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'engine')
SR = 16000


def voice(*parts):
    """parts: (seconds, loud?) -> a take of noise bursts (a voice) and silence"""
    rng = np.random.default_rng(1)
    return np.concatenate([(rng.uniform(-.3, .3, int(s * SR)) if loud else np.zeros(int(s * SR))) for s, loud in parts]).astype('float32')


class TlTiming(unittest.TestCase):
    def run_on(self, take, lines, script):
        d = tempfile.mkdtemp(prefix='kb-tl-')
        os.makedirs(os.path.join(d, 'audio')); os.makedirs(os.path.join(d, 'src'))
        sf.write(os.path.join(d, 'audio', 'vo.wav'), take, SR)
        sf.write(os.path.join(d, 'audio', 'vo_voicebox.wav'), take, SR)
        json.dump(lines, open(os.path.join(d, 'audio', 'lines.json'), 'w', encoding='utf-8'))
        json.dump(script, open(os.path.join(d, 'script.json'), 'w', encoding='utf-8'))
        subprocess.run([sys.executable, os.path.join(ENGINE, 'tl_timing.py')], cwd=d, check=True, capture_output=True)
        return open(os.path.join(d, 'src', 'words.js'), encoding='utf-8').read()

    def test_words_js_holds_the_voice_loudness_every_10_ms(self):
        take = voice((.5, False), (1, True), (.5, False), (1, True))
        js = self.run_on(take, [{'text': 'Bata ito.', 'start': .5, 'dur': 1}, {'text': 'Mama ko.', 'start': 2, 'dur': 1}],
                         ['Bata ito.', '[lola] Mama ko.'])
        lakas = re.search(r"export const LAKAS = '([0-9]*)';", js).group(1)
        self.assertEqual(len(lakas), 300, 'one digit per 10 ms of the 3 s take')
        self.assertEqual(set(lakas[5:45]), {'0'}, 'the silence before the first line')
        self.assertTrue(all(d >= '7' for d in lakas[55:145]), 'the voice is loud')
        self.assertEqual(set(lakas[155:195]), {'0'}, 'the pause between the lines')
        words = json.loads(re.search(r'export const WORDS = (\[.*?\]);', js).group(1))
        self.assertEqual([w['line'] for w in words], [0, 0, 1, 1])
        self.assertIn('export const VO_END = 3.000;', js)


    def test_an_acting_note_in_a_tag_is_never_a_caption_word(self):
        take = voice((.5, False), (1, True), (.5, False), (1, True))
        js = self.run_on(take, [{'text': 'Bata ito.', 'start': .5, 'dur': 1}, {'text': 'Mama ko.', 'start': 2, 'dur': 1}],
                         ['Bata ito.', '[lola|scared, trembling] Mama ko.'])
        words = json.loads(re.search(r'export const WORDS = (\[.*?\]);', js).group(1))
        self.assertEqual([w['line'] for w in words], [0, 0, 1, 1])
        self.assertNotIn('scared', js)
        self.assertNotIn('lola', js)


if __name__ == '__main__':
    unittest.main()
