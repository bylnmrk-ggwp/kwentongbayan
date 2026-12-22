"""Brings painted pictures to life for the "pinta" style: turns each painting that has a movement ("kilos") into a short
clip in which its people, animals, water, fire and smoke really move, on this PC, free, starting from the painting
itself, so the clip keeps its look.

    python buhay.py pinta.json                # makes every clip that is new or changed
    python buhay.py pinta.json diyos,bulkan   # makes these again (another try with the same movement needs a new seed)
    python buhay.py --download                # fetches the model only (install.ps1 runs it)

In pinta.json, a picture moves when it has "kilos": what moves and how, in English ("he slowly raises both arms to the
sky, his long hair and loincloth blowing in the wind, dust swirling at his feet, static camera"), and optionally
"segundo": how long the clip runs (1 to 5 s, 3.4 by default). Paint the pictures first (paint.py): each clip starts
from its painting and is made again when the painting is.

Writes pics/<name>/0000.jpg, 0001.jpg … (480 x 832, or 832 x 480 for a 16:9 reel, 24 a second) and pics/<name>.kilos.json (what it was made from,
and its frame count), which the engine plays in place of the still painting.

Model: Wan 2.2 TI2V 5B (Wan-AI, Apache-2.0: free, commercial use included), about 34 GB in the Hugging Face cache, and
a half-size copy of its video part (about 10 GB, next to the painter's Python), made once.
"""
import json
import os
import shutil
import sys
import time
from pathlib import Path

from paint import frame_of, wait_for_card

MODEL = 'Wan-AI/Wan2.2-TI2V-5B-Diffusers'
# The video part, saved once at the size it runs at: loaded from the download (twice the size) it took 33 GB of the
# PC's 32 and kept them; the copy loads in an instant and the PC keeps about 12 GB free while the clips are made.
HALF = Path(os.environ.get('LOCALAPPDATA', Path.home())) / 'KwentongBayan' / 'pinta' / 'wan2.2-ti2v-5b-transformer-bf16'
SIZES = {'9:16': (480, 832), '16:9': (832, 480)}   # sizes the model makes well and this card can hold
FPS = 24
STEPS, CFG = 30, 5.0
NEED_GB = 5.5                        # the model streams through the card a block at a time
TEXT_LEN = 512                       # the model reads a prompt as 512 places: its words, then zeros
NEG = ('bright tones, overexposed, static, frozen, blurred details, subtitles, text, watermark, overall gray, worst quality, '
       'low quality, JPEG compression residue, ugly, incomplete, extra fingers, poorly drawn hands, poorly drawn faces, '
       'deformed, disfigured, misshapen limbs, fused fingers, messy background, three legs, many people in the background, '
       'walking backwards, morphing, flickering')


def frames_for(seconds):
    """A clip of about `seconds` (1 to 5): the model makes 4k + 1 frames."""
    return 4 * round(min(5.0, max(1.0, float(seconds))) * FPS / 4) + 1


def todo(plan, pics, only, size=SIZES['9:16']):
    """The clips to make: [(picture, what it is made from)]. Every new or changed one, or only the names given."""
    movers = [p for p in plan['larawan'] if str(p.get('kilos', '')).strip()]
    names = {p['name'] for p in movers}
    if only and only - names:
        sys.exit(f"no movement (\"kilos\") in pinta.json for: {', '.join(sorted(only - names))}")
    jobs = []
    for p in movers:
        painted = pics / f"{p['name']}.json"
        if not painted.exists():
            sys.exit(f"run paint.py first: {p['name']} is not painted")
        key = {'kilos': p['kilos'].strip(), 'seed': int(p.get('seed', 1)), 'frames': frames_for(p.get('segundo', 3.4)),
               'picture': json.loads(painted.read_text(encoding='utf-8')), 'size': list(size), 'steps': STEPS}
        done = pics / f"{p['name']}.kilos.json"
        fresh = done.exists() and (pics / p['name'] / '0000.jpg').exists() and \
            all(json.loads(done.read_text(encoding='utf-8')).get(k) == v for k, v in key.items())
        if (p['name'] in only) if only else not fresh:
            jobs.append((p, key))
    return jobs


