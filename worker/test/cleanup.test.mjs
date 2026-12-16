import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DEFAULT_KEEP_DAYS, NO_COPY, cleanupDue, keepDays, localVideo, looksLikeMp4, runChores, runCleanup, runRestores,
  videosToRemove } from '../lib/cleanup.mjs';
import { cloudGuard } from '../lib/room.mjs';
import { fakeMedia } from './fakes.mjs';
import { cloudStore, fakeSender, phone } from './fakes-cloud.mjs';

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-16T12:00:00Z');
const daysAgo = d => new Date(NOW - d * DAY).toISOString();
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const reel = (n, o = {}) => ({ id: id(n), created_at: daysAgo(30), topic: `Reel ${n}`, status: 'done', slug: `reel-${n}`,
  downloaded_at: null, video_removed_at: null, restore_requested_at: null, restore_error: null, ...o });
// An mp4 as ffmpeg writes it: a size, then "ftyp".
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(200, 7)]);
let root;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'kb-cleanup-')); });

// A reel's files in the bucket: the video whole, or in pieces with their list, and always the thumbnail and post kit.
function bucket(store, n, { pieces = false } = {}) {
  const put = (name, bytes = 'x') => store.objects.set(`${id(n)}/${name}`, Buffer.from(bytes));
  if (pieces) ['reel.mp4.000', 'reel.mp4.001', 'reel.mp4.json'].forEach(f => put(f));
  else put('reel.mp4');
  put('thumbnail.jpg');
  put('post.md');
}
// The PC's finished copy of reel n, so the cleanup may take its video out of the cloud.
const onPc = (...ns) => ns.forEach(n => { const d = join(root, 'reels', `reel-${n}`); mkdirSync(d, { recursive: true }); writeFileSync(join(d, 'upload.mp4'), MP4); });
const names = (store, n) => [...store.objects.keys()].filter(k => k.startsWith(`${id(n)}/`)).map(k => k.slice(37)).sort();

test('which videos go: downloaded at least N days ago, still in the cloud, not being put back', () => {
  const reels = [
    reel(1, { downloaded_at: daysAgo(8) }),                                   // goes
    reel(2, { downloaded_at: daysAgo(7) }),                                   // exactly 7 days: goes
    reel(3, { downloaded_at: daysAgo(6.9) }),                                 // not yet
    reel(4),                                                                  // never downloaded or shared: never
    reel(5, { downloaded_at: daysAgo(40), video_removed_at: daysAgo(33) }),  // already gone: never twice
    reel(6, { downloaded_at: daysAgo(40), restore_requested_at: daysAgo(0) }), // being put back
    reel(7, { downloaded_at: daysAgo(40), status: 'failed' }),
  ];
  assert.deepEqual(videosToRemove(reels, 7, NOW).map(r => r.id), [id(1), id(2)]);
  assert.deepEqual(videosToRemove(reels, 30, NOW).map(r => r.id), []);
  assert.deepEqual(videosToRemove(reels, 3, NOW).map(r => r.id), [id(1), id(2), id(3)]);
  assert.deepEqual(videosToRemove(reels, null, NOW), [], '"huwag burahin" removes nothing');
  assert.deepEqual(videosToRemove(reels, 0, NOW), []);
});

test('the owner\'s days: 1 until they pick, at most 7; the "Huwag burahin" of before is 7', () => {
  assert.equal(DEFAULT_KEEP_DAYS, 1);
  assert.equal(keepDays(undefined), 1);
  assert.equal(keepDays(null), 7);
  assert.equal(keepDays(3), 3);
  assert.equal(keepDays(14), 7, 'a longer choice from before is held to 7');
  assert.equal(keepDays(0), 1);
  assert.equal(cleanupDue(NOW, undefined), true);
  assert.equal(cleanupDue(NOW, NOW - 59 * 60_000), false);
  assert.equal(cleanupDue(NOW, NOW - 60 * 60_000), true);
});

