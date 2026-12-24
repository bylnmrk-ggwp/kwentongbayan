import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { runScriptStage, runRenderStage, runReportStage, tick } from '../lib/stages.mjs';
import { memoryStore, fakeClaude, fakeMedia } from './fakes.mjs';

const ID = 'abcdef12-3456-7890-abcd-ef1234567890';
const LINES = Array.from({ length: 8 }, (_, i) => `Pangungusap ${i + 1}.`);
const POST = { titles: ['Bakit may mata ang pinya?', 'Ang batang si Pinang', 'Alamat ng Pinya'], caption: 'Alam mo ba ang kwento?',
  hashtags: ['#kwentongbayan', '#alamat', '#pinoy'], cover_time: 50, thumbnail_text: 'Alamat ng Pinya' };
let root;

beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'kb-worker-')); });
const reelRow = o => ({ id: ID, created_at: '2026-12-10T00:00:00Z', topic: 'Alamat ng Pinya', engine: 'stick-figure',
  voice: 'Me', notes: '', status: 'scripting', slug: null, script: null, ...o });
const writeDraft = obj => () => {
  mkdirSync(join(root, 'reels', '_drafts'), { recursive: true });
  writeFileSync(join(root, 'reels', '_drafts', 'alamat-ng-pinya-abcdef.json'), JSON.stringify(obj));
};
const writeRender = ({ post = POST, video = true, failed } = {}) => () => {
  const dir = join(root, 'reels', 'alamat-ng-pinya-abcdef');
  mkdirSync(dir, { recursive: true });
  if (failed) return writeFileSync(join(dir, 'FAILED.txt'), failed);
  if (video) writeFileSync(join(dir, 'alamat-ng-pinya-abcdef.mp4'), 'mp4');
  writeFileSync(join(dir, 'post.md'), '# post');
  writeFileSync(join(dir, 'post.json'), JSON.stringify(post));
};

test('script stage: a valid draft makes the script ready for approval', async () => {
  const store = memoryStore([reelRow()]);
  const claude = fakeClaude(writeDraft({ hooks: ['h1', 'h2', 'h3'], script: LINES }));
  await runScriptStage(store.rows[0], { store, claude, root });
  const r = store.rows[0];
  assert.equal(r.status, 'script_ready');
  assert.deepEqual(r.hooks, ['h1', 'h2', 'h3']);
  assert.deepEqual(r.script, LINES);
  assert.equal(r.slug, 'alamat-ng-pinya-abcdef');
  assert.equal(r.error, null);
  assert.ok(claude.prompts[0].includes('reels/_drafts/alamat-ng-pinya-abcdef.json'));
});

test('script stage: no draft fails the reel with the reason and the output tail', async () => {
  const store = memoryStore([reelRow()]);
  await runScriptStage(store.rows[0], { store, claude: fakeClaude(() => {}, { output: 'x'.repeat(3000) + 'THE END' }), root });
  const r = store.rows[0];
  assert.equal(r.status, 'failed');
  assert.match(r.error, /^draft: /);
  assert.ok(r.error.endsWith('THE END'));
  assert.ok(r.error.length < 2300, 'keeps only the last 2000 characters of output');
});

test('script stage: a Claude error exit fails the reel', async () => {
  const store = memoryStore([reelRow()]);
  await runScriptStage(store.rows[0], { store, claude: fakeClaude(writeDraft({ hooks: ['a', 'b', 'c'], script: LINES }), { code: 1 }), root });
  assert.equal(store.rows[0].status, 'failed');
  assert.match(store.rows[0].error, /exited with code 1/);
});

test('script stage: a stale draft from an earlier run is not reused', async () => {
  writeDraft({ hooks: ['old1', 'old2', 'old3'], script: LINES })();
  const store = memoryStore([reelRow({ slug: 'alamat-ng-pinya-abcdef', status: 'scripting' })]);
  await runScriptStage(store.rows[0], { store, claude: fakeClaude(), root });
  assert.equal(store.rows[0].status, 'failed');
});

test('render stage: uploads the reel, thumbnail and post kit, then marks it done', async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  const media = fakeMedia({ seconds: 35.5 });
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(writeRender()), media, root });
  const r = store.rows[0];
  assert.equal(r.status, 'done', r.error);
  assert.equal(r.duration, 35.5);
  const { cover_time, ...kit } = POST;
  assert.deepEqual(r.post, kit);
  assert.deepEqual(store.uploads.map(u => u.objectPath).sort(), [`${ID}/post.md`, `${ID}/reel.mp4`, `${ID}/thumbnail.jpg`]);
  const still = media.calls.find(c => c[0] === 'still');
  assert.ok(still[2] <= 35.5 && still[2] > 35, 'cover_time past the end is clamped into the video');
  const thumb = media.calls.find(c => c[0] === 'thumbnail');
  assert.equal(thumb[1], still[3]);
  assert.equal(thumb[2], 'Alamat ng Pinya');
  assert.equal(thumb[4], null, 'no look picked: the default thumbnail');
});

test("render stage: the thumbnail takes the owner's look from the Settings page", async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  store.thumb = { thumb_logo: false, thumb_kulay: 'puti', thumb_font: null, thumb_puwesto: 'gitna' };
  const media = fakeMedia();
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(writeRender()), media, root });
  assert.equal(store.rows[0].status, 'done', store.rows[0].error);
  assert.deepEqual(media.calls.find(c => c[0] === 'thumbnail')[4], store.thumb);
});

test("render stage: a look that can't be read gives the default thumbnail, never a failed reel", async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  store.thumbnailLook = async () => { throw new Error('thumbnailLook: column studio_settings.thumb_logo does not exist'); };
  const media = fakeMedia(), lines = [];
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(writeRender()), media, root, log: l => lines.push(l) });
  assert.equal(store.rows[0].status, 'done', store.rows[0].error);
  assert.equal(media.calls.find(c => c[0] === 'thumbnail')[4], null);
  assert.match(lines.join('\n'), /thumbnail look: .*does not exist; the default look is used/);
});

test('render stage: a 9:16 reel, or one from before the choice, is uploaded as made, never reframed', async () => {
  for (const ratio of [undefined, '9:16', 'odd']) {
    root = mkdtempSync(join(tmpdir(), 'kb-worker-'));
    const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES, ratio })]);
    const media = fakeMedia();
    await runRenderStage(store.rows[0], { store, claude: fakeClaude(writeRender()), media, root });
    assert.equal(store.rows[0].status, 'done', store.rows[0].error);
    assert.equal(media.calls.filter(c => c[0] === 'reframe').length, 0, String(ratio));
  }
});

test('render stage: a 4:5 reel is made 9:16, then the video and the thumbnail are cut to it', async () => {
  for (const ratio of ['4:5']) {
    root = mkdtempSync(join(tmpdir(), 'kb-worker-'));
    const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES, ratio })]);
    const media = fakeMedia();
    await runRenderStage(store.rows[0], { store, claude: fakeClaude(writeRender()), media, root });
    assert.equal(store.rows[0].status, 'done', store.rows[0].error);
    const dir = join(root, 'reels', 'alamat-ng-pinya-abcdef');
    const video = join(dir, 'alamat-ng-pinya-abcdef.mp4'), tall = join(dir, 'alamat-ng-pinya-abcdef-9x16.mp4');
    assert.equal(readFileSync(tall, 'utf8'), 'mp4', 'the 9:16 video Claude made is kept beside it');
    assert.equal(readFileSync(video, 'utf8'), `mp4 ${ratio}`, `${ratio}: the finished video is in the picked frame`);
    const [, from, to, r] = media.calls.find(c => c[0] === 'reframe' && c[1] === video);
    assert.equal(r, ratio);
    assert.ok(to !== video && to.startsWith(dir), 'reframed beside it first, so a half-made file never has the finished name');
    assert.equal(existsSync(to), false, 'and renamed onto it once made');
    assert.equal(media.calls.find(c => c[0] === 'compress')[1], video, 'the upload is made from the reframed video');
    assert.equal(media.calls.find(c => c[0] === 'still')[1], tall, 'the cover is a frame of the 9:16 video, as the thumbnail expects');
    const thumb = media.calls.find(c => c[0] === 'thumbnail');
    const fit = media.calls.find(c => c[0] === 'reframe' && c[1] === thumb[3]);
    assert.ok(fit, `${ratio}: the thumbnail is reframed too`);
    assert.deepEqual([fit[2], fit[3]], [join(dir, 'thumbnail.jpg'), ratio]);
    assert.equal(readFileSync(join(dir, 'thumbnail.jpg'), 'utf8'), `jpg ${ratio}`);
    const up = store.uploads.find(u => u.objectPath === `${ID}/thumbnail.jpg`);
    assert.equal(up.localFile, join(dir, 'thumbnail.jpg'), 'the reframed thumbnail goes up');
    assert.equal(from, video);
  }
});

