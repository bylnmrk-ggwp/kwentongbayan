import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DEFAULT_BUDGET_MB, budgetBytes, cloudGuard, formatBytes, isOutOfSpace, makeRoom, putVideo, removalOrder, serial,
  withRoom } from '../lib/room.mjs';
import { cloudStore } from './fakes-cloud.mjs';

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-16T12:00:00Z');
const daysAgo = d => new Date(NOW - d * DAY).toISOString();
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const reel = (n, o = {}) => ({ id: id(n), created_at: daysAgo(30), topic: `Reel ${n}`, status: 'done', slug: `reel-${n}`,
  downloaded_at: null, video_removed_at: null, restore_requested_at: null, restore_error: null, ...o });
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(88, 7)]);   // 100 bytes
let root;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'kb-room-')); });
const onPc = (...ns) => ns.forEach(n => { const d = join(root, 'reels', `reel-${n}`); mkdirSync(d, { recursive: true }); writeFileSync(join(d, 'upload.mp4'), MP4); });
const inCloud = (store, n, bytes = 100) => store.objects.set(`${id(n)}/reel.mp4`, Buffer.alloc(bytes, 1));
const gone = store => store.rows.filter(r => r.video_removed_at).map(r => r.slug);
// The video about to go up, `bytes` long.
const file = (bytes = 100) => { const f = join(root, 'upload.mp4'); writeFileSync(f, Buffer.alloc(bytes, 2)); return f; };
const spaceError = () => Object.assign(new Error('upload: Payload too large'), { status: 413, statusCode: '413' });

test('the budget: 700 MB unless CLOUD_VIDEO_BUDGET_MB says otherwise', () => {
  assert.equal(DEFAULT_BUDGET_MB, 700);
  assert.equal(budgetBytes(undefined), 700e6);
  assert.equal(budgetBytes(''), 700e6);
  assert.equal(budgetBytes('500'), 500e6);
  assert.equal(budgetBytes(' 850 '), 850e6);
  for (const bad of ['abc', '0', '-5']) assert.equal(budgetBytes(bad), 700e6, bad);
  assert.equal(formatBytes(700e6), '700 MB');
});

test('out of space: a 413 or 507, or a quota message; not a dropped connection or a rate limit', () => {
  assert.equal(isOutOfSpace({ status: 413 }), true);
  assert.equal(isOutOfSpace({ statusCode: '413' }), true);
  assert.equal(isOutOfSpace({ status: 507 }), true);
  assert.equal(isOutOfSpace(new Error('upload x: exceed_storage_size_quota')), true);
  assert.equal(isOutOfSpace(new Error('upload x: The object exceeded the maximum allowed size')), true);
  assert.equal(isOutOfSpace({ code: 'EntityTooLarge', message: '' }), true);
  assert.equal(isOutOfSpace(new Error('upload x: fetch failed')), false);
  assert.equal(isOutOfSpace(Object.assign(new Error('rate limit exceeded'), { status: 429 })), false);
  assert.equal(isOutOfSpace(undefined), false);
});

test('the order videos leave: downloaded the longest ago first, then never downloaded, the longest in the cloud first', () => {
  const order = removalOrder([
    reel(1, { uploaded_at: daysAgo(1) }),
    reel(2, { downloaded_at: daysAgo(0.1) }),
    reel(3, { created_at: daysAgo(40) }),                                    // from before uploaded_at: its age counts
    reel(4, { downloaded_at: daysAgo(2) }),
    reel(5, { uploaded_at: daysAgo(0), created_at: daysAgo(60) }),           // old, but just put back: the newest
  ]);
  assert.deepEqual(order.map(r => r.slug), ['reel-4', 'reel-2', 'reel-3', 'reel-1', 'reel-5']);
});