test('cleanup deletes only the video files (whole or in pieces), keeps the thumbnail and post kit, and marks the reel', async () => {
  const store = cloudStore([reel(1, { downloaded_at: daysAgo(9) }), reel(2, { downloaded_at: daysAgo(1.1) }), reel(3, { downloaded_at: daysAgo(0.9) }), reel(4)]);
  bucket(store, 1);
  bucket(store, 2, { pieces: true });
  bucket(store, 3);
  bucket(store, 4);
  onPc(1, 2, 3, 4);
  const deps = { store, root, log: () => {} };
  assert.equal(await runCleanup(deps, NOW), 2);
  assert.deepEqual(names(store, 1), ['post.md', 'thumbnail.jpg']);
  assert.deepEqual(names(store, 2), ['post.md', 'thumbnail.jpg']);
  assert.deepEqual(names(store, 3), ['post.md', 'reel.mp4', 'thumbnail.jpg'], 'downloaded under a day ago: stays');
  assert.deepEqual(names(store, 4), ['post.md', 'reel.mp4', 'thumbnail.jpg'], 'never downloaded: stays');
  const [r1, r2, r3, r4] = store.rows;
  assert.equal(r1.video_removed_at, new Date(NOW).toISOString());
  assert.equal(r2.video_removed_at, new Date(NOW).toISOString());
  assert.equal(r3.video_removed_at, null);
  assert.equal(r4.video_removed_at, null);
  assert.equal(r1.status, 'done', 'the reel itself stays done, with its row');
  assert.equal(deps.cleanedAt, NOW);
});

test('cleanup never removes a video twice', async () => {
  const store = cloudStore([reel(1, { downloaded_at: daysAgo(9) })]);
  bucket(store, 1);
  const removes = [];
  const remove = store.remove;
  store.remove = async paths => { removes.push(paths); return remove(paths); };
  onPc(1);
  await runCleanup({ store, root }, NOW);
  await runCleanup({ store, root }, NOW + 2 * 3_600_000);
  await runCleanup({ store, root }, NOW + 30 * DAY);
  assert.deepEqual(removes, [[`${id(1)}/reel.mp4`]]);
});

test('cleanup follows the owner\'s setting: 3 days; the "Huwag burahin" of before keeps a video 7 days', async () => {
  const three = cloudStore([reel(1, { downloaded_at: daysAgo(4) }), reel(2, { downloaded_at: daysAgo(2) })], { keep: 3 });
  bucket(three, 1);
  bucket(three, 2);
  onPc(1, 2);
  assert.equal(await runCleanup({ store: three, root }, NOW), 1);
  assert.deepEqual(names(three, 2), ['post.md', 'reel.mp4', 'thumbnail.jpg'], '2 days of 3: stays');
  const never = cloudStore([reel(1, { downloaded_at: daysAgo(6) }), reel(2, { downloaded_at: daysAgo(8) })], { keep: null });
  bucket(never, 1);
  bucket(never, 2);
  onPc(1, 2);
  assert.equal(await runCleanup({ store: never, root }, NOW), 1);
  assert.deepEqual(names(never, 1), ['post.md', 'reel.mp4', 'thumbnail.jpg']);
  assert.deepEqual(names(never, 2), ['post.md', 'thumbnail.jpg']);
});

test('the 1-day rule: a downloaded or shared video goes a day later, an hourly pass at most after', async () => {
  const store = cloudStore([reel(1, { downloaded_at: daysAgo(25 / 24) }), reel(2, { downloaded_at: daysAgo(23 / 24) }), reel(3)]);
  [1, 2, 3].forEach(n => bucket(store, n));
  onPc(1, 2, 3);
  const deps = { store, root, log: () => {} };
  assert.equal(await runCleanup(deps, NOW), 1);
  assert.ok(store.rows[0].video_removed_at, '25 hours after: gone');
  assert.equal(store.rows[1].video_removed_at, null, '23 hours after: stays');
  assert.equal(store.rows[2].video_removed_at, null, 'never downloaded: the days rule leaves it (only the budget may take it)');
  assert.equal(await runCleanup(deps, NOW + 3_660_000), 1, 'a pass past the day');
  assert.ok(store.rows[1].video_removed_at);
});

test('files that could not be deleted leave the reel unmarked, so the next pass tries again', async () => {
  const store = cloudStore([reel(1, { downloaded_at: daysAgo(9) })]);
  bucket(store, 1);
  const remove = store.remove;
  store.remove = async () => { throw new Error('storage down'); };
  onPc(1);
  const lines = [];
  assert.equal(await runCleanup({ store, root, log: l => lines.push(l) }, NOW), 0);
  assert.equal(store.rows[0].video_removed_at, null);
  assert.match(lines.join('\n'), /storage down/);
  store.remove = remove;
  assert.equal(await runCleanup({ store, root }, NOW + 3_600_000), 1);
});

