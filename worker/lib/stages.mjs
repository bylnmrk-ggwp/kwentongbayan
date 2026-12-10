// The two jobs the worker does for a reel: write the script, then (once the owner approves it) make the video.
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { slugFor, validateDraft, validatePost, scriptPrompt, renderPrompt } from './reel.mjs';

const SLUG = /^[a-z0-9][a-z0-9-]*$/;     // reels/<slug> is deleted and recreated, so it must stay inside reels/

const failure = (e, output) => (output ? `${e.message}\n\n--- last output from Claude ---\n${output.slice(-2000)}` : e.message);

function readJson(file, what) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw new Error(`${what} is missing or is not valid JSON`);
  }
}

export async function runScriptStage(reel, { store, claude, root }) {
  const slug = reel.slug || slugFor(reel.topic, reel.id);
  let output = '';
  try {
    if (!SLUG.test(slug)) throw new Error(`draft: unusable reel name "${slug}"`);
    const rel = `reels/_drafts/${slug}.json`, file = join(root, rel);
    rmSync(file, { force: true });                     // never mistake an old draft for this run's
    const res = await claude(scriptPrompt({ ...reel, slug }, rel));
    output = res.output ?? '';
    if (res.code !== 0) throw new Error(`Claude exited with code ${res.code}`);
    if (!existsSync(file)) throw new Error(`draft: Claude did not write ${rel}`);
    const { hooks, script } = validateDraft(readJson(file, `draft: ${rel}`));
    await store.update(reel.id, { status: 'script_ready', slug, hooks, script, hook_index: 0, feedback: null, error: null });
  } catch (e) {
    await store.update(reel.id, { status: 'failed', slug, error: failure(e, output) });
  }
}

export async function runRenderStage(reel, { store, claude, media, root }) {
  let output = '';
  try {
    if (!reel.slug || !SLUG.test(reel.slug) || !Array.isArray(reel.script)) throw new Error('render: this reel has no approved script');
    const rel = `reels/${reel.slug}`, dir = join(root, rel);
    rmSync(dir, { recursive: true, force: true });     // a retry starts from a clean folder
    const res = await claude(renderPrompt(reel, rel));
    output = res.output ?? '';
    const stopped = join(dir, 'FAILED.txt');
    if (existsSync(stopped)) throw new Error(`Claude stopped: ${readFileSync(stopped, 'utf8').trim()}`);
    if (res.code !== 0) throw new Error(`Claude exited with code ${res.code}`);
    const video = join(dir, `${reel.slug}.mp4`), postMd = join(dir, 'post.md');
    if (!existsSync(video)) throw new Error(`render: no video at ${rel}/${reel.slug}.mp4`);
    if (!existsSync(postMd)) throw new Error(`render: no post kit at ${rel}/post.md`);
    const { cover_time, ...post } = validatePost(readJson(join(dir, 'post.json'), `post: ${rel}/post.json`));

    const seconds = await media.duration(video);
    const upload = join(dir, 'upload.mp4'), cover = join(dir, 'cover.jpg'), thumb = join(dir, 'thumbnail.jpg');
    await media.compress(video, upload);
    await media.still(video, Math.min(cover_time, Math.max(0, seconds - 0.1)), cover);
    await media.thumbnail(cover, post.thumbnail_text, thumb);
    await store.upload(`${reel.id}/reel.mp4`, upload, 'video/mp4');
    await store.upload(`${reel.id}/thumbnail.jpg`, thumb, 'image/jpeg');
    await store.upload(`${reel.id}/post.md`, postMd, 'text/markdown; charset=utf-8');
    await store.update(reel.id, { status: 'done', duration: seconds, post, error: null });
  } catch (e) {
    await store.update(reel.id, { status: 'failed', error: failure(e, output) });
  }
}

// One pass of the worker: say the PC is on, then take a script job, else a render job.
export async function tick(deps) {
  await deps.store.heartbeat();
  let reel = await deps.store.claim(['queued', 'revise'], 'scripting');
  if (reel) {
    await runScriptStage(reel, deps);
    return 'script';
  }
  reel = await deps.store.claim(['approved'], 'rendering');
  if (reel) {
    await runRenderStage(reel, deps);
    return 'render';
  }
  return 'idle';
}
