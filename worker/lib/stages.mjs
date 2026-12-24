// The two jobs the worker does for a reel: write the script, then (once the owner approves it) make the video.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { slugFor, validateDraft, validateOwnDraft, validatePost, scriptPrompt, ownScriptPrompt, ownLines, fromRequest, renderPrompt, linkIn, lengthOf, LONG_TEXT, inFile, scriptParts, needsDraft, castOf, earlierKept } from './reel.mjs';
import { renderStep, later } from './progress.mjs';
import { lastEvening, reportDue, reportPrompt, validateReport } from './report.mjs';
import { compactPage, statsDue } from './stats.mjs';
import { isOutOfSpace, putVideo, withRoom } from './room.mjs';
import { exportNew } from './pcfolder.mjs';

const SLUG = /^[a-z0-9][a-z0-9-]*$/;     // reels/<slug> is deleted and recreated, so it must stay inside reels/
// How long Claude may take to make a short reel; a longer reel gets more in proportion (lengthOf(reel).scale). A painted
// reel (pinta) gets three times as long: its pictures are painted, and its people brought to life, on the PC first. A
// 16:9 one gets half as much again: its frames are drawn at 1920x1080, which takes about twice as long a frame.
// A timer longer than MAX_TIMER_MS (about 24.8 days) fires at once in Node, which would stop Claude as it starts: a
// typed length past about 6.2 hours would reach it, so every time is capped there.
const MAX_TIMER_MS = 2_147_483_647;
const RENDER_MS = 3_600_000;
const renderMs = reel => Math.min(MAX_TIMER_MS, RENDER_MS * lengthOf(reel).scale * (reel.engine === 'pinta' ? 3 : 1) * (reel.ratio === '16:9' ? 1.5 : 1));
// How long Claude may take to write a script: an hour, plenty for one up to 5 minutes (scale 8); a longer reel's script
// gets more in proportion, so a long one isn't cut off halfway.
const SCRIPT_MS = 3_600_000;
const scriptMs = reel => Math.min(MAX_TIMER_MS, SCRIPT_MS * Math.max(1, lengthOf(reel).scale / 8));

// A result is saved again after a short wait if the network drops: a reel must never stay "in progress" because
// the one write that ends it was lost. Tests pass retryMs: [0, 0, 0]. An upload (`upload`) the cloud refused for
// space is not tried again here: lib/room.mjs frees space first.
const RETRY_MS = [2_000, 10_000, 30_000, 60_000];
async function retrying(deps, write, { upload = false } = {}) {
  const waits = deps.retryMs ?? RETRY_MS;
  for (let i = 0; ; i++) {
    try {
      return await write();
    } catch (e) {
      if (i >= waits.length || (upload && isOutOfSpace(e))) throw e;
      await new Promise(r => setTimeout(r, waits[i]));
    }
  }
}
const save = (deps, id, fields) => retrying(deps, () => deps.store.update(id, fields));

// Saves the step a video has reached, for the website's progress bar: in order, one try each, errors only logged, so
// progress never holds up or fails a render. done() waits for the saves already sent, so none lands after the result.
// `at` is the last step reached (null before the video starts).
function progress(deps, id) {
  let chain = Promise.resolve(), at = null;
  const mark = step => {
    at = step;
    chain = chain.then(() => deps.store.update(id, { step })).catch(e => {
      try { deps.log?.('progress:', e?.message ?? String(e)); } catch { /* a log that can't be written must not stop the video */ }
    });
  };
  return { mark, reach: step => { if (later(at, step)) mark(step); }, done: () => chain, get at() { return at; } };
}

const failure = (e, output) => (output ? `${e.message}\n\n--- last output from Claude ---\n${output.slice(-2000)}` : e.message);

function readJson(file, what) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw new Error(`${what} is missing or is not valid JSON`);
  }
}

// What is said in the video the owner linked (deps.listen: voice/transcribe.py), or null when the link has no video
// (an article, say): Claude reads that page itself, as before links were listened to. Kept on the PC in
// reels/_sources, so a rewrite reuses it instead of downloading and listening again; a kept file that is damaged, or is
// for another link, is listened to again.
function kept(file, url) {
  try {
    const heard = JSON.parse(readFileSync(file, 'utf8'));
    return heard?.url === url && typeof heard.text === 'string' ? heard : null;
  } catch {
    return null;
  }
}