test('cleanup keeps a video in the cloud when the PC has no good copy to put it back from', async () => {
  const store = cloudStore([reel(1, { downloaded_at: daysAgo(9) }), reel(2, { downloaded_at: daysAgo(9) }), reel(3, { downloaded_at: daysAgo(9) })]);
  [1, 2, 3].forEach(n => bucket(store, n));
  onPc(3);
  const d2 = join(root, 'reels', 'reel-2');
  mkdirSync(d2, { recursive: true });
  writeFileSync(join(d2, 'upload.mp4'), Buffer.alloc(300));                 // zeroed by a power cut
  const lines = [];
  const deps = { store, root, log: l => lines.push(l) };
  assert.equal(await runCleanup(deps, NOW), 1);
  assert.deepEqual(names(store, 1), ['post.md', 'reel.mp4', 'thumbnail.jpg'], 'no copy on the PC: stays');
  assert.deepEqual(names(store, 2), ['post.md', 'reel.mp4', 'thumbnail.jpg'], 'a zeroed copy is no copy: stays');
  assert.deepEqual(names(store, 3), ['post.md', 'thumbnail.jpg']);
  assert.equal(store.rows[0].video_removed_at, null);
  await runCleanup(deps, NOW + 3_600_000);
  assert.equal(lines.filter(l => l.includes('reel-1')).length, 1, 'said once, not every hour');
  assert.equal(await runCleanup({ store }, NOW), 0, 'no PC folder known: nothing goes');
});

// The PC's copy of a finished reel, where runRenderStage leaves it.
function pcCopy(slug, file, bytes = MP4) {
  const dir = join(root, 'reels', slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, file), bytes);
}
const asked = (n, o = {}) => reel(n, { downloaded_at: daysAgo(20), video_removed_at: daysAgo(12), restore_requested_at: daysAgo(0), ...o });

test('restore: the PC uploads its copy again and clears the request: a fresh drop, gone a day after it is downloaded again', async () => {
  const store = cloudStore([asked(1)]);
  pcCopy('reel-1', 'upload.mp4');
  const media = fakeMedia();
  assert.equal(await runRestores({ store, media, root }), 1);
  assert.deepEqual(store.objects.get(`${id(1)}/reel.mp4`), MP4);
  assert.equal(media.calls.length, 0, 'upload.mp4 is the very file that was uploaded: no new encode');
  const r = store.rows[0];
  assert.deepEqual([r.video_removed_at, r.downloaded_at, r.restore_requested_at, r.restore_error], [null, null, null, null]);
  assert.ok(Date.now() - Date.parse(r.uploaded_at) < 60_000, 'in the cloud since now: the budget counts it as the newest');
  assert.equal(videosToRemove(store.rows, 1, NOW + 365 * DAY).length, 0, 'not removed by the days rule until downloaded again');
  r.downloaded_at = new Date(NOW).toISOString();
  assert.equal(videosToRemove(store.rows, 1, NOW + DAY).length, 1, 'a day after the download');
  assert.equal(await runRestores({ store, media, root }), 0, 'once');
});

test('restore: with only the finished video on the PC, it is made into upload.mp4 first (logo and size)', async () => {
  const store = cloudStore([asked(1)]);
  pcCopy('reel-1', 'reel-1.mp4');
  const media = fakeMedia();
  assert.equal(await runRestores({ store, media, root }), 1);
  assert.deepEqual(media.calls.map(c => c[0]), ['compress']);
  assert.ok(media.calls[0][1].endsWith(join('reel-1', 'reel-1.mp4')) && media.calls[0][2].endsWith(join('reel-1', 'upload.mp4')));
  assert.ok(store.objects.has(`${id(1)}/reel.mp4`));
});

test('restore: a long video goes back in pieces, as it first went up', async () => {
  const store = cloudStore([asked(1)]);
  pcCopy('reel-1', 'upload.mp4');
  await runRestores({ store, media: fakeMedia(), root, pieceBytes: 100 });
  assert.deepEqual(names(store, 1), ['reel.mp4.000', 'reel.mp4.001', 'reel.mp4.002', 'reel.mp4.json']);
});