test('making room: takes out videos in that order until the new one fits, and says what went', async () => {
  const store = cloudStore([reel(1, { uploaded_at: daysAgo(3) }), reel(2, { downloaded_at: daysAgo(0.5) }), reel(3, { uploaded_at: daysAgo(1) }),
    reel(4, { uploaded_at: daysAgo(0) })]);
  [1, 2, 3, 4].forEach(n => inCloud(store, n));
  onPc(1, 2, 3, 4);
  const room = await makeRoom({ store, root, budget: 350, log: () => {} }, { need: 100, keep: id(9), now: NOW });
  assert.equal(room.ok, true);
  assert.equal(room.used, 400);
  assert.equal(room.freed, 200);
  assert.deepEqual(gone(store), ['reel-1', 'reel-2']);
  assert.deepEqual(room.removed, [id(2), id(1)], 'the downloaded one first');
  assert.deepEqual(store.rows[1].video_removed_at, new Date(NOW).toISOString());
  assert.equal(store.objects.has(`${id(2)}/reel.mp4`), false);
});

test("making room: the reel's own earlier files don't count, since the upload replaces them; under the budget nothing goes", async () => {
  const store = cloudStore([reel(1), reel(2)]);
  inCloud(store, 1, 300);
  inCloud(store, 2);
  onPc(1, 2);
  const room = await makeRoom({ store, root, budget: 400 }, { need: 300, keep: id(1) });
  assert.deepEqual([room.ok, room.removed], [true, []]);
  assert.deepEqual(gone(store), []);
});

test('making room never takes the reel going up, one being put back, or one the PC has no good copy of', async () => {
  const store = cloudStore([reel(1, { uploaded_at: daysAgo(5) }), reel(2, { uploaded_at: daysAgo(4), restore_requested_at: daysAgo(0) }),
    reel(3, { uploaded_at: daysAgo(3) }), reel(4, { uploaded_at: daysAgo(2) }), reel(5, { uploaded_at: daysAgo(1) })]);
  [1, 2, 3, 4, 5].forEach(n => inCloud(store, n));
  onPc(2, 3, 4, 5);
  const d = join(root, 'reels', 'reel-3');
  writeFileSync(join(d, 'upload.mp4'), Buffer.alloc(500));                    // zeroed by a power cut
  const guard = cloudGuard();
  guard.busy.add(id(4));
  const lines = [];
  const room = await makeRoom({ store, root, guard, budget: 400, log: l => lines.push(l) }, { need: 100, keep: id(5) });
  assert.equal(room.ok, false, 'nothing that may go is left');
  assert.deepEqual(gone(store), []);
  assert.equal(lines.filter(l => /no copy/.test(l)).length, 2, 'reel 1 and the zeroed reel 3');
});

test('a video bigger than the whole budget is refused at once, and nothing is taken out for it', async () => {
  const store = cloudStore([reel(1)]);
  inCloud(store, 1);
  onPc(1);
  const put = await putVideo({ store, root, budget: 150, log: () => {} }, id(9), file(200));
  assert.equal(put.ok, false);
  assert.match(put.why, /mas malaki ito \(1 KB\) kaysa sa kayang itabi ng cloud/);
  assert.deepEqual(gone(store), []);
  assert.equal(store.uploads.length, 0);
});

test('putting a video up: makes room first, marks the reel busy while it goes, and frees it after', async () => {
  const store = cloudStore([reel(1, { uploaded_at: daysAgo(2) })]);
  inCloud(store, 1);
  onPc(1);
  const guard = cloudGuard();
  let busyDuring;
  const upload = store.upload;
  store.upload = async (...a) => { busyDuring = guard.busy.has(id(9)); return upload(...a); };
  const put = await putVideo({ store, root, guard, budget: 150, log: () => {} }, id(9), file(100));
  assert.deepEqual(put, { ok: true });
  assert.equal(busyDuring, true);
  assert.equal(guard.busy.size, 0);
  assert.deepEqual(gone(store), ['reel-1']);
  assert.equal(store.objects.get(`${id(9)}/reel.mp4`).length, 100);
});

