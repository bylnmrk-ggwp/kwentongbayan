// A finished reel's video goes to Supabase Storage as one object, <reel id>/reel.mp4, when it fits in one upload, as
// every reel did before. Supabase's free plan takes 50 MB a file at most, so a bigger video goes up in byte-range pieces,
// reel.mp4.000, reel.mp4.001, …, each at most 45 MiB, and last the list of them, reel.mp4.json. The website
// (web/lib/pieces.ts, the same names) reads the list and joins the pieces back into the same mp4, byte for byte.
import { closeSync, openSync, readSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const VIDEO = 'reel.mp4';
export const PIECES_LIST = 'reel.mp4.json';
// Well under the bucket's 50 MiB (supabase/migrations/20261210000000_reels.sql), so a piece is never refused.
export const PIECE_BYTES = 45 * 1024 * 1024;

export const pieceName = i => `${VIDEO}.${String(i).padStart(3, '0')}`;

// The video's own files in a reel's folder, from this upload or an earlier one; thumbnail.jpg and post.md are not.
export const isVideoFile = name => name === VIDEO || name === PIECES_LIST || /^reel\.mp4\.\d{3,}$/.test(name);

// The pieces of a file of `size` bytes, in order: byte ranges [start, end) of at most `max` bytes each.
export function pieceRanges(size, max = PIECE_BYTES) {
  if (!Number.isSafeInteger(max) || max < 1) throw new Error(`pieces: a piece must hold at least 1 byte, not ${max}`);
  const out = [];
  for (let start = 0, i = 0; start < size; start += max, i++) out.push({ name: pieceName(i), start, end: Math.min(size, start + max) });
  return out;
}

// What reel.mp4.json says: the video's size, and each piece's name and size in the order they join.
export const piecesList = (size, ranges) => ({ size, pieces: ranges.map(r => ({ name: r.name, size: r.end - r.start })) });

// Bytes [start, end) of a file, read without loading the rest, so a long video never sits whole in memory.
export function readRange(file, start, end) {
  const buf = Buffer.alloc(end - start);
  const fd = openSync(file, 'r');
  try {
    for (let at = 0; at < buf.length;) {
      const n = readSync(fd, buf, at, buf.length - at, start + at);
      if (n === 0) throw new Error(`${file} ended at byte ${start + at}, before ${end}`);
      at += n;
    }
  } finally {
    closeSync(fd);
  }
  return buf;
}

// Uploads reel `id`'s video `file`: whole when it fits in one piece, else in pieces and then their list (written next
// to the file first), so the list is there only once every piece is. The video files an earlier try left are removed
// first: a longer video's extra pieces, a reel.mp4 that pieces now replace, or a list of pieces a whole reel.mp4 now
// replaces. retry(write) tries one write again if the network drops (stages.mjs). Returns how many pieces went up (1
// for a whole reel.mp4).
export async function uploadVideo(store, id, file, { max = PIECE_BYTES, retry = write => write() } = {}) {
  const stale = (await retry(() => store.files(id))).filter(isVideoFile).map(n => `${id}/${n}`);
  if (stale.length) await retry(() => store.remove(stale));
  const size = statSync(file).size;
  if (size <= max) {
    await retry(() => store.upload(`${id}/${VIDEO}`, file, 'video/mp4'));
    return 1;
  }
  const ranges = pieceRanges(size, max);
  for (const r of ranges) await retry(() => store.upload(`${id}/${r.name}`, file, 'application/octet-stream', r));
  const list = join(dirname(file), PIECES_LIST);
  writeFileSync(list, JSON.stringify(piecesList(size, ranges)));
  await retry(() => store.upload(`${id}/${PIECES_LIST}`, list, 'application/json'));
  return ranges.length;
}