test('render stage: a 16:9 reel goes up as it was drawn, 1920x1080, its cover and thumbnail too', async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES, ratio: '16:9' })]);
  const media = fakeMedia({ size: [1920, 1080] });
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(writeRender()), media, root });
  assert.equal(store.rows[0].status, 'done', store.rows[0].error);
  const dir = join(root, 'reels', 'alamat-ng-pinya-abcdef'), video = join(dir, 'alamat-ng-pinya-abcdef.mp4');
  assert.equal(media.calls.filter(c => c[0] === 'reframe').length, 0);
  assert.equal(media.calls.find(c => c[0] === 'compress')[1], video);
  assert.equal(media.calls.find(c => c[0] === 'still')[1], video);
  assert.equal(media.calls.find(c => c[0] === 'thumbnail')[3], join(dir, 'thumbnail.jpg'));
  assert.equal(existsSync(join(dir, 'alamat-ng-pinya-abcdef-9x16.mp4')), false);
});

test('render stage: a 16:9 reel gets half as much time again', async () => {
  const times = [];
  for (const ratio of ['9:16', '16:9']) {
    const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES, ratio })]);
    const claude = async (prompt, { timeoutMs }) => { times.push(timeoutMs); return { code: 1, output: '' }; };
    await runRenderStage(store.rows[0], { store, claude, media: fakeMedia(), root });
  }
  assert.equal(times[1], times[0] * 1.5);
});

test('render stage: a 16:9 reel whose video came out tall, square or small is refused, never put inside a wide frame', async () => {
  for (const size of [[1080, 1920], [1080, 1080], [1280, 720]]) {
    root = mkdtempSync(join(tmpdir(), 'kb-worker-'));
    const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES, ratio: '16:9' })]);
    await runRenderStage(store.rows[0], { store, claude: fakeClaude(writeRender()), media: fakeMedia({ size }), root });
    assert.equal(store.rows[0].status, 'failed');
    assert.match(store.rows[0].error, new RegExp(`came out ${size.join('x')}, not 1920x1080`));
    assert.equal(store.uploads.length, 0);
  }
});

test('render stage: a reframe that fails fails the reel with the reason', async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES, ratio: '4:5' })]);
  const media = fakeMedia();
  media.reframe = async () => { throw new Error('reframe: ffmpeg exited 1'); };
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(writeRender()), media, root });
  assert.equal(store.rows[0].status, 'failed');
  assert.match(store.rows[0].error, /reframe: ffmpeg exited 1/);
  assert.equal(store.uploads.length, 0);
});

test('render stage: a broken post kit fails the reel', async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(writeRender({ post: { ...POST, hashtags: [] } })), media: fakeMedia(), root });
  assert.equal(store.rows[0].status, 'failed');
  assert.match(store.rows[0].error, /^post: /);
  assert.equal(store.uploads.length, 0);
});

test('render stage: a missing video fails the reel', async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(writeRender({ video: false })), media: fakeMedia(), root });
  assert.equal(store.rows[0].status, 'failed');
  assert.match(store.rows[0].error, /alamat-ng-pinya-abcdef\.mp4/);
});

test("render stage: Claude's FAILED.txt reason reaches the owner", async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(writeRender({ failed: 'Voicebox is not open' })), media: fakeMedia(), root });
  assert.equal(store.rows[0].status, 'failed');
  assert.match(store.rows[0].error, /Voicebox is not open/);
});

test('render stage: a leftover folder from a failed attempt is cleared first', async () => {
  const dir = join(root, 'reels', 'alamat-ng-pinya-abcdef');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'FAILED.txt'), 'old failure');
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(writeRender()), media: fakeMedia(), root });
  assert.equal(store.rows[0].status, 'done', store.rows[0].error);
  assert.ok(!existsSync(join(dir, 'FAILED.txt')));
});

test('tick writes a heartbeat and takes scripts before renders', async () => {
  const store = memoryStore([
    reelRow({ id: 'r-approved', status: 'approved', slug: 'x', script: LINES, created_at: '2026-12-09T00:00:00Z' }),
    reelRow({ status: 'queued' }),
  ]);
  const did = await tick({ store, claude: fakeClaude(writeDraft({ hooks: ['a', 'b', 'c'], script: LINES })), media: fakeMedia(), root });
  assert.equal(did, 'script');
  assert.equal(store.beats, 1);
  assert.equal(store.rows[0].status, 'approved');
  assert.equal(store.rows[1].status, 'script_ready');
});

test('tick is idle when there is nothing to do', async () => {
  const store = memoryStore([reelRow({ status: 'done' })]);
  assert.equal(await tick({ store, claude: fakeClaude(), media: fakeMedia(), root }), 'idle');
});

test('a result that cannot be saved at first is saved on a retry', async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  const update = store.update;
  let refusals = 2;
  // Only the result is refused: step saves (progress) don't retry, so they must not use up the refusals.
  store.update = async (id, fields) => { if ('status' in fields && refusals-- > 0) throw new Error('update: fetch failed'); return update(id, fields); };
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(writeRender()), media: fakeMedia(), root, retryMs: [0, 0, 0] });
  assert.equal(refusals, -1, 'the result save was refused twice, then went through');
  assert.equal(store.rows[0].status, 'done');
});

test('a reel left mid-job by a save that never got through goes back in line on the next pass', async () => {
  const store = memoryStore([reelRow({ status: 'scripting' })]);
  const did = await tick({ store, claude: fakeClaude(writeDraft({ hooks: ['a', 'b', 'c'], script: LINES })), media: fakeMedia(), root });
  assert.equal(did, 'script');
  assert.equal(store.rows[0].status, 'script_ready');
});

test('each stage tells the Claude runner which stage it is, so the script stage runs without a shell', async () => {
  const store = memoryStore([reelRow()]);
  const claude = fakeClaude(writeDraft({ hooks: ['h1', 'h2', 'h3'], script: LINES }));
  await runScriptStage(store.rows[0], { store, claude, root });
  const render = fakeClaude(writeRender());
  store.rows[0].status = 'rendering';
  await runRenderStage(store.rows[0], { store, claude: render, media: fakeMedia(), root });
  assert.deepEqual([claude.stages[0], render.stages[0]], ['script', 'render']);
});

// Records every step the render stage saves, in order (null = cleared).
const recordSteps = store => {
  const steps = [], update = store.update;
  store.update = async (id, f) => { if ('step' in f) steps.push(f.step); return update(id, f); };
  return steps;
};
const pause = () => new Promise(r => setTimeout(r, 40));

test('render stage: saves each step it reaches, in order, and clears it when done', async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  const steps = recordSteps(store);
  const dir = join(root, 'reels', 'alamat-ng-pinya-abcdef');
  const claude = fakeClaude(async () => {
    mkdirSync(join(dir, 'audio'), { recursive: true }); await pause();
    writeFileSync(join(dir, 'audio', 'lines.json'), '[]'); await pause();
    mkdirSync(join(dir, 'seg')); await pause();
    writeRender()(); await pause();
  });
  await runRenderStage(store.rows[0], { store, claude, media: fakeMedia(), root, progressMs: 5 });
  assert.equal(store.rows[0].status, 'done', store.rows[0].error);
  assert.deepEqual(steps, ['voice', 'animation', 'frames', 'post', 'upload', null]);
});

test('render stage: a step that cannot be saved does not stop the video', async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  const update = store.update;
  store.update = async (id, f) => { if (Object.keys(f).join() === 'step') throw new Error('fetch failed'); return update(id, f); };
  const logged = [];
  const claude = fakeClaude(async () => { writeRender()(); await pause(); });
  await runRenderStage(store.rows[0], { store, claude, media: fakeMedia(), root, progressMs: 5, log: (...p) => logged.push(p.join(' ')) });
  assert.equal(store.rows[0].status, 'done', store.rows[0].error);
  assert.ok(logged.length >= 2 && logged.every(l => /progress.*fetch failed/.test(l)), logged.join('\n'));
});