test('out of space: the cloud refuses, room is made as much again, and it is tried once more', async () => {
  const store = cloudStore([reel(1, { downloaded_at: daysAgo(0.1) }), reel(2)]);
  inCloud(store, 1);
  inCloud(store, 2);
  onPc(1, 2);
  const upload = store.upload;
  let tries = 0;
  store.upload = async (...a) => { if (tries++ === 0) throw spaceError(); return upload(...a); };
  const put = await putVideo({ store, root, log: () => {} }, id(9), file(100));
  assert.deepEqual(put, { ok: true });
  assert.equal(tries, 2);
  assert.deepEqual(gone(store), ['reel-1'], 'one video of the size freed, the downloaded one');
});

test('out of space twice: the video stays on the PC, the pieces that went up are taken back, and nothing throws', async () => {
  const store = cloudStore([reel(1, { downloaded_at: daysAgo(0.1) })]);
  inCloud(store, 1);
  onPc(1);
  const upload = store.upload;
  store.upload = async (path, ...a) => {
    if (path.endsWith('.001')) throw spaceError();
    return upload(path, ...a);
  };
  const lines = [];
  const put = await putVideo({ store, root, pieceBytes: 40, log: l => lines.push(l) }, id(9), file(100));
  assert.equal(put.ok, false);
  assert.match(put.why, /^Hindi tinanggap ng cloud ang video dahil puno na ito \(upload: Payload too large\)/);
  assert.ok(put.why.length <= 500);
  assert.deepEqual([...store.objects.keys()].filter(k => k.startsWith(id(9))), [], 'no piece left behind');
  assert.match(lines.join('\n'), /stays on the PC only/);
});

test('out of space with nothing left that may go: says the cloud refused, without trying again for nothing', async () => {
  const store = cloudStore([reel(1)]);
  inCloud(store, 1);                                                          // no PC copy: may not go
  let tries = 0;
  store.upload = async () => { tries++; throw spaceError(); };
  const put = await putVideo({ store, root, log: () => {} }, id(9), file(100));
  assert.equal(put.ok, false);
  assert.equal(tries, 1);
  assert.match(put.why, /Hindi tinanggap ng cloud/);
});

test("a bucket that can't be measured doesn't stop the upload; other upload errors are thrown as before", async () => {
  const store = cloudStore([]);
  store.cloudVideos = async () => { throw new Error('cloudVideos: function public.cloud_videos() does not exist'); };
  const lines = [];
  assert.deepEqual(await putVideo({ store, root, log: l => lines.push(l) }, id(9), file(100)), { ok: true });
  assert.match(lines[0], /could not measure the bucket/);
  store.upload = async () => { throw new Error('upload: fetch failed'); };
  await assert.rejects(putVideo({ store, root, log: () => {} }, id(9), file(100)), /fetch failed/);
});

test('a thumbnail refused for space frees a little and goes on the second try', async () => {
  const store = cloudStore([reel(1, { downloaded_at: daysAgo(0.1) })]);
  inCloud(store, 1);
  onPc(1);
  let tries = 0;
  const write = async () => { if (tries++ === 0) throw spaceError(); return 'ok'; };
  assert.equal(await withRoom({ store, root, log: () => {} }, id(9), 1000, write), 'ok');
  assert.deepEqual(gone(store), ['reel-1']);
});

test('the guard runs one change of the bucket at a time, in order, and a failed one does not block the next', async () => {
  const deps = {};
  const seen = [];
  const slow = (n, ms) => serial(deps, () => new Promise(r => setTimeout(() => { seen.push(n); r(n); }, ms)));
  const a = slow(1, 30), b = serial(deps, async () => { throw new Error('x'); }), c = slow(3, 1);
  await assert.rejects(b);
  assert.deepEqual(await Promise.all([a, c]), [1, 3]);
  assert.deepEqual(seen, [1, 3]);
});
