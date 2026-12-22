"""Which pictures paint.py paints: run with  python .claude/skills/pinta/test/test_paint.py  (no graphics card needed)."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from paint import NEG, SIZES, frame_of, todo  # noqa: E402

PLAN = {'istilo': 'digital painting', 'iwas': 'modern clothes',
        'larawan': [{'name': 'kamay', 'prompt': 'hands on a stone altar', 'seed': 7},
                    {'name': 'bundok', 'prompt': 'a volcano at dusk'}]}


def painted(pics, name, key):
    for end in ('.png', '.depth.png'):
        (pics / f'{name}{end}').write_bytes(b'x')
    (pics / f'{name}.json').write_text(json.dumps(key), encoding='utf-8')


class Todo(unittest.TestCase):
    def setUp(self):
        self.pics = Path(tempfile.mkdtemp())

    def names(self, plan=PLAN, only=None):
        return [p['name'] for p, _ in todo(plan, self.pics, only)]

    def test_paints_every_new_picture_with_the_reel_look_and_the_built_in_negative(self):
        jobs = todo(PLAN, self.pics, None)
        self.assertEqual([p['name'] for p, _ in jobs], ['kamay', 'bundok'])
        key = jobs[0][1]
        self.assertEqual(key['prompt'], 'hands on a stone altar, digital painting')
        self.assertEqual(key['seed'], 7)
        self.assertEqual(jobs[1][1]['seed'], 1, 'a picture with no seed gets seed 1')
        self.assertTrue(key['negative'].startswith('modern clothes, ') and key['negative'].endswith(NEG))

    def test_a_painted_picture_is_kept_until_its_prompt_seed_or_look_changes(self):
        for p, key in todo(PLAN, self.pics, None):
            painted(self.pics, p['name'], key)
        self.assertEqual(self.names(), [])
        new_seed = {**PLAN, 'larawan': [{**PLAN['larawan'][0], 'seed': 8}, PLAN['larawan'][1]]}
        self.assertEqual(self.names(new_seed), ['kamay'])
        self.assertEqual(self.names({**PLAN, 'istilo': 'oil painting'}), ['kamay', 'bundok'])
        (self.pics / 'bundok.depth.png').unlink()
        self.assertEqual(self.names(), ['bundok'], 'a picture without its depth map is painted again')

    def test_a_reel_turned_to_16_9_is_painted_wide_and_a_9_16_one_as_before(self):
        reel = Path(tempfile.mkdtemp())
        self.assertEqual(frame_of(reel), '9:16')
        engine = Path(__file__).resolve().parent.parent / 'engine'
        self.assertEqual(frame_of(engine), '9:16')
        (reel / 'src').mkdir()
        (reel / 'src' / 'frame.js').write_text("export const RATIO = '16:9';", encoding='utf-8')
        self.assertEqual(SIZES[frame_of(reel)], (1344, 768))
        for p, key in todo(PLAN, self.pics, None):
            self.assertNotIn('size', key)
            painted(self.pics, p['name'], key)
        self.assertEqual(len(todo(PLAN, self.pics, None, SIZES['16:9'])), 2, 'turned after painting: painted again')

    def test_named_pictures_are_painted_again_even_when_unchanged(self):
        for p, key in todo(PLAN, self.pics, None):
            painted(self.pics, p['name'], key)
        self.assertEqual(self.names(only={'bundok'}), ['bundok'])

    def test_two_pictures_with_one_name_or_an_unknown_name_are_refused(self):
        twice = {'larawan': [{'name': 'a', 'prompt': 'x'}, {'name': 'a', 'prompt': 'y'}]}
        with self.assertRaisesRegex(SystemExit, 'same name'):
            todo(twice, self.pics, None)
        with self.assertRaisesRegex(SystemExit, 'not in pinta.json: wala'):
            todo(PLAN, self.pics, {'wala'})
        with self.assertRaisesRegex(SystemExit, 'name'):
            todo({'larawan': [{'name': '../x', 'prompt': 'y'}]}, self.pics, None)


if __name__ == '__main__':
    unittest.main()
