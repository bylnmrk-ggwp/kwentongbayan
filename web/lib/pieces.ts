// A finished reel's video in storage, as the worker uploads it (worker/lib/pieces.mjs): one object, <reel id>/reel.mp4,
// as every reel had before, or, when the video is too big for one upload (Supabase's free plan takes 50 MB a file),
// byte-range pieces reel.mp4.000, reel.mp4.001, … and last the list of them, reel.mp4.json. The reel page joins the
// pieces back into the one mp4 they were cut from. The names are the same as the worker's.
export const VIDEO = 'reel.mp4';
export const PIECES_LIST = 'reel.mp4.json';
export const THUMBNAIL = 'thumbnail.jpg';
export const POST_KIT = 'post.md';
const PIECE = /^reel\.mp4\.\d{3,}$/;

export type Pieces = { size: number; pieces: { name: string; size: number }[] };

const whole = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

// The list of pieces as the worker wrote it, or null when the text isn't one: at least one piece, each named like a
// piece (so nothing outside the reel's folder is fetched) and none twice, with sizes that add up to the video's.
export function parsePieces(text: string): Pieces | null {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  const { size, pieces } = (v ?? {}) as Partial<Pieces>;
  if (!whole(size) || !Array.isArray(pieces) || pieces.length === 0) return null;
  const ok = pieces.every(p => p && typeof p.name === 'string' && PIECE.test(p.name) && whole(p.size) && p.size > 0);
  if (!ok || new Set(pieces.map(p => p.name)).size !== pieces.length) return null;
  if (pieces.reduce((n, p) => n + p.size, 0) !== size) return null;
  return { size, pieces: pieces.map(p => ({ name: p.name, size: p.size })) };
}

// Joins the downloaded pieces, in the list's order, into the one mp4 they were cut from. A piece of the wrong size (a
// download cut short) throws, so a broken video is never offered for posting.
export function joinPieces(parts: Blob[], list: Pieces): Blob {
  if (parts.length !== list.pieces.length) throw new Error(`expected ${list.pieces.length} pieces, got ${parts.length}`);
  parts.forEach((p, i) => {
    if (p.size !== list.pieces[i].size) throw new Error(`piece ${i + 1} has ${p.size} bytes instead of ${list.pieces[i].size}`);
  });
  return new Blob(parts, { type: 'video/mp4' });
}

// A few pieces at a time: faster than one by one, and kind to a phone's connection.
const AT_ONCE = 3;

// Downloads the pieces from their signed links, a few at a time, and joins them (joinPieces). onBytes hears how many
// bytes have come so far, for the loading bar. The first piece that fails stops the others and throws, as does
// `signal` (the page closing).
export async function fetchPieces(urls: string[], list: Pieces,
  { signal, onBytes, get = (url, init) => fetch(url, init) }:
  { signal?: AbortSignal; onBytes?: (bytes: number) => void; get?: (url: string, init: RequestInit) => Promise<Response> } = {}): Promise<Blob> {
  if (urls.length !== list.pieces.length) throw new Error(`expected ${list.pieces.length} piece links, got ${urls.length}`);
  const stop = new AbortController();
  if (signal?.aborted) stop.abort();
  signal?.addEventListener('abort', () => stop.abort(), { once: true });
  const got = urls.map(() => 0);
  const one = async (i: number): Promise<Blob> => {
    const res = await get(urls[i], { signal: stop.signal });
    if (!res.ok || !res.body) throw new Error(`piece ${i + 1}: HTTP ${res.status}`);
    const reader = res.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got[i] += value.byteLength;
      onBytes?.(got.reduce((a, b) => a + b, 0));
    }
    return new Blob(chunks);
  };
  const parts: Blob[] = new Array(urls.length);
  let next = 0;
  const lane = async () => {
    while (next < urls.length) {
      const i = next++;
      parts[i] = await one(i);
    }
  };
  try {
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, urls.length) }, lane));
  } catch (e) {
    stop.abort();
    throw e;
  }
  return joinPieces(parts, list);
}

// The paths to remove when a reel is deleted: the files every reel has, and whatever else is listed in its folder (a
// video's pieces and their list), each once.
export function reelFiles(id: string, listed: string[]): string[] {
  const names = new Set([VIDEO, PIECES_LIST, THUMBNAIL, POST_KIT, ...listed.filter(n => n && !n.includes('/'))]);
  return [...names].map(n => `${id}/${n}`);
}