def first_frame(path, size):
    """The painting cut to the clip's shape from its middle and scaled to the clip's size."""
    from PIL import Image
    W, H = size
    img = Image.open(path).convert('RGB')
    w, h = img.size
    if w / h > W / H:
        cw = round(h * W / H)
        img = img.crop(((w - cw) // 2, 0, (w - cw) // 2 + cw, h))
    else:
        ch = round(w * H / W)
        img = img.crop((0, (h - ch) // 2, w, (h - ch) // 2 + ch))
    return img.resize((W, H), Image.LANCZOS)


def apart(fn, *args):
    """fn(*args) in a process of its own, which gives all its memory back when it ends (a big model let go in this one
    keeps its memory taken)."""
    import multiprocessing
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(1, mp_context=multiprocessing.get_context('spawn')) as worker:
        return worker.submit(fn, *args).result()


def embed(tok, te, text):
    """A prompt as the model reads it, the same as its pipeline makes it (words, then zeros up to TEXT_LEN), with the
    text model reading only the words: the pipeline runs it over all 512 places, which on the processor took about 40 s
    a prompt (17 movements: 13 minutes before the first clip)."""
    import torch
    from diffusers.pipelines.wan.pipeline_wan import prompt_clean
    ids = tok(prompt_clean(text), max_length=TEXT_LEN, truncation=True, add_special_tokens=True, return_tensors='pt').input_ids
    with torch.no_grad():
        e = te(ids).last_hidden_state[0]
    return torch.cat([e, e.new_zeros(TEXT_LEN - e.size(0), e.size(1))])[None]


def encode(prompts):
    """Each prompt and the negative one (read once) as the model reads them. The text model (11 GB) runs on the
    processor; run it apart(), so its memory is free again before the video model loads."""
    import torch
    from transformers import AutoTokenizer, UMT5EncoderModel
    tok = AutoTokenizer.from_pretrained(MODEL, subfolder='tokenizer')
    te = UMT5EncoderModel.from_pretrained(MODEL, subfolder='text_encoder', torch_dtype=torch.bfloat16)
    neg = embed(tok, te, NEG)
    return [(embed(tok, te, prompt), neg) for prompt in prompts]


def halve():
    """Saves the half-size copy of the video part (HALF); run it apart(). Only a finished copy gets HALF's name."""
    import torch
    from diffusers import WanTransformer3DModel
    part = HALF.with_name(HALF.name + '.part')
    shutil.rmtree(part, ignore_errors=True)
    WanTransformer3DModel.from_pretrained(MODEL, subfolder='transformer', torch_dtype=torch.bfloat16).save_pretrained(
        part, max_shard_size='5GB')
    part.rename(HALF)


def mover():
    import torch
    from diffusers import AutoencoderKLWan, UniPCMultistepScheduler, WanImageToVideoPipeline, WanTransformer3DModel
    if not (HALF / 'config.json').exists():
        print('saving a half-size copy of the video model (once, a few minutes)')
        apart(halve)
    transformer = WanTransformer3DModel.from_pretrained(HALF, torch_dtype=torch.bfloat16)
    vae = AutoencoderKLWan.from_pretrained(MODEL, subfolder='vae', torch_dtype=torch.float32)
    scheduler = UniPCMultistepScheduler.from_pretrained(MODEL, subfolder='scheduler')
    pipe = WanImageToVideoPipeline(tokenizer=None, text_encoder=None, vae=vae, scheduler=scheduler, transformer=transformer,
                                   expand_timesteps=True)
    cuda = torch.device('cuda')
    if wait_for_card(NEED_GB):
        transformer.enable_group_offload(onload_device=cuda, offload_type='block_level', num_blocks_per_group=1, use_stream=True,
                                         low_cpu_mem_usage=True)   # a block is pinned as it goes: 18% slower, 5 GB less
    else:
        transformer.enable_group_offload(onload_device=cuda, offload_type='leaf_level')
    vae.to(cuda)
    vae.enable_tiling()
    pipe.set_progress_bar_config(disable=True)
    return pipe


def main():
    if sys.argv[1:] == ['--download']:
        from huggingface_hub import snapshot_download
        snapshot_download(MODEL, allow_patterns=['model_index.json', 'scheduler/*', 'tokenizer/*', 'text_encoder/*', 'transformer/*', 'vae/*'])
        if not (HALF / 'config.json').exists():
            apart(halve)
        print('model ready')
        return
    if not sys.argv[1:]:
        sys.exit(__doc__)
    plan_path = Path(sys.argv[1])
    plan = json.loads(plan_path.read_text(encoding='utf-8'))
    pics = plan_path.parent / 'pics'
    W, H = SIZES[frame_of(plan_path.parent)]
    jobs = todo(plan, pics, set(sys.argv[2].split(',')) if len(sys.argv) > 2 else None, (W, H))
    if not jobs:
        print('every clip is already made')
        return
    import torch
    t0 = time.time()
    embeds = apart(encode, [f"{key['kilos']}. {key['picture']['prompt']}" for _, key in jobs])
    print(f'read {len(jobs)} movement(s) in {time.time() - t0:.0f} s')
    pipe = mover()
    for (p, key), (pe, ne) in zip(jobs, embeds):
        t0 = time.time()
        frames = pipe(image=first_frame(pics / f"{p['name']}.png", (W, H)), prompt_embeds=pe, negative_prompt_embeds=ne,
                      height=H, width=W, num_frames=key['frames'], num_inference_steps=STEPS, guidance_scale=CFG,
                      generator=torch.Generator('cpu').manual_seed(key['seed']), output_type='pil').frames[0]
        out = pics / p['name']
        shutil.rmtree(out, ignore_errors=True)
        out.mkdir()
        for i, f in enumerate(frames):
            f.save(out / f'{i:04d}.jpg', quality=92)
        (pics / f"{p['name']}.kilos.json").write_text(
            json.dumps({**key, 'count': len(frames), 'fps': FPS, 'width': W, 'height': H}, ensure_ascii=False), encoding='utf-8')
        print(f"{p['name']} moves: {len(frames)} frames in {time.time() - t0:.0f} s")
    print(f'{len(jobs)} clip(s) in {pics}')


if __name__ == '__main__':
    os.environ.setdefault('HF_HUB_DISABLE_TELEMETRY', '1')
    main()