test('render stage: a failed render clears the step', async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  const steps = recordSteps(store);
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(writeRender({ video: false })), media: fakeMedia(), root, progressMs: 5 });
  assert.equal(store.rows[0].status, 'failed');
  assert.equal(store.rows[0].step, null);
  assert.equal(steps.at(-1), null);
});

// The step a failed video stopped on stays in failed_step for the website, though step itself is cleared: the last
// step saved, or what the folder shows when the render ends, if that is further (the folder is read only every 10 s).
const failedAt = async (claudeRun, { media = fakeMedia(), upload } = {}) => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  if (upload) store.upload = upload;
  await runRenderStage(store.rows[0], { store, claude: claudeRun, media, root, retryMs: [0, 0, 0] });
  return store.rows[0];
};
const renderDir = () => join(root, 'reels', 'alamat-ng-pinya-abcdef');

test('render stage: a failed render keeps the step it stopped on in failed_step, from the folder', async () => {
  const voice = await failedAt(fakeClaude(writeRender({ failed: 'Voicebox is not open' })));
  assert.deepEqual([voice.status, voice.step, voice.failed_step], ['failed', null, 'voice']);

  const scenes = await failedAt(fakeClaude(() => {
    mkdirSync(join(renderDir(), 'audio'), { recursive: true });
    writeFileSync(join(renderDir(), 'audio', 'lines.json'), '[]');
  }, { code: 124 }));
  assert.deepEqual([scenes.status, scenes.failed_step], ['failed', 'animation'], 'Claude ran out of time in the scenes');
  assert.match(scenes.error, /^Claude exited with code 124/);

  const frames = await failedAt(fakeClaude(() => {
    mkdirSync(join(renderDir(), 'seg'), { recursive: true });
    writeFileSync(join(renderDir(), 'FAILED.txt'), 'a render keeps failing');
  }));
  assert.equal(frames.failed_step, 'frames');
  assert.match(frames.error, /^Claude stopped: a render keeps failing/);

  const post = await failedAt(fakeClaude(writeRender({ post: { ...POST, hashtags: [] } })));
  assert.deepEqual([post.failed_step, post.error.slice(0, 6)], ['post', 'post: ']);
});

test('render stage: a failure after the video is made (the logo, the cover, the upload) stops on the upload', async () => {
  const media = fakeMedia();
  media.duration = async file => { throw new Error(`could not read the length of ${file}`); };
  const length = await failedAt(fakeClaude(writeRender()), { media });
  assert.deepEqual([length.status, length.failed_step], ['failed', 'upload']);

  const refused = await failedAt(fakeClaude(writeRender()),
    { upload: async objectPath => { throw new Error(`upload ${objectPath}: fetch failed`); } });
  assert.deepEqual([refused.status, refused.failed_step], ['failed', 'upload']);
});

test('render stage: a reel that never started its video has no failed step, and a done one has none left', async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: null, failed_step: 'frames' })]);
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(), media: fakeMedia(), root });
  assert.deepEqual([store.rows[0].status, store.rows[0].failed_step], ['failed', null]);

  const again = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES, failed_step: 'frames' })]);
  await runRenderStage(again.rows[0], { store: again, claude: fakeClaude(writeRender()), media: fakeMedia(), root });
  assert.deepEqual([again.rows[0].status, again.rows[0].failed_step], ['done', null]);
});

test('render stage: the result waits for a slow step save, so no step lands after it', async () => {
  for (const [render, status] of [[writeRender(), 'done'], [writeRender({ video: false }), 'failed']]) {
    root = mkdtempSync(join(tmpdir(), 'kb-worker-'));
    const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
    const update = store.update;
    store.update = async (id, f) => { if (f.step) await new Promise(r => setTimeout(r, 100)); return update(id, f); };
    await runRenderStage(store.rows[0], { store, claude: fakeClaude(render), media: fakeMedia(), root, progressMs: 5 });
    await new Promise(r => setTimeout(r, 250));     // long enough for a step save still on its way to land
    assert.equal(store.rows[0].status, status);
    assert.equal(store.rows[0].step, null, `no step is left on a ${status} reel`);
  }
});

test('render stage: a log that cannot be written does not stop the video either', async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  const update = store.update;
  store.update = async (id, f) => { if (Object.keys(f).join() === 'step') throw new Error('fetch failed'); return update(id, f); };
  const log = () => { throw new Error('EBUSY: worker.log'); };
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(writeRender()), media: fakeMedia(), root, progressMs: 5, log });
  assert.equal(store.rows[0].status, 'done', store.rows[0].error);
});

const HEARD = { url: 'https://youtu.be/abc', title: 'Alamat ng Buwan', uploader: 'Iba', seconds: 50, language: 'tl', text: 'Noong unang panahon...' };
const fakeListen = (result = HEARD) => {
  const f = async url => { f.urls.push(url); if (result instanceof Error) throw result; return { ...result, url }; };
  f.urls = [];
  return f;
};
const DRAFT = { hooks: ['a', 'b', 'c'], script: LINES };

test('script stage: a link in the prompt is listened to, and what was said reaches the script prompt', async () => {
  const store = memoryStore([reelRow({ topic: 'gayahin mo https://youtu.be/abc pero ibang tauhan', slug: 'alamat-ng-pinya-abcdef' })]);
  const listen = fakeListen();
  await runScriptStage(store.rows[0], { store, claude: fakeClaude(writeDraft(DRAFT)), listen, root });
  assert.equal(store.rows[0].status, 'script_ready', store.rows[0].error);
  assert.deepEqual(listen.urls, ['https://youtu.be/abc']);
});

test('script stage: the transcript is in the prompt, and a rewrite reuses it instead of listening again', async () => {
  const store = memoryStore([reelRow({ topic: 'Alamat', notes: 'irevise mo ito: https://youtu.be/abc', slug: 'alamat-ng-pinya-abcdef' })]);
  const listen = fakeListen(), claude = fakeClaude(writeDraft(DRAFT));
  await runScriptStage(store.rows[0], { store, claude, listen, root });
  assert.equal(store.rows[0].status, 'script_ready', store.rows[0].error);
  assert.ok(claude.prompts[0].includes('Noong unang panahon...'));
  store.rows[0].status = 'revise';
  store.rows[0].feedback = 'mas maikli';
  await runScriptStage(store.rows[0], { store, claude, listen, root });
  assert.equal(store.rows[0].status, 'script_ready', store.rows[0].error);
  assert.ok(claude.prompts[1].includes('Noong unang panahon...'), 'the rewrite still has the story');
  assert.equal(listen.urls.length, 1, 'listened only once');
});

test('script stage: a link that cannot be read fails the reel with the reason, before Claude runs', async () => {
  const store = memoryStore([reelRow({ topic: 'gayahin https://facebook.com/reel/1', slug: 'alamat-ng-pinya-abcdef' })]);
  const claude = fakeClaude(writeDraft(DRAFT));
  await runScriptStage(store.rows[0], { store, claude, listen: fakeListen(new Error('could not get the video: login required')), root });
  assert.equal(store.rows[0].status, 'failed');
  assert.match(store.rows[0].error, /https:\/\/facebook\.com\/reel\/1.*login required.*make a new reel without the link and paste the story in its notes/s);
  assert.equal(claude.prompts.length, 0);
});

test('script stage: no link, no listening', async () => {
  const store = memoryStore([reelRow({ slug: 'alamat-ng-pinya-abcdef' })]);
  const listen = fakeListen();
  await runScriptStage(store.rows[0], { store, claude: fakeClaude(writeDraft(DRAFT)), listen, root });
  assert.equal(store.rows[0].status, 'script_ready', store.rows[0].error);
  assert.equal(listen.urls.length, 0);
});

