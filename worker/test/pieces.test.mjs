import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { PIECE_BYTES, PIECES_LIST, VIDEO, isVideoFile, pieceName, pieceRanges, piecesList, readRange, uploadVideo } from '../lib/pieces.mjs';
import { memoryStore } from './fakes.mjs';

const ID = 'abcdef12-3456-7890-abcd-ef1234567890';
let dir;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'kb-pieces-')); });
const video = bytes => {
  const file = join(dir, 'upload.mp4');
  writeFileSync(file, bytes);
  return file;
};
// The video as the website gets it back: the one reel.mp4, or the pieces joined in the list's order.
const fromBucket = store => {
  const list = store.objects.get(`${ID}/${PIECES_LIST}`);
  if (!list) return store.objects.get(`${ID}/${VIDEO}`);
  return Buffer.concat(JSON.parse(list).pieces.map(p => store.objects.get(`${ID}/${p.name}`)));
};
const names = store => [...store.objects.keys()].map(p => p.slice(ID.length + 1)).sort();

test('a piece is well under the 50 MiB Supabase takes a file', () => {
  assert.equal(PIECE_BYTES, 45 * 1024 * 1024);
  assert.ok(PIECE_BYTES < 50 * 1024 * 1024);
});

test('pieces are named in order and cover the file once, each at most the piece size', () => {
  assert.deepEqual(pieceRanges(100, 45), [
    { name: 'reel.mp4.000', start: 0, end: 45 }, { name: 'reel.mp4.001', start: 45, end: 90 }, { name: 'reel.mp4.002', start: 90, end: 100 }]);
  assert.deepEqual(pieceRanges(90, 45).map(r => r.end - r.start), [45, 45], 'an exact fit has no empty last piece');
  assert.deepEqual(pieceRanges(45, 45), [{ name: 'reel.mp4.000', start: 0, end: 45 }]);
  assert.deepEqual(pieceRanges(0, 45), []);
  const big = pieceRanges(300e6);
  assert.equal(big.length, 7);
  assert.ok(big.every((r, i) => r.end - r.start <= PIECE_BYTES && r.start === (i ? big[i - 1].end : 0)));
  assert.equal(big.at(-1).end, 300e6);
  assert.equal(pieceName(1000), 'reel.mp4.1000', 'past 999 a name grows a digit: the list, not the names, gives the order');
  assert.throws(() => pieceRanges(10, 0), /at least 1 byte/);
});

test("the list says the video's size and each piece's name and size: the format web/lib/pieces.test.ts reads", () => {
  assert.equal(JSON.stringify(piecesList(100, pieceRanges(100, 45))),
    '{"size":100,"pieces":[{"name":"reel.mp4.000","size":45},{"name":"reel.mp4.001","size":45},{"name":"reel.mp4.002","size":10}]}');
});

test('readRange reads only the bytes asked for', () => {
  const bytes = randomBytes(1000), file = video(bytes);
  assert.deepEqual(readRange(file, 0, 1000), bytes);
  assert.deepEqual(readRange(file, 450, 900), bytes.subarray(450, 900));
  assert.equal(readRange(file, 10, 10).length, 0);
  assert.throws(() => readRange(file, 900, 1001), /ended at byte 1000/);
});

test('only the video, its pieces and their list are video files', () => {
  for (const n of ['reel.mp4', 'reel.mp4.000', 'reel.mp4.012', 'reel.mp4.1000', 'reel.mp4.json']) assert.ok(isVideoFile(n), n);
  for (const n of ['thumbnail.jpg', 'post.md', 'reel.mp4.tmp', 'reel.mp4.0', 'other.mp4']) assert.ok(!isVideoFile(n), n);
});

test('a video that fits in one upload goes up whole as reel.mp4, as before', async () => {
  const store = memoryStore(), bytes = randomBytes(45);
  assert.equal(await uploadVideo(store, ID, video(bytes), { max: 45 }), 1);
  assert.deepEqual(store.uploads, [{ objectPath: `${ID}/reel.mp4`, localFile: join(dir, 'upload.mp4'), contentType: 'video/mp4' }]);
  assert.deepEqual(names(store), ['reel.mp4']);
  assert.deepEqual(fromBucket(store), bytes);
});

test('a bigger video goes up in pieces, then their list, and joins back byte for byte', async () => {
  const store = memoryStore(), bytes = randomBytes(1000);
  assert.equal(await uploadVideo(store, ID, video(bytes), { max: 300 }), 4);
  assert.deepEqual(store.uploads.map(u => u.objectPath.slice(ID.length + 1)),
    ['reel.mp4.000', 'reel.mp4.001', 'reel.mp4.002', 'reel.mp4.003', 'reel.mp4.json'], 'the list goes up last');
  assert.deepEqual(store.uploads.map(u => store.objects.get(u.objectPath).length), [300, 300, 300, 100, store.objects.get(`${ID}/${PIECES_LIST}`).length]);
  assert.ok(store.uploads.slice(0, 4).every(u => u.contentType === 'application/octet-stream'));
  assert.equal(store.uploads[4].contentType, 'application/json');
  assert.deepEqual(JSON.parse(readFileSync(join(dir, PIECES_LIST), 'utf8')), JSON.parse(store.objects.get(`${ID}/${PIECES_LIST}`)));
  assert.deepEqual(fromBucket(store), bytes);
});

test('a new upload leaves nothing of an earlier, longer one: no extra pieces, no old list, no old reel.mp4', async () => {
  const store = memoryStore();
  await uploadVideo(store, ID, video(randomBytes(1000)), { max: 300 });
  store.objects.set(`${ID}/thumbnail.jpg`, Buffer.from('jpg'));
  store.objects.set(`${ID}/post.md`, Buffer.from('# post'));
  const shorter = randomBytes(500);
  await uploadVideo(store, ID, video(shorter), { max: 300 });
  assert.deepEqual(names(store), ['post.md', 'reel.mp4.000', 'reel.mp4.001', 'reel.mp4.json', 'thumbnail.jpg']);
  assert.deepEqual(fromBucket(store), shorter);
  const small = randomBytes(200);
  await uploadVideo(store, ID, video(small), { max: 300 });
  assert.deepEqual(names(store), ['post.md', 'reel.mp4', 'thumbnail.jpg'], 'a whole reel.mp4 replaces the pieces');
  assert.deepEqual(fromBucket(store), small);
  const big = randomBytes(700);
  await uploadVideo(store, ID, video(big), { max: 300 });
  assert.deepEqual(names(store), ['post.md', 'reel.mp4.000', 'reel.mp4.001', 'reel.mp4.002', 'reel.mp4.json', 'thumbnail.jpg'],
    'pieces replace a whole reel.mp4');
  assert.deepEqual(fromBucket(store), big);
});

test("another reel's files are left alone", async () => {
  const store = memoryStore();
  store.objects.set('other-reel/reel.mp4', Buffer.from('theirs'));
  await uploadVideo(store, ID, video(randomBytes(10)), { max: 300 });
  assert.ok(store.objects.has('other-reel/reel.mp4'));
});

test('each write goes through retry, so a dropped connection is tried again', async () => {
  const store = memoryStore(), bytes = randomBytes(700);
  const upload = store.upload;
  let fails = 2;
  store.upload = async (...args) => { if (args[0].endsWith('.001') && fails-- > 0) throw new Error('fetch failed'); return upload(...args); };
  const retry = async write => { for (;;) { try { return await write(); } catch (e) { if (!/fetch failed/.test(e.message)) throw e; } } };
  await uploadVideo(store, ID, video(bytes), { max: 300, retry });
  assert.deepEqual(fromBucket(store), bytes);
});
