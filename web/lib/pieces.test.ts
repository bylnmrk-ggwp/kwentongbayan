// node --test lib/pieces.test.ts   (Node strips the types itself)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePieces, joinPieces, fetchPieces, reelFiles, VIDEO, PIECES_LIST } from './pieces.ts';

const ID = 'abcdef12-3456-7890-abcd-ef1234567890';

// The list the worker writes for a 100-byte video cut into pieces of at most 45 bytes (worker/test/pieces.test.mjs
// checks it writes exactly this).
const LIST = '{"size":100,"pieces":[{"name":"reel.mp4.000","size":45},{"name":"reel.mp4.001","size":45},{"name":"reel.mp4.002","size":10}]}';

test("the website reads the worker's list of pieces", () => {
  assert.equal(VIDEO, 'reel.mp4');
  assert.equal(PIECES_LIST, 'reel.mp4.json');
  assert.deepEqual(parsePieces(LIST), { size: 100, pieces: [
    { name: 'reel.mp4.000', size: 45 }, { name: 'reel.mp4.001', size: 45 }, { name: 'reel.mp4.002', size: 10 }] });
});

test('a list that is not one is refused, so nothing outside the reel is fetched and no broken video is joined', () => {
  const list = (o: object) => JSON.stringify({ size: 10, pieces: [{ name: 'reel.mp4.000', size: 10 }], ...o });
  for (const bad of ['', 'not json', 'null', '[]', '{}',
    list({ pieces: [] }),
    list({ size: 11 }),                                                     // sizes don't add up
    list({ pieces: [{ name: '../other/reel.mp4.000', size: 10 }] }),
    list({ pieces: [{ name: 'thumbnail.jpg', size: 10 }] }),
    list({ pieces: [{ name: 'reel.mp4.000', size: -10 }], size: -10 }),
    list({ pieces: [{ name: 'reel.mp4.000', size: 5.5 }, { name: 'reel.mp4.001', size: 4.5 }] }),
    list({ pieces: [{ name: 'reel.mp4.000', size: 5 }, { name: 'reel.mp4.000', size: 5 }] }),   // the same piece twice
  ]) assert.equal(parsePieces(bad), null, bad);
});

test('the pieces join back into the same video, byte for byte, in the order of the list', async () => {
  const video = new Uint8Array(100).map((_, i) => (i * 37 + 11) % 256);
  const list = parsePieces(LIST)!;
  const parts = [video.slice(0, 45), video.slice(45, 90), video.slice(90)].map(b => new Blob([b]));
  const joined = joinPieces(parts, list);
  assert.equal(joined.type, 'video/mp4');
  assert.deepEqual(new Uint8Array(await joined.arrayBuffer()), video);
});

test('a piece cut short, or one missing, is never joined into a video', () => {
  const list = parsePieces(LIST)!;
  const piece = (n: number) => new Blob([new Uint8Array(n)]);
  assert.throws(() => joinPieces([piece(45), piece(44), piece(10)], list), /piece 2 has 44 bytes instead of 45/);
  assert.throws(() => joinPieces([piece(45), piece(45)], list), /expected 3 pieces, got 2/);
});

// Stand-in links: each piece's bytes, coming in a few chunks, the later pieces first.
const VIDEO_BYTES = new Uint8Array(100).map((_, i) => (i * 37 + 11) % 256);
const CUTS: [number, number][] = [[0, 45], [45, 90], [90, 100]];
const URLS = CUTS.map((_, i) => `https://storage.example/reel.mp4.00${i}?token=t`);
const pause = (ms: number) => new Promise(r => setTimeout(r, ms));
function links({ fail = -1, short = -1 } = {}) {
  const asked: string[] = [];
  const aborted: boolean[] = [];
  const get = async (url: string, init: RequestInit) => {
    const i = URLS.indexOf(url);
    asked.push(url);
    await pause(10 * (3 - i));                          // the last piece answers first
    if (i === fail) return new Response('gone', { status: 400 });
    const [a, b] = CUTS[i];
    const bytes = VIDEO_BYTES.slice(a, i === short ? b - 1 : b);
    const body = new ReadableStream<Uint8Array>({
      async pull(c) {
        await pause(5);
        if (init.signal?.aborted) { aborted[i] = true; c.error(new Error('aborted')); return; }
        c.enqueue(bytes.slice(0, 20)); c.enqueue(bytes.slice(20)); c.close();
      },
    });
    return new Response(body);
  };
  return { get, asked, aborted };
}

test('the page downloads the pieces and joins them into the same video, byte for byte, whatever order they come in', async () => {
  const { get, asked } = links();
  const seen: number[] = [];
  const joined = await fetchPieces(URLS, parsePieces(LIST)!, { get, onBytes: n => seen.push(n) });
  assert.deepEqual(new Uint8Array(await joined.arrayBuffer()), VIDEO_BYTES);
  assert.equal(joined.type, 'video/mp4');
  assert.deepEqual([...asked].sort(), URLS);
  assert.equal(seen.at(-1), 100, 'the loading bar reaches the whole size');
  assert.ok(seen.every((n, i) => i === 0 || n >= seen[i - 1]), 'and only goes up');
});

test('a piece that fails or comes back short fails the download instead of making a broken video', async () => {
  await assert.rejects(fetchPieces(URLS, parsePieces(LIST)!, { get: links({ fail: 1 }).get }), /piece 2: HTTP 400/);
  await assert.rejects(fetchPieces(URLS, parsePieces(LIST)!, { get: links({ short: 0 }).get }), /piece 1 has 44 bytes instead of 45/);
  await assert.rejects(fetchPieces(URLS.slice(0, 2), parsePieces(LIST)!, { get: links().get }), /expected 3 piece links, got 2/);
});

test('closing the page stops the download', async () => {
  const stop = new AbortController();
  const { get, aborted } = links();
  const done = fetchPieces(URLS, parsePieces(LIST)!, { get, signal: stop.signal });
  await pause(12);
  stop.abort();
  await assert.rejects(done);
  assert.ok(aborted.some(Boolean), 'the pieces still coming were stopped');
});

test("deleting a reel removes every file in its folder: the video or its pieces and their list, the thumbnail, the post kit", () => {
  assert.deepEqual(reelFiles(ID, []).sort(),
    [`${ID}/post.md`, `${ID}/reel.mp4`, `${ID}/reel.mp4.json`, `${ID}/thumbnail.jpg`]);
  const listed = ['post.md', 'reel.mp4.000', 'reel.mp4.001', 'reel.mp4.json', 'thumbnail.jpg'];
  assert.deepEqual(reelFiles(ID, listed).sort(),
    [`${ID}/post.md`, `${ID}/reel.mp4`, `${ID}/reel.mp4.000`, `${ID}/reel.mp4.001`, `${ID}/reel.mp4.json`, `${ID}/thumbnail.jpg`]);
  assert.ok(reelFiles(ID, ['', 'a/b']).every(p => p.startsWith(`${ID}/`) && p.split('/').length === 2));
});