test('script stage: a link with no video (an article) is left for Claude to read, as before', async () => {
  const store = memoryStore([reelRow({ notes: 'basahin: https://example.com/alamat', slug: 'alamat-ng-pinya-abcdef' })]);
  const claude = fakeClaude(writeDraft(DRAFT)), logged = [];
  const listen = async () => null;                  // listen() answers null when the link has no video
  await runScriptStage(store.rows[0], { store, claude, listen, root, log: (...p) => logged.push(p.join(' ')) });
  assert.equal(store.rows[0].status, 'script_ready', store.rows[0].error);
  assert.ok(!claude.prompts[0].includes('<source_video>'));
  assert.match(logged.join('\n'), /no video at https:\/\/example\.com\/alamat/);
});

test('script stage: a new link, or a kept transcript that is damaged, is listened to again', async () => {
  const sources = join(root, 'reels', '_sources');
  mkdirSync(sources, { recursive: true });
  for (const kept of [JSON.stringify({ ...HEARD, url: 'https://youtu.be/OLD' }), '{"url": "https://youtu.be/abc", "te', 'null',
    JSON.stringify({ url: 'https://youtu.be/abc' })]) {
    writeFileSync(join(sources, `${ID}.json`), kept);
    const store = memoryStore([reelRow({ topic: 'gayahin https://youtu.be/abc', slug: 'alamat-ng-pinya-abcdef' })]);
    const listen = fakeListen(), claude = fakeClaude(writeDraft(DRAFT));
    await runScriptStage(store.rows[0], { store, claude, listen, root });
    assert.equal(store.rows[0].status, 'script_ready', `${kept}: ${store.rows[0].error}`);
    assert.deepEqual(listen.urls, ['https://youtu.be/abc'], kept);
    assert.ok(claude.prompts[0].includes('Noong unang panahon...'), kept);
  }
});

const writeDraftAt = (slug, obj) => () => {
  mkdirSync(join(root, 'reels', '_drafts'), { recursive: true });
  writeFileSync(join(root, 'reels', '_drafts', `${slug}.json`), JSON.stringify(obj));
};
const OLD = 'ffffffff-0000-4000-8000-000000000001';

test('script stage: an "Ikaw na ang bahala" reel gets the story and style Claude picked, its folder named after the story', async () => {
  const store = memoryStore([
    reelRow({ id: OLD, created_at: '2026-12-09T00:00:00Z', topic: 'Ang Manananggal', status: 'done' }),
    reelRow({ topic: 'gumawa ka ng reel na pang-1M views', engine: 'auto' }),
  ]);
  const claude = fakeClaude(writeDraftAt('gumawa-ka-ng-reel-na-pang-1m-views-abcdef',
    { ...DRAFT, engine: 'zach-d-films', title: 'Ang Nuno sa Punso' }));
  await runScriptStage(store.rows[1], { store, claude, root });
  const r = store.rows[1];
  assert.equal(r.status, 'script_ready', r.error);
  assert.equal(r.engine, 'zach-d-films');
  assert.equal(r.title, 'Ang Nuno sa Punso');
  assert.equal(r.slug, 'ang-nuno-sa-punso-abcdef');
  assert.match(claude.prompts[0], /already has[^\n]*\n- Ang Manananggal\n/);
  assert.doesNotMatch(claude.prompts[0], /^- gumawa ka/m, 'not its own prompt');
});

test('script stage: an "Ikaw na ang bahala" draft with no style is made in stick figure, never left "auto"', async () => {
  const store = memoryStore([reelRow({ topic: 'gumawa ka ng reel na pang-1M views', engine: 'auto' })]);
  const claude = fakeClaude(writeDraftAt('gumawa-ka-ng-reel-na-pang-1m-views-abcdef', DRAFT));
  await runScriptStage(store.rows[0], { store, claude, root });
  assert.equal(store.rows[0].status, 'script_ready', store.rows[0].error);
  assert.equal(store.rows[0].engine, 'stick-figure');
});

test('script stage: a rewrite that tells another story renames the reel and its folder', async () => {
  const store = memoryStore([reelRow({ topic: 'nakakatakot na alamat', title: 'Ang Nuno sa Punso', slug: 'ang-nuno-sa-punso-abcdef',
    feedback: 'Alamat ng Pinya na lang.', script: LINES })]);
  const claude = fakeClaude(writeDraftAt('ang-nuno-sa-punso-abcdef', { ...DRAFT, title: 'Alamat ng Pinya' }));
  await runScriptStage(store.rows[0], { store, claude, root });
  assert.equal(store.rows[0].status, 'script_ready', store.rows[0].error);
  assert.equal(store.rows[0].title, 'Alamat ng Pinya');
  assert.equal(store.rows[0].slug, 'alamat-ng-pinya-abcdef');
});

test('script stage: a try after a failed one still names the folder after the story', async () => {
  const store = memoryStore([reelRow({ topic: 'bahala ka na', engine: 'auto', slug: 'bahala-ka-na-abcdef' })]);
  const claude = fakeClaude(writeDraftAt('bahala-ka-na-abcdef', { ...DRAFT, engine: 'stick-figure', title: 'Ang Tikbalang' }));
  await runScriptStage(store.rows[0], { store, claude, root });
  assert.equal(store.rows[0].slug, 'ang-tikbalang-abcdef');
});

test("script stage: if the past stories can't be read, the script is still written", async () => {
  const store = memoryStore([reelRow({})]), logged = [];
  store.pastStories = async () => { throw new Error('pastStories: fetch failed'); };
  const claude = fakeClaude(writeDraft(DRAFT));
  await runScriptStage(store.rows[0], { store, claude, root, log: (...p) => logged.push(p.join(' ')) });
  assert.equal(store.rows[0].status, 'script_ready', store.rows[0].error);
  assert.doesNotMatch(claude.prompts[0], /already has/);
  assert.match(logged.join('\n'), /past stories: pastStories: fetch failed/);
});

test("script stage: a reel with the owner's own style keeps it and its folder name", async () => {
  const store = memoryStore([reelRow({})]);
  await runScriptStage(store.rows[0], { store, claude: fakeClaude(writeDraft({ ...DRAFT, engine: 'zach-d-films' })), root });
  assert.equal(store.rows[0].status, 'script_ready', store.rows[0].error);
  assert.equal(store.rows[0].engine, 'stick-figure');
  assert.equal(store.rows[0].slug, 'alamat-ng-pinya-abcdef');
  assert.equal(store.rows[0].title, undefined);
});

test('script stage: a longer reel may have more lines', async () => {
  const store = memoryStore([reelRow({ length: '60s' })]);
  const script = Array.from({ length: 26 }, (_, i) => `Linya ${i + 1}.`);
  await runScriptStage(store.rows[0], { store, claude: fakeClaude(writeDraft({ hooks: ['h1', 'h2', 'h3'], script, title: 'Alamat ng Pinya' })), root });
  assert.equal(store.rows[0].status, 'script_ready', store.rows[0].error);
  assert.equal(store.rows[0].script.length, 26);
});

test('script stage: a later episode is written from the ones before it, keeps the story name, and its folder says the episode', async () => {
  const SERIES = '11111111-2222-3333-4444-555555555555';
  const store = memoryStore([
    reelRow({ id: SERIES, created_at: '2026-12-09T00:00:00Z', status: 'done', title: 'Ang Lihim ni Lola', series: SERIES, episode: 1, script: ['Unang episode.'] }),
    reelRow({ id: 'other', created_at: '2026-12-08T00:00:00Z', status: 'done', title: 'Alamat ng Pinya' }),
    reelRow({ topic: 'Ang Lihim ni Lola', title: 'Ang Lihim ni Lola', series: SERIES, episode: 2 }),
  ]);
  const claude = fakeClaude(prompt => {
    const path = prompt.match(/reels\/_drafts\/[a-z0-9-]+\.json/)[0];
    mkdirSync(join(root, 'reels', '_drafts'), { recursive: true });
    writeFileSync(join(root, path), JSON.stringify({ hooks: ['h1', 'h2', 'h3'], script: LINES, title: 'Ibang Pangalan' }));
  });
  await runScriptStage(store.rows[2], { store, claude, root });
  const reel = store.rows[2];
  assert.equal(reel.status, 'script_ready', reel.error);
  assert.equal(reel.title, 'Ang Lihim ni Lola', 'the story keeps its name across episodes');
  assert.equal(reel.slug, 'ep2-ang-lihim-ni-lola-abcdef');
  assert.ok(claude.prompts[0].includes('"script":["Unang episode."]'), 'Episode 1 reaches the prompt');
  assert.match(claude.prompts[0], /already has[^\n]*\n- Alamat ng Pinya\n(?!- )/, "the story's own episodes are not past stories to avoid");
});