test('restore: no copy on the PC (or one a power cut left as zeros) says so on the page, and uploads nothing', async () => {
  const store = cloudStore([asked(1), asked(2)]);
  pcCopy('reel-2', 'upload.mp4', Buffer.alloc(5000));
  assert.equal(looksLikeMp4(join(root, 'reels', 'reel-2', 'upload.mp4')), false);
  assert.equal(await runRestores({ store, media: fakeMedia(), root }), 0);
  for (const r of store.rows) {
    assert.equal(r.restore_error, NO_COPY);
    assert.equal(r.restore_requested_at, null, 'the owner can ask again');
    assert.ok(r.video_removed_at, 'still removed');
  }
  assert.equal(store.uploads.length, 0);
});

test('restore: an upload that fails says why on the page; a slug outside reels/ is never read', async () => {
  const store = cloudStore([asked(1), asked(2, { slug: '../../etc' })]);
  pcCopy('reel-1', 'upload.mp4');
  store.upload = async () => { throw new Error('upload: fetch failed'); };
  assert.equal(await runRestores({ store, media: fakeMedia(), root, log: () => {} }), 0);
  assert.match(store.rows[0].restore_error, /^Hindi naipadala ang video: .*fetch failed/);
  assert.equal(store.rows[0].restore_requested_at, null);
  assert.equal(store.rows[1].restore_error, NO_COPY);
  assert.equal(localVideo(root, '../reel-1'), null);
});

test('restore: a reel whose video was never removed only has its request cleared', async () => {
  const store = cloudStore([asked(1, { video_removed_at: null })]);
  pcCopy('reel-1', 'upload.mp4');
  assert.equal(await runRestores({ store, media: fakeMedia(), root }), 0);
  assert.equal(store.uploads.length, 0);
  assert.equal(store.rows[0].restore_requested_at, null);
});

test('restore: a reel deleted on the website while its video went up leaves no files behind', async () => {
  const store = cloudStore([asked(1)]);
  pcCopy('reel-1', 'upload.mp4');
  store.reelExists = async () => { store.rows.length = 0; return false; };
  await runRestores({ store, media: fakeMedia(), root });
  assert.deepEqual(names(store, 1), []);
});

test('the chores: a test push, a restore and the hourly cleanup in one pass; the cleanup once an hour', async () => {
  const store = cloudStore([asked(1), reel(2, { downloaded_at: daysAgo(9) })],
    { subs: [phone(1, { test_requested_at: new Date(NOW - 5_000).toISOString() })] });
  pcCopy('reel-1', 'upload.mp4');
  bucket(store, 2);
  onPc(2, 3);
  const send = fakeSender();
  const deps = { store, media: fakeMedia(), root, log: () => {},
    push: { sendTests: now => import('../lib/notify.mjs').then(n => n.sendTests({ store, send }, now)) } };
  await runChores(deps, NOW);
  assert.equal(send.sent.length, 1);
  assert.equal(store.rows[0].video_removed_at, null, 'restored');
  assert.ok(store.rows[1].video_removed_at, 'cleaned');
  store.rows.push(reel(3, { downloaded_at: daysAgo(9) }));
  bucket(store, 3);
  await runChores(deps, NOW + 20_000);
  assert.equal(store.rows[2].video_removed_at, null, 'the cleanup waits for the hour');
  await runChores(deps, NOW + 3_600_000);
  assert.ok(store.rows[2].video_removed_at);
});

test('a chore that fails rests 5 minutes instead of filling the log, and the others still run', async () => {
  const store = cloudStore([]);
  store.restoreRequests = async () => { throw new Error('relation "push_subscriptions" does not exist'); };
  const lines = [];
  const deps = { store, root, log: l => lines.push(l), push: { sendTests: async () => { throw new Error('no table'); } } };
  await runChores(deps, NOW);
  await runChores(deps, NOW + 20_000);
  await runChores(deps, NOW + 40_000);
  assert.equal(lines.filter(l => l.startsWith('push test')).length, 1);
  assert.equal(lines.filter(l => l.startsWith('restore')).length, 1);
  assert.equal(deps.cleanedAt, NOW, 'the cleanup still ran');
  await runChores(deps, NOW + 5 * 60_000);
  assert.equal(lines.filter(l => l.startsWith('push test')).length, 2);
});

// --- "Kunin mula sa PC" from the Desktop folder, and the cloud's budget ---

const SIZE = MP4.length;
// A video of reel n in the bucket, `bytes` long.
const inCloud = (store, n, bytes = SIZE) => store.objects.set(`${id(n)}/reel.mp4`, Buffer.alloc(bytes, 1));
// The Desktop folder, and a file in it.
const desk = () => join(root, 'Desktop', 'Kwentong Bayan Videos');
function deskCopy(file, bytes = MP4) {
  mkdirSync(desk(), { recursive: true });
  writeFileSync(join(desk(), file), bytes);
}

