"""Which painted pictures buhay.py brings to life: run with  python .claude/skills/pinta/test/test_buhay.py  (no graphics
card needed)."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from buhay import TEXT_LEN, apart, embed, frames_for, todo  # noqa: E402

PLAN = {'larawan': [
    {'name': 'kamay', 'prompt': 'hands on an altar', 'seed': 3},
    {'name': 'diyos', 'prompt': 'a god on a mountain', 'seed': 5, 'kilos': 'he raises both arms, his hair blowing'},
    {'name': 'bulkan', 'prompt': 'a volcano', 'kilos': 'smoke rising from the crater', 'segundo': 5},
]}


class Todo(unittest.TestCase):
    def setUp(self):
        self.pics = Path(tempfile.mkdtemp())
        for p in PLAN['larawan']:
            (self.pics / f"{p['name']}.json").write_text(json.dumps({'prompt': p['prompt'], 'seed': p.get('seed', 1)}), encoding='utf-8')

    def names(self, plan=PLAN, only=None):
        return [p['name'] for p, _ in todo(plan, self.pics, only)]

    def made(self, plan=PLAN):
        for p, key in todo(plan, self.pics, None):
            d = self.pics / p['name']
            d.mkdir(exist_ok=True)
            (d / '0000.jpg').write_bytes(b'x')
            (self.pics / f"{p['name']}.kilos.json").write_text(json.dumps({**key, 'count': key['frames']}), encoding='utf-8')

    def test_only_pictures_with_a_movement_come_to_life_each_from_its_painting_and_its_seed(self):
        jobs = todo(PLAN, self.pics, None)
        self.assertEqual([p['name'] for p, _ in jobs], ['diyos', 'bulkan'])
        key = jobs[0][1]
        self.assertEqual(key['kilos'], 'he raises both arms, his hair blowing')
        self.assertEqual(key['seed'], 5)
        self.assertEqual(key['picture'], {'prompt': 'a god on a mountain', 'seed': 5})
        self.assertEqual(key['frames'], 81, '3.4 s at 24 frames a second by default')
        self.assertEqual(jobs[1][1]['frames'], 121)

    def test_a_clip_is_kept_until_its_movement_seed_length_or_painting_changes(self):
        self.made()
        self.assertEqual(self.names(), [])
        moved = {'larawan': [PLAN['larawan'][0], {**PLAN['larawan'][1], 'kilos': 'he bows his head'}, PLAN['larawan'][2]]}
        self.assertEqual(self.names(moved), ['diyos'])
        longer = {'larawan': [PLAN['larawan'][0], PLAN['larawan'][1], {**PLAN['larawan'][2], 'segundo': 3}]}
        self.assertEqual(self.names(longer), ['bulkan'])
        (self.pics / 'diyos.json').write_text(json.dumps({'prompt': 'a god on a mountain', 'seed': 6}), encoding='utf-8')
        self.assertEqual(self.names(), ['diyos'], 'a picture painted again moves again')
        (self.pics / 'bulkan' / '0000.jpg').unlink()
        self.assertEqual(self.names(), ['diyos', 'bulkan'], 'a clip with its frames missing is made again')

    def test_named_clips_are_made_again(self):
        self.made()
        self.assertEqual(self.names(only={'bulkan'}), ['bulkan'])
        with self.assertRaisesRegex(SystemExit, 'no movement'):
            todo(PLAN, self.pics, {'kamay'})

    def test_a_picture_must_be_painted_before_it_moves(self):
        (self.pics / 'bulkan.json').unlink()
        with self.assertRaisesRegex(SystemExit, 'paint.py first: bulkan'):
            todo(PLAN, self.pics, None)

    def test_a_clip_runs_1_to_5_seconds_in_whole_steps_of_4_frames_and_1(self):
        self.assertEqual(frames_for(3.4), 81)
        self.assertEqual(frames_for(5), 121)
        self.assertEqual(frames_for(9), 121)
        self.assertEqual(frames_for(0.2), 25)
        self.assertEqual(frames_for(2), 49)


class Tok:
    """A stand-in for the model's tokenizer: a number per word, then the end mark (1); padded with 0 when asked."""
    def __call__(self, text, padding=None, max_length=None, truncation=True, add_special_tokens=True,
                 return_attention_mask=False, return_tensors='pt'):
        import torch
        texts = [text] if isinstance(text, str) else text
        ids = [[3 + sum(map(ord, w)) % 90 for w in t.split()][:max_length - 1] + [1] for t in texts]
        mask = [[1] * len(i) + [0] * (max_length - len(i) if padding == 'max_length' else 0) for i in ids]
        ids = [i + [0] * (len(m) - len(i)) for i, m in zip(ids, mask)]
        return type('Tokens', (), {'input_ids': torch.tensor(ids), 'attention_mask': torch.tensor(mask)})


class Reading(unittest.TestCase):
    def test_reading_only_the_words_gives_what_the_model_reads_padded_to_512(self):
        import torch
        from diffusers import WanImageToVideoPipeline
        from transformers import UMT5Config, UMT5EncoderModel
        torch.manual_seed(0)
        te = UMT5EncoderModel(UMT5Config(vocab_size=100, d_model=32, d_kv=8, d_ff=64, num_layers=2, num_heads=4)).eval()
        seen = []
        te.register_forward_pre_hook(lambda m, args: seen.append(args[0].shape[1]))
        text = 'the god slowly raises both arms to the sky, static camera'
        ours = embed(Tok(), te, text)
        pipe = WanImageToVideoPipeline(tokenizer=Tok(), text_encoder=te, vae=None, scheduler=None, expand_timesteps=True)
        with torch.no_grad():
            theirs = pipe._get_t5_prompt_embeds(text, max_sequence_length=TEXT_LEN, device=torch.device('cpu'))
        self.assertEqual(tuple(ours.shape), (1, TEXT_LEN, 32))
        self.assertEqual(seen[0], len(text.split()) + 1)          # the encoder read the words, not 512 places
        torch.testing.assert_close(ours, theirs)


class Apart(unittest.TestCase):
    def test_the_big_models_load_in_a_process_of_their_own_and_hand_back_what_they_made(self):
        import os
        self.assertNotEqual(apart(os.getpid), os.getpid())
        self.assertEqual(apart(sorted, [3, 1, 2]), [1, 2, 3])


if __name__ == '__main__':
    unittest.main()