test("script stage: Episode 1's folder says the episode too", async () => {
  const store = memoryStore([reelRow({ series: ID, episode: 1 })]);
  const claude = fakeClaude(prompt => {
    const path = prompt.match(/reels\/_drafts\/[a-z0-9-]+\.json/)[0];
    mkdirSync(join(root, 'reels', '_drafts'), { recursive: true });
    writeFileSync(join(root, path), JSON.stringify({ hooks: ['h1', 'h2', 'h3'], script: LINES, title: 'Ang Lihim ni Lola' }));
  });
  await runScriptStage(store.rows[0], { store, claude, root });
  assert.equal(store.rows[0].slug, 'ep1-ang-lihim-ni-lola-abcdef');
  assert.equal(store.rows[0].title, 'Ang Lihim ni Lola');
});

test('script stage: if the earlier episodes cannot be read, the reel fails instead of losing the story', async () => {
  const store = memoryStore([reelRow({ title: 'T', series: 'x', episode: 2 })]);
  store.episodes = async () => { throw new Error('episodes: fetch failed'); };
  const claude = fakeClaude();
  await runScriptStage(store.rows[0], { store, claude, root });
  assert.equal(store.rows[0].status, 'failed');
  assert.match(store.rows[0].error, /episodes: fetch failed/);
  assert.equal(claude.prompts.length, 0);
});

test('render stage: a longer reel gets more time to make, and every reel keeps the full picture quality', async () => {
  for (const [length, minutes] of [[undefined, 60], ['long', 240], ['3600s', 5760]]) {
    const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES, length })]);
    const opts = [], prompts = [];
    const claude = async (prompt, o) => { opts.push(o); prompts.push(prompt); writeRender()(); return { code: 0, output: '' }; };
    const media = fakeMedia({ seconds: 150 });
    await runRenderStage(store.rows[0], { store, claude, media, root });
    assert.equal(store.rows[0].status, 'done', store.rows[0].error);
    assert.equal(opts[0].timeoutMs, minutes * 60_000, length ?? 'short');
    assert.match(prompts[0], new RegExp(`\\nTime: you have about ${minutes} minutes for the whole job`), `the prompt carries the same time (${length ?? 'short'})`);
    assert.deepEqual(media.calls.find(c => c[0] === 'compress').slice(3), [], 'no length to squeeze the video to');
  }
});

test('render stage: a painted reel (pinta) gets three times as long, since its pictures are painted and brought to life on the PC', async () => {
  for (const [length, minutes] of [[undefined, 180], ['long', 720]]) {
    const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES, length, engine: 'pinta' })]);
    const opts = [], prompts = [];
    const claude = async (prompt, o) => { opts.push(o); prompts.push(prompt); writeRender()(); return { code: 0, output: '' }; };
    await runRenderStage(store.rows[0], { store, claude, media: fakeMedia({ seconds: 150 }), root });
    assert.equal(store.rows[0].status, 'done', store.rows[0].error);
    assert.equal(opts[0].timeoutMs, minutes * 60_000, length ?? 'short');
    assert.match(prompts[0], new RegExp(`\\nTime: you have about ${minutes} minutes for the whole job`), `the prompt carries the same time (${length ?? 'short'})`);
  }
});

test('render stage: a time past the longest timer Node keeps (2^31 - 1 ms) is capped there, and the prompt says the capped minutes', async () => {
  const MAX = 2_147_483_647;
  // 22350 s (scale 596): just under the cap; 30000 s (scale 800) and a painted 8010 s (scale 213.6, x3): over it
  for (const [length, engine, ms] of [['22350s', 'bayan', 596 * 3_600_000], ['30000s', 'bayan', MAX], ['8010s', 'pinta', MAX]]) {
    const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES, length, engine })]);
    const opts = [], prompts = [];
    const claude = async (prompt, o) => { opts.push(o); prompts.push(prompt); writeRender()(); return { code: 0, output: '' }; };
    await runRenderStage(store.rows[0], { store, claude, media: fakeMedia({ seconds: 150 }), root });
    assert.equal(store.rows[0].status, 'done', store.rows[0].error);
    assert.equal(opts[0].timeoutMs, ms, `${engine} ${length}`);
    assert.match(prompts[0], new RegExp(`\\nTime: you have about ${Math.floor(ms / 60_000)} minutes for the whole job`), `${engine} ${length}`);
  }
});

test('script stage: a script time past the longest timer Node keeps is capped there too', async () => {
  const store = memoryStore([reelRow({ length: '999990s' })]);    // scale 26666.4: 12 billion ms uncapped
  const opts = [];
  const claude = async (prompt, o) => { opts.push(o); return { code: 1, output: '' }; };
  await runScriptStage(store.rows[0], { store, claude, root });
  assert.equal(opts[0].timeoutMs, 2_147_483_647);
});

test('script stage: a script for a reel past 5 minutes gets more time to be written, in proportion', async () => {
  for (const [length, minutes] of [[undefined, 60], ['long', 60], ['300s', 60], ['600s', 120], ['3600s', 720]]) {
    const store = memoryStore([reelRow({ length })]);
    const opts = [];
    const claude = async (prompt, o) => { opts.push(o); return { code: 1, output: '' }; };
    await runScriptStage(store.rows[0], { store, claude, root });
    assert.equal(opts[0].timeoutMs, minutes * 60_000, length ?? 'short');
  }
});

const renderBig = bytes => () => {
  writeRender()();
  writeFileSync(join(root, 'reels', 'alamat-ng-pinya-abcdef', 'alamat-ng-pinya-abcdef.mp4'), bytes);
};

test('render stage: a video too big for one upload goes up in pieces and their list, byte for byte', async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  const bytes = randomBytes(1000);
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(renderBig(bytes)), media: fakeMedia(), root, pieceBytes: 400 });
  assert.equal(store.rows[0].status, 'done', store.rows[0].error);
  assert.deepEqual([...store.objects.keys()].sort(), ['post.md', 'reel.mp4.000', 'reel.mp4.001', 'reel.mp4.002', 'reel.mp4.json', 'thumbnail.jpg']
    .map(n => `${ID}/${n}`));
  const list = JSON.parse(store.objects.get(`${ID}/reel.mp4.json`));
  assert.deepEqual(list, { size: 1000, pieces: [{ name: 'reel.mp4.000', size: 400 }, { name: 'reel.mp4.001', size: 400 }, { name: 'reel.mp4.002', size: 200 }] });
  assert.deepEqual(Buffer.concat(list.pieces.map(p => store.objects.get(`${ID}/${p.name}`))), bytes);
});

test("render stage: a retry's smaller video leaves none of the earlier try's pieces behind", async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(renderBig(randomBytes(1000))), media: fakeMedia(), root, pieceBytes: 400 });
  store.rows[0].status = 'rendering';
  const small = randomBytes(300);
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(renderBig(small)), media: fakeMedia(), root, pieceBytes: 400 });
  assert.equal(store.rows[0].status, 'done', store.rows[0].error);
  assert.deepEqual([...store.objects.keys()].sort(), [`${ID}/post.md`, `${ID}/reel.mp4`, `${ID}/thumbnail.jpg`]);
  assert.deepEqual(store.objects.get(`${ID}/reel.mp4`), small);
});

test('render stage: an upload the network drops is tried again; one that keeps failing fails the reel', async () => {
  for (const [drops, status] of [[2, 'done'], [9, 'failed']]) {
    const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
    const upload = store.upload;
    let left = drops;
    store.upload = async (...args) => { if (args[0].endsWith('.001') && left-- > 0) throw new Error('upload: fetch failed'); return upload(...args); };
    await runRenderStage(store.rows[0], { store, claude: fakeClaude(renderBig(randomBytes(1000))), media: fakeMedia(), root,
      pieceBytes: 400, retryMs: [0, 0, 0] });
    assert.equal(store.rows[0].status, status, store.rows[0].error);
    if (status === 'failed') assert.match(store.rows[0].error, /fetch failed/);
  }
});

