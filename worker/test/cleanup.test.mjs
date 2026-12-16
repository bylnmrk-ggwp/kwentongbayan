import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DEFAULT_KEEP_DAYS, NO_COPY, cleanupDue, keepDays, localVideo, looksLikeMp4, runChores, runCleanup, runRestores,
  videosToRemove } from '../lib/cleanup.mjs';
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

test('the owner\'s days: 7 until they pick, null for never', () => {
  assert.equal(DEFAULT_KEEP_DAYS, 7);
  assert.equal(keepDays(undefined), 7);
  assert.equal(keepDays(null), null);
  assert.equal(keepDays(14), 14);
  assert.equal(cleanupDue(NOW, undefined), true);
  assert.equal(cleanupDue(NOW, NOW - 59 * 60_000), false);
  assert.equal(cleanupDue(NOW, NOW - 60 * 60_000), true);
});

test('cleanup deletes only the video files (whole or in pieces), keeps the thumbnail and post kit, and marks the reel', async () => {
  const store = cloudStore([reel(1, { downloaded_at: daysAgo(9) }), reel(2, { downloaded_at: daysAgo(10) }), reel(3, { downloaded_at: daysAgo(2) }), reel(4)]);
  bucket(store, 1);
  bucket(store, 2, { pieces: true });
  bucket(store, 3);
  bucket(store, 4);
  onPc(1, 2, 3, 4);
  const deps = { store, root, log: () => {} };
  assert.equal(await runCleanup(deps, NOW), 2);
  assert.deepEqual(names(store, 1), ['post.md', 'thumbnail.jpg']);
  assert.deepEqual(names(store, 2), ['post.md', 'thumbnail.jpg']);
  assert.deepEqual(names(store, 3), ['post.md', 'reel.mp4', 'thumbnail.jpg'], 'downloaded 2 days ago: stays');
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

test('cleanup follows the owner\'s setting: 3 days, or never', async () => {
  const three = cloudStore([reel(1, { downloaded_at: daysAgo(4) })], { keep: 3 });
  bucket(three, 1);
  onPc(1);
  assert.equal(await runCleanup({ store: three, root }, NOW), 1);
  const never = cloudStore([reel(1, { downloaded_at: daysAgo(400) })], { keep: null });
  bucket(never, 1);
  assert.equal(await runCleanup({ store: never, root }, NOW), 0);
  assert.deepEqual(names(never, 1), ['post.md', 'reel.mp4', 'thumbnail.jpg']);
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

test('restore: the PC uploads its copy again and clears the request, so the video stays until it is downloaded again', async () => {
  const store = cloudStore([asked(1)]);
  pcCopy('reel-1', 'upload.mp4');
  const media = fakeMedia();
  assert.equal(await runRestores({ store, media, root }), 1);
  assert.deepEqual(store.objects.get(`${id(1)}/reel.mp4`), MP4);
  assert.equal(media.calls.length, 0, 'upload.mp4 is the very file that was uploaded: no new encode');
  const r = store.rows[0];
  assert.deepEqual([r.video_removed_at, r.downloaded_at, r.restore_requested_at, r.restore_error], [null, null, null, null]);
  assert.equal(videosToRemove(store.rows, 7, NOW + 365 * DAY).length, 0, 'not removed again until downloaded again');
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
  store.upload = async () => { throw new Error('Payload too large'); };
  assert.equal(await runRestores({ store, media: fakeMedia(), root, log: () => {} }), 0);
  assert.match(store.rows[0].restore_error, /^Hindi naibalik ang video: .*Payload too large/);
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