async function heardFrom(url, reel, { listen, root, log }) {
  const file = join(root, 'reels', '_sources', `${reel.id}.json`);
  const before = kept(file, url);
  if (before) return before;
  log?.(`listening to ${url}`);
  let heard;
  try {
    heard = await listen(url);
  } catch (e) {
    throw new Error(`link: couldn't get the story from ${url}: ${e.message}. To retell it anyway, make a new reel without the link and paste the story in its notes.`);
  }
  if (!heard) {
    log?.(`no video at ${url}: Claude reads the page instead`);
    return null;
  }
  heard = { ...heard, url };
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, JSON.stringify(heard));
  renameSync(`${file}.tmp`, file);                    // never a half-written file, even if the PC goes off
  return heard;
}

// The reel as a prompt gets it: a text too long to sit in a prompt is put in a file under reels/_texts, and the prompt
// points Claude to it (reel.mjs inFile), so nothing is cut however long the owner writes. The Read tool pages by lines,
// so long lines are wrapped at spaces there. The reel itself, and what is saved, keep the whole text.
const wrapped = text => text.split('\n').flatMap(l => l.match(/.{1,800}(?:\s|$)|.{1,800}/gsu) ?? ['']).join('\n');
function longTexts(reel, deps, earlier = []) {
  const told = { ...reel };
  const put = (name, text) => {
    const rel = `reels/_texts/${reel.id}/${name}`;
    mkdirSync(dirname(join(deps.root, rel)), { recursive: true });
    writeFileSync(join(deps.root, rel), text);
    return rel;
  };
  for (const field of ['topic', 'notes', 'feedback', 'voice', 'kanta']) {
    if (reel[field]?.length > LONG_TEXT) told[field] = inFile(reel[field], put(`${field}.txt`, wrapped(reel[field])));
  }
  const script = JSON.stringify(reel.script ?? [], null, 1);
  if (script.length > LONG_TEXT) told.scriptFile = put('script.json', script);
  const before = JSON.stringify(earlierKept(earlier), null, 1);
  if (before.length > 4 * LONG_TEXT) told.earlierFile = put('earlier.json', before);
  return told;
}

// Runs Claude on a draft prompt and reads the JSON it writes to `rel`. Claude's output is kept in `run.output` for the
// failure message.
async function draftFrom(prompt, rel, reel, deps, run) {
  rmSync(join(deps.root, rel), { force: true });       // never mistake an old draft for this run's
  const res = await deps.claude(prompt, { stage: 'script', timeoutMs: scriptMs(reel) });
  run.output = res.output ?? '';
  if (res.code !== 0) throw new Error(`Claude exited with code ${res.code}`);
  if (!existsSync(join(deps.root, rel))) throw new Error(`draft: Claude did not write ${rel}`);
  return readJson(join(deps.root, rel), `draft: ${rel}`);
}

// Every episode after the first keeps the story's name; the folder is named after the story (and the episode). It
// doesn't exist yet: the video step creates it.
function named(reel, draft, slug) {
  const title = reel.episode > 1 && reel.title ? reel.title : draft.title;
  return { title, slug: title ? slugFor(reel.episode ? `ep${reel.episode} ${title}` : title, reel.id) : slug };
}

export async function runScriptStage(reel, deps) {
  const slug = reel.slug || slugFor(reel.topic, reel.id);
  const run = { output: '' };
  try {
    if (!SLUG.test(slug)) throw new Error(`draft: unusable reel name "${slug}"`);
    const rel = `reels/_drafts/${slug}.json`;
    await (reel.own_script ? readyOwnScript : writeScript)(reel, slug, rel, deps, run);
  } catch (e) {
    await save(deps, reel.id, { status: 'failed', slug, error: failure(e, run.output) });
  }
}