// The nightly report: a fake page and a Claude that writes the report file it is asked for.
const PAGE = { page: { name: 'Kwentong Bayan', followers: 24 }, reels: [{ id: 'r1', caption: 'May ahas daw?', insights: { blue_reels_play_count: 12000 } }] };
const PLAN = { keep: { niche: 'Mga alamat na may tanong na hook.', why: 'Bakunawa 12,000.' }, try: { niche: 'Kasaysayan', why: 'Hula pa.' },
  avoid: null, followers: 'Series na may bitin.' };
const REPORT = { plan: PLAN, summary: '- Bakunawa ang pinakapinanood.',
  suggestions: [1, 2, 3].map(i => ({ topic: `Kwento ${i}`, why: 'Dahil.', length: '60s', kind: 'single' })) };
const writeReport = (obj = REPORT) => prompt => {
  const path = prompt.match(/reels\/_reports\/[\d-]+\.json/)[0];
  mkdirSync(join(root, 'reels', '_reports'), { recursive: true });
  writeFileSync(join(root, path), JSON.stringify(obj));
};
const NIGHT = Date.parse('2026-12-11T13:30:00Z');     // 9:30 PM in Manila

test("tick writes tonight's report when nothing else is waiting, from the page's numbers and the studio's reels", async () => {
  const store = memoryStore([reelRow({ status: 'done', title: 'Bakunawa', post: { caption: 'May ahas daw?' } })]);
  const claude = fakeClaude(writeReport());
  store.clock = () => NIGHT;
  const deps = { store, claude, root, readPage: async () => PAGE, now: () => NIGHT };
  assert.equal(await tick(deps), 'report');
  assert.equal(claude.stages[0], 'report');
  assert.ok(claude.prompts[0].includes('"blue_reels_play_count":12000') && claude.prompts[0].includes('"story":"Bakunawa"'));
  const [r] = store.reports;
  assert.equal(r.for_date, '2026-12-11');
  assert.equal(r.followers, 24);
  assert.equal(r.niche, PLAN.keep.niche);
  assert.deepEqual(r.plan, PLAN);
  assert.equal(r.body, REPORT.summary);
  assert.equal(r.suggestions.length, 3);
  assert.equal(r.error, null);
  assert.deepEqual(r.data.page, PAGE);
  assert.equal(await tick(deps), 'idle', 'one report a night');
});

test('reels come before the report, and with no page connected there is no report', async () => {
  const store = memoryStore([reelRow({ status: 'queued' })]);
  const claude = fakeClaude(writeDraft({ hooks: ['h1', 'h2', 'h3'], script: LINES }));
  assert.equal(await tick({ store, claude, root, readPage: async () => PAGE, now: () => NIGHT }), 'script');
  assert.equal(await tick({ store: memoryStore([]), claude, root, now: () => NIGHT }), 'idle');
});

test("a page that can't be read is that night's report, with the reason, and Claude is not run", async () => {
  const store = memoryStore([]);
  const claude = fakeClaude();
  await runReportStage({ store, claude, root, readPage: async () => { throw new Error('facebook: Session has expired'); } }, NIGHT);
  assert.equal(claude.prompts.length, 0);
  assert.match(store.reports[0].error, /Session has expired/);
  assert.equal(store.reports[0].body, null);
});

test('a report Claude got wrong is saved as an error, so the owner sees it', async () => {
  const store = memoryStore([]);
  await runReportStage({ store, claude: fakeClaude(writeReport({ ...REPORT, suggestions: [] })), root, readPage: async () => PAGE }, NIGHT);
  assert.match(store.reports[0].error, /need 3 suggestions/);
  assert.equal(store.reports[0].followers, 24);
});

test("the report follows up on the last one's niche and followers", async () => {
  const store = memoryStore([]);
  store.reports.push({ created_at: '2026-12-10T13:10:00Z', for_date: '2026-12-10', followers: 20, niche: 'Mga alamat', suggestions: [] });
  const claude = fakeClaude(writeReport());
  await runReportStage({ store, claude, root, readPage: async () => PAGE }, NIGHT);
  assert.match(claude.prompts[0], /since the last report \(20 then\)/);
  assert.ok(claude.prompts[0].includes('"niche":"Mga alamat"'));
});

// The page's numbers every hour, for the dashboard: only when nothing else is waiting and tonight's report is written.
const DONE_TONIGHT = { created_at: '2026-12-11T13:10:00Z', for_date: '2026-12-11', followers: 24, niche: 'Mga alamat', suggestions: [] };

test("an idle tick saves the page's numbers once an hour", async () => {
  const store = memoryStore([]);
  store.reports.push(DONE_TONIGHT);
  let now = NIGHT;
  store.clock = () => now;
  const deps = { store, claude: fakeClaude(), root, readPage: async () => PAGE, now: () => now };
  assert.equal(await tick(deps), 'stats');
  assert.equal(store.stats.length, 1);
  assert.equal(store.stats[0].followers, 24);
  assert.equal(store.stats[0].plays, 12000);
  assert.equal(store.stats[0].reels[0].plays, 12000);
  now += 59 * 60_000;
  assert.equal(await tick(deps), 'idle', 'not again within the hour');
  now += 60_000;
  assert.equal(await tick(deps), 'stats');
  assert.equal(store.stats.length, 2);
});

test("a page that can't be read is logged and tried again an hour later, not on every tick", async () => {
  const store = memoryStore([]);
  store.reports.push(DONE_TONIGHT);
  let now = NIGHT, reads = 0;
  const logs = [];
  const deps = { store, claude: fakeClaude(), root, log: (...a) => logs.push(a.join(' ')), now: () => now,
    readPage: async () => { reads++; throw new Error('facebook: fetch failed'); } };
  assert.equal(await tick(deps), 'stats');
  assert.match(logs.join('\n'), /page stats: facebook: fetch failed/);
  assert.equal(store.stats.length, 0);
  now += 15_000;
  assert.equal(await tick(deps), 'idle');
  now += 3_600_000;
  assert.equal(await tick(deps), 'stats');
  assert.equal(reads, 2);
});

test("the nightly report saves the page's numbers it read too, and reels still come first", async () => {
  const store = memoryStore([]);
  await runReportStage({ store, claude: fakeClaude(writeReport()), root, readPage: async () => PAGE }, NIGHT);
  assert.equal(store.stats.length, 1);
  assert.equal(store.stats[0].followers, 24);
  const busy = memoryStore([reelRow({ status: 'queued' })]);
  busy.reports.push(DONE_TONIGHT);
  const claude = fakeClaude(writeDraft({ hooks: ['h1', 'h2', 'h3'], script: LINES }));
  assert.equal(await tick({ store: busy, claude, root, readPage: async () => PAGE, now: () => NIGHT }), 'script');
  assert.equal(busy.stats.length, 0);
});

test("a snapshot that can't be saved is logged and doesn't stop the report", async () => {
  const store = memoryStore([]);
  store.saveStats = async () => { throw new Error('fetch failed'); };
  const logs = [];
  await runReportStage({ store, claude: fakeClaude(writeReport()), root, readPage: async () => PAGE, log: (...a) => logs.push(a.join(' ')) }, NIGHT);
  assert.equal(store.reports[0].error, null);
  assert.match(logs.join('\n'), /page stats: fetch failed/);
});

// The owner's own script (the website's Script box), as the website queues it: its lines already in `script`.
const OWN = ['Alam mo ba kung bakit bawal magwalis sa gabi?', `"Sino 'yan?"`, 'Pero wala si Lola sa bahay noong gabing iyon.'];
const ownRow = o => reelRow({ status: 'queued', topic: 'Alam mo ba kung bakit bawal magwalis sa gabi?', engine: 'auto',
  language: 'tagalog', length: '30s', script: OWN, own_script: true, hooks: null, hook_index: null, feedback: null, ...o });
const OWN_SLUG = 'alam-mo-ba-kung-bakit-bawal-magwalis-sa-abcdef';