test('restore: with reels/<slug>/ gone, the Desktop copy goes up, made into an upload first; the folder is left as it was', async () => {
  deskCopy('2026-12-10 Reel 1.mp4');
  const store = cloudStore([asked(1, { pc_file: '2026-12-10 Reel 1.mp4' })]);
  const media = fakeMedia();
  const lines = [];
  assert.equal(await runRestores({ store, media, root, videoDir: desk(), log: l => lines.push(l) }), 1);
  assert.deepEqual(media.calls.map(c => c[0]), ['compress'], 'the full-quality copy gets the logo and the upload size');
  assert.equal(media.calls[0][1], join(desk(), '2026-12-10 Reel 1.mp4'));
  assert.deepEqual(store.objects.get(`${id(1)}/reel.mp4`), MP4);
  assert.equal(existsSync(media.calls[0][2]), false, 'the scratch upload in reels/_restore is deleted');
  assert.ok(!media.calls[0][2].startsWith(desk()), 'nothing is written in the Desktop folder');
  assert.deepEqual(readdirSync(desk()), ['2026-12-10 Reel 1.mp4']);
  assert.equal(store.rows[0].video_removed_at, null);
  assert.match(lines.join('\n'), /from the Desktop folder/);
});

test('restore: reels/<slug>/ comes first; a zeroed Desktop copy, or a row naming a path, is no copy', async () => {
  pcCopy('reel-1', 'upload.mp4');
  deskCopy('one.mp4');
  deskCopy('two.mp4', Buffer.alloc(4000));                                   // a power cut's zeros
  const store = cloudStore([asked(1, { pc_file: 'one.mp4' }), asked(2, { pc_file: 'two.mp4' }), asked(3, { pc_file: '..\\one.mp4' })]);
  const media = fakeMedia();
  assert.equal(await runRestores({ store, media, root, videoDir: desk(), log: () => {} }), 1);
  assert.equal(media.calls.length, 0, 'reel 1 went up from reels/reel-1/upload.mp4, as it is');
  assert.equal(store.rows[1].restore_error, NO_COPY);
  assert.equal(store.rows[2].restore_error, NO_COPY);
  assert.match(NO_COPY, /Kwentong Bayan Videos/);
});

test('restore: a video bigger than the whole budget stays on the PC, the page says why, and the owner can ask again', async () => {
  const store = cloudStore([asked(1)]);
  pcCopy('reel-1', 'upload.mp4');
  assert.equal(await runRestores({ store, media: fakeMedia(), root, budget: SIZE - 1, log: () => {} }), 0);
  const r = store.rows[0];
  assert.match(r.restore_error, /^Hindi inilagay sa cloud ang video: mas malaki ito/);
  assert.equal(r.restore_requested_at, null);
  assert.ok(r.video_removed_at, 'still only on the PC');
  assert.equal(store.uploads.length, 0);
});

test('restore: makes room by taking out an older video, never the one coming back', async () => {
  const store = cloudStore([asked(1), reel(2, { downloaded_at: daysAgo(0.5) }), reel(3, { uploaded_at: daysAgo(3) })]);
  pcCopy('reel-1', 'upload.mp4');
  onPc(2, 3);
  inCloud(store, 2);
  inCloud(store, 3);
  const deps = { store, media: fakeMedia(), root, budget: 2 * SIZE, log: () => {} };
  assert.equal(await runRestores(deps), 1);
  assert.ok(store.rows[1].video_removed_at, 'the downloaded one made room');
  assert.equal(store.rows[2].video_removed_at, null, 'one was enough');
  assert.equal(store.rows[0].video_removed_at, null);
  assert.ok(store.objects.has(`${id(1)}/reel.mp4`));
});

test('restore: the cloud refusing for space frees as much again and tries once more', async () => {
  const store = cloudStore([asked(1), reel(2, { downloaded_at: daysAgo(0.2) })]);
  pcCopy('reel-1', 'upload.mp4');
  onPc(2);
  inCloud(store, 2);
  const upload = store.upload;
  let refused = 0;
  store.upload = async (...a) => {
    if (!refused++) throw Object.assign(new Error('upload x: The object exceeded the maximum allowed size'), { status: 413 });
    return upload(...a);
  };
  const lines = [];
  assert.equal(await runRestores({ store, media: fakeMedia(), root, log: l => lines.push(l) }), 1, 'the sums said it fit: only the cloud said no');
  assert.equal(refused, 2, 'tried once more, once');
  assert.ok(store.rows[1].video_removed_at, 'room was made');
  assert.match(lines.join('\n'), /no room .* trying once more/);
});

