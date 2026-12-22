"""The painter of the "pinta" style: paints a reel's pictures on this PC, free, with no keys and no internet after the
first download, and a depth map for each so the engine can move the camera through it.

    python paint.py pinta.json            # paints every picture in pinta.json that is new or changed
    python paint.py pinta.json kamay,bundok   # paints these again (another try with the same prompt needs a new seed)
    python paint.py --download            # fetches the models only (install.ps1 runs it)

pinta.json, in the reel folder:
    {"istilo": "words added to every prompt (the look of the whole reel)",
     "iwas": "what no picture may have (the negative prompt), added to the built-in one",
     "larawan": [{"name": "kamay", "prompt": "what the picture shows", "seed": 7}, ...]}

Writes pics/<name>.png (768 x 1344, a little wider than 9:16 so the camera has room; 1344 x 768 when the reel's
src/frame.js says 16:9) and pics/<name>.depth.png (white
is near). pics/<name>.json remembers what it was painted from, so a picture is painted again only when its prompt, seed
or the reel's look change: to get another version of one picture, change its seed.

Models: DreamShaper XL Turbo (Lykon, openrail++: free to use, commercial use included) with the fp16-fix VAE
(madebyollin, MIT), and Depth Anything V2 Small (Apache-2.0).
"""
import json
import os
import re
import sys
import time
from pathlib import Path

MODEL = 'Lykon/dreamshaper-xl-v2-turbo'
VAE = 'madebyollin/sdxl-vae-fp16-fix'
DEPTH = 'depth-anything/Depth-Anything-V2-Small-hf'
SIZES = {'9:16': (768, 1344), '16:9': (1344, 768)}   # SDXL sizes close to the frame
STEPS, CFG = 8, 2.0                  # DreamShaper Turbo: 4 to 8 steps at CFG 2
NEG = ('text, letters, words, watermark, signature, logo, frame, border, blurry, lowres, jpeg artifacts, deformed, '
       'disfigured, extra limbs, extra fingers, bad hands, bad anatomy, duplicate, cropped head, nsfw, nude')
NEED_GB = 6.0                        # free graphics memory the painter needs with its parts moved in and out
NAME = re.compile(r'^[a-z0-9][a-z0-9-]*$')


def frame_of(reel):
    """The reel's frame, from its src/frame.js (viral-short's pahiga.mjs turns it): '9:16' or '16:9'."""
    file = Path(reel) / 'src' / 'frame.js'
    found = re.search(r"RATIO = '([^']+)'", file.read_text(encoding='utf-8')) if file.exists() else None
    return found.group(1) if found else '9:16'


def todo(plan, pics, only, size=SIZES['9:16']):
    """The pictures to paint: [(picture, what it is painted from)]. Every new or changed one, or only the names given."""
    names = [p['name'] for p in plan['larawan']]
    for n in names:
        if not NAME.match(str(n)):
            sys.exit(f'pinta.json: "{n}" is not a picture name (lowercase letters, digits and -)')
    if len(set(names)) != len(names):
        sys.exit('pinta.json: two pictures have the same name')
    if only and only - set(names):
        sys.exit(f"not in pinta.json: {', '.join(sorted(only - set(names)))}")
    style = plan.get('istilo', '').strip()
    neg = ', '.join(s for s in [plan.get('iwas', '').strip(), NEG] if s)
    jobs = []
    for p in plan['larawan']:
        key = {'prompt': ', '.join(s for s in [p['prompt'].strip(), style] if s), 'seed': int(p.get('seed', 1)), 'negative': neg}
        if size != SIZES['9:16']:
            key['size'] = list(size)         # a reel turned to 16:9 is painted again
        done = pics / f"{p['name']}.json"
        fresh = all((pics / f"{p['name']}{end}").exists() for end in ('.png', '.depth.png')) \
            and done.exists() and json.loads(done.read_text(encoding='utf-8')) == key
        if (p['name'] in only) if only else not fresh:
            jobs.append((p, key))
    return jobs