// Claude writes the script, and the owner approves it on the website. `fields` are saved with it.
async function writeScript(reel, slug, rel, deps, run, fields = {}) {
  const link = linkIn(`${reel.topic}\n${reel.notes ?? ''}`);
  const source = link ? await heardFrom(link, reel, deps) : null;
  // Only advice for Claude: a hiccup reading them doesn't stop the script.
  const past = await deps.store.pastStories(reel.id, reel.series).catch(e => { deps.log?.('past stories:', e.message); return []; });
  // A later episode can't be written without the ones before it, so failing to read them fails the reel.
  const earlier = reel.series && reel.episode > 1 ? await deps.store.episodes(reel.series, reel.episode) : [];
  const json = await draftFrom(scriptPrompt(longTexts({ ...reel, slug }, deps, earlier), rel, source, past, earlier), rel, reel, deps, run);
  const draft = validateDraft(json, { auto: reel.engine === 'auto', length: reel.length });
  const { hooks, script, engine } = draft;
  const name = named(reel, draft, slug);
  await save(deps, reel.id, { status: 'script_ready', slug: name.slug, hooks, script, hook_index: 0, feedback: null, error: null,
    ...(engine && { engine }), ...(name.title && { title: name.title }), ...fields });
}

// The owner's own script: nothing is written and nothing waits for approval, since the owner said to just make the
// story. Claude only names it, picks the style if the owner left it to Claude, and may give quoted lines their
// character's voice; validateOwnDraft checks in code that the words are the owner's. The reel then goes straight on to
// the video (approved, the first line as its hook). Feedback, if the owner sent any, stays for the video step.
// A Script box that only asks for a story to be written ("Sumulat ng isang kwento tungkol sa …") has nothing to read
// aloud: the story is written from it like a topic (fromRequest) and is Claude's script from then on.
async function readyOwnScript(reel, slug, rel, deps, run) {
  const own = ownLines(reel.script);
  // A long script goes to Claude in parts, each checked against its own lines, and the parts are joined again.
  const told = longTexts({ ...reel, slug }, deps);
  const [start, ...rest] = scriptParts(own), parts = rest.length + 1;
  const json = await draftFrom(ownScriptPrompt(told, rel, { lines: start, parts }), rel, reel, deps, run);
  if (json?.request === true) {
    deps.log?.(`own script ${reel.id}: it only asks for a story to be written, so the story is written from it`);
    const asked = fromRequest(reel);
    return writeScript(asked, slug, rel, deps, run, { own_script: false, length: asked.length });
  }
  const rules = { voices: reel.language !== 'english', feedback: !!reel.feedback?.trim() };
  const draft = validateOwnDraft(json, start, { auto: reel.engine === 'auto', ...rules });
  for (const [i, lines] of rest.entries()) {
    const next = needsDraft(reel, lines)
      ? await draftFrom(ownScriptPrompt(told, rel, { lines, part: i + 2, parts, cast: castOf(draft.script) }), rel, reel, deps, run) : {};
    const done = validateOwnDraft(next, lines, rules);
    for (const line of done.script) draft.script.push(line);
    draft.changed ||= done.changed;
  }
  if (draft.changed && !reel.feedback?.trim()) deps.log?.(`own script ${reel.id}: the draft changed the owner's words, so their lines are kept as they are`);
  const name = named(reel, draft, slug);
  await save(deps, reel.id, { status: 'approved', slug: name.slug, script: draft.script, hook_index: 0, error: null,
    ...(draft.engine && { engine: draft.engine }), ...(name.title && { title: name.title }) });
}