test("own script: Claude writes no script; the owner's lines go straight on to the video with a title, a style and checked voice tags", async () => {
  const store = memoryStore([ownRow({ notes: 'gaya ng https://youtu.be/abc' })]);
  const claude = fakeClaude(writeDraftAt(OWN_SLUG, { title: 'Ang Walis sa Gabi', engine: 'bayan',
    script: [OWN[0], `[lola] "Sino 'yan?"`, OWN[2]] }));
  const listen = fakeListen();
  await runScriptStage(store.rows[0], { store, claude, listen, root });
  const r = store.rows[0];
  assert.equal(r.status, 'approved', r.error);
  assert.equal(r.hook_index, 0);
  assert.deepEqual(r.script, [OWN[0], "[lola] Sino 'yan?", OWN[2]], 'the same words, the tag added, the quote marks out');
  assert.equal(r.engine, 'bayan');
  assert.equal(r.title, 'Ang Walis sa Gabi');
  assert.equal(r.slug, 'ang-walis-sa-gabi-abcdef');
  assert.equal(r.hooks, null, 'no hooks to pick');
  assert.equal(r.own_script, true);
  assert.equal(claude.stages[0], 'script', 'the script stage runs without a shell, as for any draft');
  assert.ok(claude.prompts[0].includes(JSON.stringify(OWN, null, 1)), "the owner's lines are in the prompt");
  assert.match(claude.prompts[0], /do not write, rewrite/);
  assert.equal(listen.urls.length, 0, 'a link is not listened to: there is no story to write');
});

test("own script: a draft that changes the owner's words is not used; the owner's lines are kept as they are", async () => {
  const store = memoryStore([ownRow({ engine: 'stick-figure' })]), logged = [];
  const claude = fakeClaude(writeDraftAt(OWN_SLUG, { title: 'Ang Walis', engine: 'bayan',
    script: [OWN[0], `[lola] "Sino iyan?"`, 'Pero wala si Lola sa bahay noong gabing iyon. Nakakatakot!'] }));
  await runScriptStage(store.rows[0], { store, claude, root, log: (...p) => logged.push(p.join(' ')) });
  const r = store.rows[0];
  assert.equal(r.status, 'approved', r.error);
  assert.deepEqual(r.script, [OWN[0], "Sino 'yan?", OWN[2]]);
  assert.equal(r.engine, 'stick-figure', "the owner's own style stands");
  assert.match(logged.join('\n'), /the draft changed the owner's words, so their lines are kept/);
});

test('own script: the next tick makes the video, with no stop for approval', async () => {
  const store = memoryStore([ownRow()]);
  const claude = fakeClaude(prompt => {
    if (prompt.includes('<owner_script>')) return writeDraftAt(OWN_SLUG, { title: 'Alamat ng Pinya', engine: 'stick-figure' })();
    writeRender()();
  });
  const deps = { store, claude, media: fakeMedia(), root };
  assert.equal(await tick(deps), 'script');
  assert.equal(store.rows[0].status, 'approved');
  assert.equal(await tick(deps), 'render');
  const r = store.rows[0];
  assert.equal(r.status, 'done', r.error);
  assert.deepEqual(claude.stages, ['script', 'render']);
  assert.match(claude.prompts[1], /Own script: the owner wrote these lines themselves/);
  assert.ok(claude.prompts[1].includes(JSON.stringify([OWN[0], "Sino 'yan?", OWN[2]], null, 1)), 'the video gets the lines word for word');
});

test('own script: a long one is never refused for its number of lines, whatever its length says', async () => {
  const many = Array.from({ length: 300 }, (_, i) => `Linya ${i + 1}.`);
  const store = memoryStore([ownRow({ script: many, length: '30s', engine: 'bayan' })]);
  await runScriptStage(store.rows[0], { store, claude: fakeClaude(writeDraftAt(OWN_SLUG, { title: 'Alamat ng Pinya' })), root });
  assert.equal(store.rows[0].status, 'approved', store.rows[0].error);
  assert.equal(store.rows[0].script.length, 300);
});

test('own script: a very long one goes to Claude in parts, joined with every word, and the video copies it from a file', async () => {
  const many = Array.from({ length: 6000 }, (_, i) => (i % 100 === 50 ? `"Sino ka, numero ${i}?"` : `Ito ang linya ${i + 1} ng napakahabang kwento.`));
  const store = memoryStore([ownRow({ script: many, length: '30s', notes: `UNA ${'gusto ko nito '.repeat(20_000)}HULI` })]);
  const claude = fakeClaude(prompt => {
    if (!prompt.includes('<owner_script>')) return writeRender()();
    const lines = JSON.parse(prompt.split('<owner_script>')[1].split('</owner_script>')[0]);
    writeDraftAt(OWN_SLUG, { title: 'Alamat ng Pinya', engine: 'bayan', script: lines.map(l => (l.startsWith('"') ? `[lola|scared] ${l}` : l)) })();
  });
  const deps = { store, claude, media: fakeMedia(), root };
  assert.equal(await tick(deps), 'script');
  const r = store.rows[0];
  assert.equal(r.status, 'approved', r.error);
  assert.ok(claude.prompts.length > 5);
  assert.ok(claude.prompts.every(p => p.length < 60_000), 'no prompt is too long');
  assert.match(claude.prompts[1], /part 2.*same voice for the same person:\n\[lola\|scared\]/s);
  assert.doesNotMatch(claude.prompts[1], /"title": "<|"request"/);
  assert.deepEqual(r.script, many.map(l => (l.startsWith('"') ? `[lola|scared] ${l.replaceAll('"', '')}` : l)));
  const notes = readFileSync(join(root, 'reels', '_texts', ID, 'notes.txt'), 'utf8');
  assert.equal(notes.replace(/\n/g, ''), r.notes, 'all of the notes');
  assert.ok(notes.split('\n').every(l => l.length <= 801));
  assert.equal(await tick(deps), 'render');
  const video = claude.prompts.at(-1);
  assert.ok(video.length < 60_000);
  assert.match(video, /script\.json is the file reels\/_texts\/.*copy it with `cp`/);
  assert.deepEqual(JSON.parse(readFileSync(join(root, 'reels', '_texts', ID, 'script.json'), 'utf8')), r.script);
  assert.equal(r.status, 'done', r.error);
});

test('a very long topic, song, feedback and last script reach Claude whole, in files', async () => {
  const long = 'isang mahabang salaysay '.repeat(50_000);
  const store = memoryStore([reelRow({ topic: long, feedback: long, script: Array(3000).fill('Lumang linya.'), status: 'revise' })]);
  const claude = fakeClaude();
  await runScriptStage(store.rows[0], { store, claude, root });
  assert.ok(claude.prompts[0].length < 60_000);
  for (const f of ['topic.txt', 'feedback.txt', 'script.json']) assert.ok(claude.prompts[0].includes(`reels/_texts/${ID}/${f}`), f);
  assert.equal(readFileSync(join(root, 'reels', '_texts', ID, 'topic.txt'), 'utf8').replace(/\n/g, ''), long);
  assert.equal(store.rows[0].topic, long, 'the reel keeps its own text');
});

test('own script: no draft, a Claude error or no lines at all fails the reel with the reason, and the lines stay', async () => {
  for (const [claude, script, reason] of [[fakeClaude(), OWN, /did not write/], [fakeClaude(writeDraftAt(OWN_SLUG, {}), { code: 1 }), OWN, /exited with code 1/],
    [fakeClaude(), [], /own script: the reel has no lines/], [fakeClaude(writeDraftAt(OWN_SLUG, { error: 'Hindi kwento.' })), OWN, /draft: Hindi kwento\./]]) {
    const store = memoryStore([ownRow({ script })]);
    await runScriptStage(store.rows[0], { store, claude, root });
    assert.equal(store.rows[0].status, 'failed');
    assert.match(store.rows[0].error, reason);
    assert.deepEqual(store.rows[0].script, script, "the owner's lines are never lost");
    assert.equal(store.rows[0].hook_index, null, 'not readied, so a retry readies it again (web/lib/reel.ts retryStatus)');
  }
});

test('own script that only asks for a story to be written: Claude writes it from the request, for the owner to approve', async () => {
  const request = ['Sumulat ng isang maikling kwento na may usapan sa pagitan ng isang doktor at isang batang mausisa.',
    'Ipaliwanag ang papel ng bone marrow.'];
  const store = memoryStore([ownRow({ topic: request[0], script: request, length: '60s', notes: 'Masaya', feedback: 'Gawing nakakatawa.',
    status: 'revise' })]);
  const slug = 'sumulat-ng-isang-maikling-kwento-na-may-abcdef';
  const claude = fakeClaude(prompt => (prompt.includes('<owner_script>')
    ? writeDraftAt(slug, { request: true })()
    : writeDraftAt(slug, { hooks: ['h1', 'h2', 'h3'], script: LINES, title: 'Saan Galing ang Dugo?', engine: 'stick-figure' })()));
  const logged = [];
  await runScriptStage(store.rows[0], { store, claude, root, log: (...p) => logged.push(p.join(' ')) });
  const r = store.rows[0];
  assert.equal(r.status, 'script_ready', r.error);
  assert.equal(r.own_script, false, "Claude's script from now on: the video isn't told the owner wrote it");
  assert.deepEqual(r.script, LINES);
  assert.deepEqual(r.hooks, ['h1', 'h2', 'h3']);
  assert.equal(r.title, 'Saan Galing ang Dugo?');
  assert.equal(r.engine, 'stick-figure');
  assert.equal(r.length, 'short', "its length was counted from the request's words, so it is the form's default");
  assert.equal(r.feedback, null);
  assert.equal(claude.prompts.length, 2);
  const written = claude.prompts[1];
  assert.match(written, /Topic or prompt: Sumulat ng isang maikling kwento.*\nIpaliwanag ang papel ng bone marrow\./s, 'the whole request is the topic');
  assert.match(written, /Owner's notes: Masaya\nGawing nakakatawa\./, 'the feedback is kept as a note');
  assert.doesNotMatch(written, /The last script was/, 'the request was never a script');
  assert.match(written, /70 to 90 words/);
  assert.match(logged.join('\n'), /only asks for a story to be written/);
});

test("own script with the owner's feedback: the words it asked for change, and the feedback reaches the video, then is cleared", async () => {
  const store = memoryStore([ownRow({ status: 'revise', engine: 'bayan', feedback: 'Gawing "Inay" ang "Lola".', hook_index: 0 })]);
  const claude = fakeClaude(prompt => {
    if (prompt.includes('<owner_script>')) {
      return writeDraftAt(OWN_SLUG, { title: 'Alamat ng Pinya', script: [OWN[0], `"Sino 'yan?"`, 'Pero wala si Inay sa bahay noong gabing iyon.'] })();
    }
    writeRender()();
  });
  const deps = { store, claude, media: fakeMedia(), root };
  assert.equal(await tick(deps), 'script');
  assert.equal(store.rows[0].status, 'approved', store.rows[0].error);
  assert.equal(store.rows[0].script[2], 'Pero wala si Inay sa bahay noong gabing iyon.');
  assert.equal(store.rows[0].feedback, 'Gawing "Inay" ang "Lola".', 'kept for the video');
  assert.equal(await tick(deps), 'render');
  assert.match(claude.prompts[1], /Owner's feedback on this reel: Gawing "Inay" ang "Lola"\./);
  assert.equal(store.rows[0].status, 'done', store.rows[0].error);
  assert.equal(store.rows[0].feedback, null);
});

// --- The PC's video folder and the cloud's budget (lib/pcfolder.mjs, lib/room.mjs) ---

const GOOD_MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(300, 3)]);
const renderMp4 = () => {
  writeRender()();
  writeFileSync(join(root, 'reels', 'alamat-ng-pinya-abcdef', 'alamat-ng-pinya-abcdef.mp4'), GOOD_MP4);
};
const OTHER = 'ffffffff-3456-7890-abcd-ef1234567890';
// Another finished reel whose video is in the cloud, downloaded, with its copy on the PC (or not).
function other(store, { pc = true, bytes = 400 } = {}) {
  store.rows.push({ id: OTHER, created_at: '2026-12-01T00:00:00Z', status: 'done', slug: 'other-ffffff', downloaded_at: '2026-12-09T00:00:00Z',
    video_removed_at: null, restore_requested_at: null });
  store.objects.set(`${OTHER}/reel.mp4`, Buffer.alloc(bytes, 9));
  if (pc) {
    mkdirSync(join(root, 'reels', 'other-ffffff'), { recursive: true });
    writeFileSync(join(root, 'reels', 'other-ffffff', 'upload.mp4'), GOOD_MP4);
  }
}

test('render stage: the finished video is copied to the PC folder at full quality, and the row says which file', async () => {
  const videoDir = join(root, 'Desktop', 'Kwentong Bayan Videos');
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES, title: 'Alamat ng Pinya',
    created_at: '2026-12-09T20:00:00Z' })]);
  const lines = [];
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(renderMp4), media: fakeMedia(), root, videoDir, log: l => lines.push(l) });
  const r = store.rows[0];
  assert.equal(r.status, 'done', r.error);
  assert.equal(r.pc_file, '2026-12-10 Alamat ng Pinya.mp4');
  assert.deepEqual(readFileSync(join(videoDir, r.pc_file)), GOOD_MP4);
  assert.ok(existsSync(join(videoDir, '2026-12-10 Alamat ng Pinya - caption.txt')));
  assert.match(readFileSync(join(videoDir, '2026-12-10 Alamat ng Pinya - caption.txt'), 'utf8'), /^Alam mo ba ang kwento\?/);
  assert.ok(existsSync(join(root, 'reels', 'alamat-ng-pinya-abcdef', 'alamat-ng-pinya-abcdef.mp4')), 'reels/<slug>/ keeps it');
  assert.ok(r.uploaded_at, 'a fresh drop in the cloud');
  assert.deepEqual([r.video_removed_at, r.downloaded_at, r.restore_error], [null, null, null]);
});