def wait_for_card(need=NEED_GB):
    """The Tagalog voice holds about 6 GB of the card for 10 minutes after its last line: wait for it to let go.
    False when it doesn't within 15 minutes: the caller then works in smaller parts."""
    import torch
    end = time.time() + 15 * 60
    while True:
        free = torch.cuda.mem_get_info()[0] / 2 ** 30
        if free >= need:
            return True
        if time.time() > end:
            print(f'only {free:.1f} GB free on the graphics card: going slowly, with the model in parts')
            return False
        print(f'waiting for the graphics card ({free:.1f} GB free, need {need}): the voice lets go after 10 quiet minutes')
        time.sleep(20)


def painter():
    import torch
    from diffusers import AutoencoderKL, DPMSolverMultistepScheduler, StableDiffusionXLPipeline
    vae = AutoencoderKL.from_pretrained(VAE, torch_dtype=torch.float16)
    pipe = StableDiffusionXLPipeline.from_pretrained(MODEL, vae=vae, torch_dtype=torch.float16, variant='fp16')
    pipe.scheduler = DPMSolverMultistepScheduler.from_config(pipe.scheduler.config, use_karras_sigmas=True)
    if wait_for_card():
        pipe.enable_model_cpu_offload()
    else:
        pipe.enable_sequential_cpu_offload()
    pipe.vae.enable_tiling()
    pipe.set_progress_bar_config(disable=True)
    return pipe


def depth_maker():
    """A picture's depth map: white is near, black is far, softened a little so the moving camera doesn't tear edges."""
    import numpy as np
    import torch
    from PIL import Image, ImageFilter
    from transformers import pipeline
    est = pipeline('depth-estimation', model=DEPTH, device=0 if torch.cuda.is_available() else -1)

    def depth_of(img):
        d = np.array(est(img)['predicted_depth'].squeeze().float().cpu())
        d = (d - d.min()) / max(1e-6, d.max() - d.min())
        out = Image.fromarray((d * 255).astype('uint8')).resize(img.size, Image.BICUBIC)
        return out.filter(ImageFilter.GaussianBlur(3))
    return depth_of


def main():
    if sys.argv[1:] == ['--download']:
        from huggingface_hub import snapshot_download
        snapshot_download(MODEL, allow_patterns=['model_index.json', '*/*.json', '*/*.txt', '*/*.fp16.safetensors'])
        snapshot_download(VAE, allow_patterns=['config.json', 'diffusion_pytorch_model.safetensors'])
        snapshot_download(DEPTH)
        print('models ready')
        return
    if not sys.argv[1:]:
        sys.exit(__doc__)
    plan_path = Path(sys.argv[1])
    plan = json.loads(plan_path.read_text(encoding='utf-8'))
    pics = plan_path.parent / 'pics'
    pics.mkdir(exist_ok=True)
    W, H = SIZES[frame_of(plan_path.parent)]
    jobs = todo(plan, pics, set(sys.argv[2].split(',')) if len(sys.argv) > 2 else None, (W, H))
    if not jobs:
        print('every picture is already painted')
        return
    import torch
    pipe = painter()
    images = []
    for p, key in jobs:
        t0 = time.time()
        img = pipe(prompt=key['prompt'], negative_prompt=key['negative'], width=W, height=H, num_inference_steps=STEPS,
                   guidance_scale=CFG, generator=torch.Generator('cpu').manual_seed(key['seed'])).images[0]
        img.save(pics / f"{p['name']}.png")
        images.append(img)
        print(f"painted {p['name']} in {time.time() - t0:.0f} s")
    del pipe
    torch.cuda.empty_cache()
    depth_of = depth_maker()
    for (p, key), img in zip(jobs, images):
        depth_of(img).save(pics / f"{p['name']}.depth.png")
        (pics / f"{p['name']}.json").write_text(json.dumps(key, ensure_ascii=False), encoding='utf-8')
    print(f'{len(jobs)} picture(s) in {pics}')


if __name__ == '__main__':
    os.environ.setdefault('HF_HUB_DISABLE_TELEMETRY', '1')
    main()