export async function runRenderStage(reel, deps) {
  const { store, claude, media, root } = deps;
  const steps = progress(deps, reel.id);
  let output = '', dir = null;
  // The step a failed video stopped on: the last one saved, or what the folder shows now if that is further (the folder
  // is read only every 10 s while Claude works). None if the video never started.
  const stoppedAt = () => {
    const shown = steps.at && dir ? renderStep(dir, reel.slug) : null;
    return later(steps.at, shown) ? shown : steps.at;
  };
  try {
    if (!reel.slug || !SLUG.test(reel.slug) || !Array.isArray(reel.script)) throw new Error('render: this reel has no approved script');
    const rel = `reels/${reel.slug}`;
    dir = join(root, rel);
    rmSync(dir, { recursive: true, force: true });     // a retry starts from a clean folder
    steps.mark('voice');
    const watch = setInterval(() => steps.reach(renderStep(dir, reel.slug)), deps.progressMs ?? 10_000);
    let res;
    try {
      // the prompt says how long the job has, so the check-and-fix rounds stop in time for the reel to ship
      const ms = renderMs(reel);
      res = await claude(renderPrompt(longTexts(reel, deps), rel, { minutes: Math.floor(ms / 60_000) }), { stage: 'render', timeoutMs: ms });
    } finally {
      clearInterval(watch);
    }
    output = res.output ?? '';
    const stopped = join(dir, 'FAILED.txt');
    if (existsSync(stopped)) throw new Error(`Claude stopped: ${readFileSync(stopped, 'utf8').trim()}`);
    if (res.code !== 0) throw new Error(`Claude exited with code ${res.code}`);
    const video = join(dir, `${reel.slug}.mp4`), postMd = join(dir, 'post.md');
    if (!existsSync(video)) throw new Error(`render: no video at ${rel}/${reel.slug}.mp4`);
    if (!existsSync(postMd)) throw new Error(`render: no post kit at ${rel}/post.md`);
    const { cover_time, ...post } = validatePost(readJson(join(dir, 'post.json'), `post: ${rel}/post.json`));

    steps.mark('upload');
    if (reel.ratio === '16:9') await checkWide(media, video);
    const ratio = reframed(reel);
    const tall = ratio ? join(dir, `${reel.slug}-9x16.mp4`) : video;
    if (ratio) await reframe(media, video, tall, ratio);
    const seconds = await media.duration(video);
    const upload = join(dir, 'upload.mp4'), cover = join(dir, 'cover.jpg'), thumb = join(dir, 'thumbnail.jpg');
    await media.compress(video, upload);
    // The thumbnail is drawn on a frame of the video, 9:16 or 16:9 (brand/thumbnail.html); a 4:5 one is cut like the video.
    await media.still(tall, Math.min(cover_time, Math.max(0, seconds - 0.1)), cover);
    const drawn = ratio ? join(dir, 'thumbnail-9x16.jpg') : thumb;
    await media.thumbnail(cover, post.thumbnail_text, drawn, await thumbnailLook(deps));
    if (ratio) await media.reframe(drawn, thumb, ratio);
    // A dropped connection is tried again rather than failing hours of work; a long video goes up in pieces. The video
    // goes up within the cloud's budget (lib/room.mjs): when it can't fit, the reel is still done, its video on the PC
    // only, and its page says why.
    const retry = write => retrying(deps, write, { upload: true });
    const put = await putVideo(deps, reel.id, upload, { retry });
    await withRoom(deps, reel.id, 1e6, () => retry(() => store.upload(`${reel.id}/thumbnail.jpg`, thumb, 'image/jpeg')));
    await withRoom(deps, reel.id, 1e6, () => retry(() => store.upload(`${reel.id}/post.md`, postMd, 'text/markdown; charset=utf-8')));
    // The PC's own copy, in the Desktop folder (lib/pcfolder.mjs). One that fails is tried again by the hourly pass.
    const pcFile = await exportNew(deps, { ...reel, post });
    await steps.done();
    const now = new Date().toISOString();
    // Feedback is done with once the video that answers it is made (an owner's script keeps it until then). The video
    // is a fresh drop in the cloud: not downloaded yet.
    await save(deps, reel.id, { status: 'done', step: null, failed_step: null, duration: seconds, post, error: null, feedback: null,
      downloaded_at: null, restore_requested_at: null, uploaded_at: put.ok ? now : null, video_removed_at: put.ok ? null : now,
      restore_error: put.ok ? null : put.why, ...(pcFile && { pc_file: pcFile }) });
  } catch (e) {
    await steps.done();
    // step is cleared with the failure (and the database clears its times), so the step it stopped on is kept in
    // failed_step for the reel page (web/lib/reel.ts failedStep).
    await save(deps, reel.id, { status: 'failed', step: null, failed_step: stoppedAt(), error: failure(e, output) });
  }
}

// The frame the owner picked for the reel (reels.ratio, web/lib/reel.ts RATIOS) when the engines don't draw it: 4:5 is
// cut from the finished 9:16 video and its thumbnail here (media.mjs reframe). null for 9:16 and 16:9, which are drawn
// in their own frame, for a reel from before the choice, and for anything else.
const reframed = reel => (reel.ratio === '4:5' ? reel.ratio : null);

// A 16:9 reel must have been drawn 16:9, at 1920x1080 or more: a tall video is never put inside a wide frame.
async function checkWide(media, video) {
  const [w, h] = await media.frameSize(video);
  if (w * 9 !== h * 16 || w < 1920) throw new Error(`render: this reel is for YouTube (16:9), but its video came out ${w}x${h}, not 1920x1080`);
}