test('the hourly cleanup keeps the cloud under the budget: downloaded first, then the oldest never downloaded; never one without a PC copy', async () => {
  const store = cloudStore([
    reel(1, { uploaded_at: daysAgo(10) }),                                   // the oldest, but the PC has no copy
    reel(2, { uploaded_at: daysAgo(5) }),
    reel(3, { downloaded_at: daysAgo(0.5), uploaded_at: daysAgo(0.6) }),     // downloaded: first, though not a day yet
    reel(4, { uploaded_at: daysAgo(1) }),
    reel(5, { uploaded_at: daysAgo(0) }),
  ]);
  [1, 2, 3, 4, 5].forEach(n => inCloud(store, n));
  onPc(2, 3, 4, 5);
  const lines = [];
  const deps = { store, root, budget: 3 * SIZE, log: l => lines.push(l) };
  assert.equal(await runCleanup(deps, NOW), 2);
  assert.deepEqual(store.rows.filter(r => r.video_removed_at).map(r => r.slug), ['reel-2', 'reel-3']);
  assert.deepEqual(lines.filter(l => l.startsWith('cloud: removed')).map(l => l.match(/reel-\d/)[0]), ['reel-3', 'reel-2'], 'in that order');
  assert.ok(store.objects.has(`${id(1)}/reel.mp4`), 'no copy on the PC: never taken out');
  assert.equal((await store.cloudVideos()).reduce((a, v) => a + v.bytes, 0), 3 * SIZE);
  assert.equal(await runCleanup(deps, NOW + 3_600_000), 0, 'under the budget: nothing more');
});

test('the budget counts a Desktop-folder copy as a PC copy, and never takes a reel that is going up', async () => {
  const store = cloudStore([reel(1, { uploaded_at: daysAgo(9), pc_file: 'one.mp4' }), reel(2, { uploaded_at: daysAgo(8) }), reel(3)]);
  [1, 2, 3].forEach(n => inCloud(store, n));
  deskCopy('one.mp4');
  onPc(2, 3);
  const guard = cloudGuard();
  guard.busy.add(id(2));
  assert.equal(await runCleanup({ store, root, videoDir: desk(), guard, budget: SIZE, log: () => {} }, NOW), 2);
  assert.deepEqual(store.rows.map(r => !!r.video_removed_at), [true, false, true], 'reel 2 is going up: left alone, the next one went');
});

test('the chores: the first pass copies every finished reel into the PC folder and publishes its numbers; then hourly', async () => {
  const done = n => reel(n, { title: `Kwento ${n}`, created_at: daysAgo(10 - n), post: { caption: `Caption ${n}`, hashtags: ['#a'], titles: ['T'] } });
  const store = cloudStore([done(1), done(2), done(3)]);
  [1, 2, 3].forEach(n => pcCopy(`reel-${n}`, `reel-${n}.mp4`));
  const deps = { store, media: fakeMedia(), root, videoDir: desk(), guard: cloudGuard(), log: () => {}, push: { sendTests: async () => 0 } };
  await runChores(deps, NOW);
  assert.ok(store.rows.every(r => r.pc_file), 'the backfill');
  assert.equal(readdirSync(desk()).filter(f => f.endsWith('.mp4')).length, 3);
  assert.equal(store.published.length, 1);
  assert.equal(store.published[0].pc_videos, 3);
  assert.equal(store.published[0].pc_bytes, 3 * SIZE);
  assert.equal(store.published[0].pc_folder, desk());
  assert.equal(store.published[0].cloud_budget, 700e6);
  await runChores(deps, NOW + 20_000);
  assert.equal(store.published.length, 1, 'nothing changed: the numbers wait for their 10 minutes');
  store.rows.push(done(4));
  pcCopy('reel-4', 'reel-4.mp4');
  await runChores(deps, NOW + 40_000);
  assert.equal(store.rows[3].pc_file, undefined, 'a reel the render did not copy waits for the hourly pass');
  await runChores(deps, NOW + 3_600_000);
  assert.ok(store.rows[3].pc_file);
  assert.equal(store.published.at(-1).pc_videos, 4);
});