test('render stage: a copy to the PC folder that fails is logged and the reel is still done; the hourly pass tries again', async () => {
  writeFileSync(join(root, 'blocked'), 'a file where the folder should be');
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  const lines = [];
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(renderMp4), media: fakeMedia(), root, videoDir: join(root, 'blocked', 'v'),
    log: l => lines.push(l) });
  assert.equal(store.rows[0].status, 'done', store.rows[0].error);
  assert.equal(store.rows[0].pc_file, undefined);
  assert.match(lines.join('\n'), /pc folder: alamat-ng-pinya-abcdef: /);
});

test('render stage: room is made for the new video by taking out an older one that the PC has', async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  other(store);
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(renderMp4), media: fakeMedia(), root, budget: 500 });
  assert.equal(store.rows[0].status, 'done', store.rows[0].error);
  assert.ok(store.objects.has(`${ID}/reel.mp4`));
  assert.ok(store.rows[1].video_removed_at, 'the older video made room');
  assert.equal(store.objects.has(`${OTHER}/reel.mp4`), false);
});

test("render stage: a video that can't fit is done all the same, on the PC only, and its page says why", async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  other(store, { pc: false });                                                // can't go: no copy on this PC
  const lines = [];
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(renderMp4), media: fakeMedia(), root, budget: 500, log: l => lines.push(l) });
  const r = store.rows[0];
  assert.equal(r.status, 'done', r.error);
  assert.ok(r.video_removed_at, 'only on the PC');
  assert.equal(r.uploaded_at, null);
  assert.match(r.restore_error, /^Hindi inilagay sa cloud ang video: puno na ang cloud .* “Kunin mula sa PC”/);
  assert.equal(store.objects.has(`${ID}/reel.mp4`), false);
  assert.ok(store.objects.has(`${ID}/thumbnail.jpg`) && store.objects.has(`${ID}/post.md`), 'the thumbnail and post kit still go up');
  assert.ok(store.objects.has(`${OTHER}/reel.mp4`), 'never one without a PC copy');
  assert.match(lines.join('\n'), /stays on the PC only/);
});

test('render stage: the cloud refusing the video for space frees room and tries once more, without the network retries', async () => {
  const store = memoryStore([reelRow({ status: 'rendering', slug: 'alamat-ng-pinya-abcdef', script: LINES })]);
  other(store);
  const upload = store.upload;
  let refusals = 0;
  store.upload = async (path, ...a) => {
    if (path.endsWith('/reel.mp4') && refusals++ === 0) throw Object.assign(new Error(`upload ${path}: exceed_storage_size_quota`), { status: 413 });
    return upload(path, ...a);
  };
  await runRenderStage(store.rows[0], { store, claude: fakeClaude(renderMp4), media: fakeMedia(), root, retryMs: [0, 0, 0], log: () => {} });
  assert.equal(store.rows[0].status, 'done', store.rows[0].error);
  assert.equal(refusals, 2, 'one refusal, one more try');
  assert.ok(store.rows[1].video_removed_at);
  assert.ok(store.objects.has(`${ID}/reel.mp4`));
  assert.equal(store.rows[0].video_removed_at, null);
});