// The 9:16 video Claude made is kept as <slug>-9x16.mp4, and <slug>.mp4, the reel's video everywhere after this (the
// upload, the PC's copy, "Kunin mula sa PC"), becomes the picked frame. It is made beside it first, so a half-made file
// never has the finished name. A retry starts from an empty folder, so this runs once on Claude's video.
async function reframe(media, video, tall, ratio) {
  const part = video.replace(/\.mp4$/, `.${ratio.replace(':', 'x')}.mp4`);
  await media.reframe(video, part, ratio);
  renameSync(video, tall);
  renameSync(part, video);
}

// The owner's thumbnail look, from the Settings page (null: the default). One that can't be read (the network, or a
// database without the columns yet) gives the default look: it never fails hours of work.
async function thumbnailLook(deps) {
  try {
    return (await retrying(deps, () => deps.store.thumbnailLook())) ?? null;
  } catch (e) {
    deps.log?.(`thumbnail look: ${e.message}; the default look is used`);
    return null;
  }
}

// The nightly page report (lib/report.mjs): read the page (deps.readPage, lib/facebook.mjs), have Claude compare the
// reels and pick the niche and the next stories, and save it for the website to pop up. A page that can't be read is
// saved as that day's report with the reason, so the owner sees what to fix; so is a report Claude couldn't write.
export async function runReportStage(deps, now = Date.now()) {
  const { store, claude, root } = deps;
  const { date } = lastEvening(now);
  const rel = `reels/_reports/${date}.json`, file = join(root, rel);
  let output = '';
  let data = null;
  try {
    const previous = await store.latestReport();
    const fb = await deps.readPage();
    await saveStats(deps, fb);
    const ours = await store.studioReels();
    data = { page: fb, ours };
    mkdirSync(dirname(file), { recursive: true });
    rmSync(file, { force: true });
    const last = previous && { niche: previous.niche, suggestions: previous.suggestions, followers: previous.followers };
    const res = await claude(reportPrompt({ date, now, page: fb, ours, previous: last }, rel), { stage: 'report' });
    output = res.output ?? '';
    if (res.code !== 0) throw new Error(`Claude exited with code ${res.code}`);
    if (!existsSync(file)) throw new Error(`report: Claude did not write ${rel}`);
    const { niche, plan, summary, suggestions } = validateReport(readJson(file, `report: ${rel}`));
    await retrying(deps, () => store.saveReport({ for_date: date, followers: fb.page.followers, niche, plan, body: summary,
      suggestions, data, error: null }));
  } catch (e) {
    deps.log?.('report:', e.message);
    await retrying(deps, () => store.saveReport({ for_date: date, followers: data?.page?.page?.followers ?? null,
      niche: null, plan: null, body: null, suggestions: null, data, error: failure(e, output) }));
  }
}

// A snapshot for the dashboard, written once: losing one is not worth failing the report or holding up a reel over
// retries, since the next comes within the hour.
async function saveStats(deps, fb) {
  try {
    await deps.store.saveStats(compactPage(fb, await deps.store.latestStats()));
  } catch (e) {
    deps.log?.('page stats:', e.message);
  }
}

// The hourly snapshot. A failed read is tried again 10 minutes later (deps.statsTriedAt, stats.mjs statsDue), not on
// every 15-second tick.
export async function runStatsStage(deps, now = Date.now()) {
  deps.statsTriedAt = now;
  let fb;
  try {
    fb = await deps.readPage();
  } catch (e) {
    deps.log?.('page stats:', e.message);
    return;
  }
  await saveStats(deps, fb);
}

// One pass of the worker: say the PC is on, put back any reel a lost save left mid-job (this is the only worker on
// the PC, see lock.mjs, and it is between jobs, so nothing is really in progress), then take a script job, else a
// render job, else write the page report if it is due, else save the page's hourly numbers (both only when the page
// is connected: deps.readPage).
export async function tick(deps) {
  await deps.store.heartbeat();
  await deps.store.recover();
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
  const now = deps.now?.() ?? Date.now();
  if (deps.readPage && reportDue(now, (await deps.store.latestReport())?.created_at)) {
    await runReportStage(deps, now);
    return 'report';
  }
  if (deps.readPage && statsDue(now, await deps.store.latestStatsAt(), deps.statsTriedAt)) {
    await runStatsStage(deps, now);
    return 'stats';
  }
  return 'idle';
}
