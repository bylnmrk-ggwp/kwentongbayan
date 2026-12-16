// The cloud is a short-lived drop box: the PC keeps every video (lib/pcfolder.mjs), and the bucket holds only the
// newest, for the owner to watch, download or share on the phone. Besides the days after a download
// (lib/cleanup.mjs), a hard cap keeps the bucket's video bytes under a budget, CLOUD_VIDEO_BUDGET_MB in worker/.env
// (700 MB unless set; the free plan holds 1 GB in all, and thumbnails and post kits need a little too). The cap is
// kept in the hourly cleanup and before every upload, a new reel's or one put back with "Kunin mula sa PC".
//
// What goes first: videos already downloaded or shared, the longest ago first; then the ones never downloaded, the
// longest in the cloud first. Never the reel going up right now, never one being put back, and never one the PC has no
// good copy of. A video that still doesn't fit isn't uploaded: the reel page says why, and the PC keeps it.
import { statSync } from 'node:fs';
import { isVideoFile, uploadVideo } from './pieces.mjs';
import { hasPcCopy } from './pcfolder.mjs';

export const DEFAULT_BUDGET_MB = 700;
export const budgetBytes = mb => {
  const n = Number(String(mb ?? '').trim() || NaN);
  return Math.round((Number.isFinite(n) && n > 0 ? n : DEFAULT_BUDGET_MB) * 1e6);
};

// Bytes as the owner reads them, the same as web/lib/storage.ts formatBytes: 850 KB, 420 MB, 1.2 GB.
export function formatBytes(bytes) {
  const b = Math.max(0, bytes);
  if (b >= 1e9) return `${Number((b / 1e9).toFixed(b < 1e10 ? 1 : 0))} GB`;
  if (b >= 1e6) return `${Math.round(b / 1e6)} MB`;
  return `${Math.max(b > 0 ? 1 : 0, Math.round(b / 1e3))} KB`;
}

// An upload the cloud refused for space: HTTP 413 or 507, or a quota message. Trying again as is would only fail again.
export function isOutOfSpace(e) {
  const status = Number(e?.status ?? e?.statusCode);
  if (status === 413 || status === 507) return true;
  return /quota|storage limit|EntityTooLarge|too large|maximum allowed size|insufficient storage|no space left/i
    .test(`${e?.code ?? ''} ${e?.statusCode ?? ''} ${e?.message ?? ''}`);
}

// The shared state of the uploads and the cleanup, one per worker (index.mjs gives the same one to the render and the
// chores): the reels going up now, and a queue so that only one of them at a time measures and changes the bucket.
export const cloudGuard = () => ({ busy: new Set(), chain: Promise.resolve() });
export function serial(deps, job) {
  const g = (deps.guard ??= cloudGuard());
  g.busy ??= new Set();
  const run = (g.chain ?? Promise.resolve()).then(() => job());
  g.chain = run.catch(() => {});
  return run;
}

const at = r => Date.parse(r.uploaded_at ?? r.created_at) || 0;
// The order the cap takes videos out, as above.
export function removalOrder(reels) {
  const got = reels.filter(r => r.downloaded_at)
    .sort((a, b) => Date.parse(a.downloaded_at) - Date.parse(b.downloaded_at) || at(a) - at(b));
  const never = reels.filter(r => !r.downloaded_at).sort((a, b) => at(a) - at(b));
  return [...got, ...never];
}

// Takes a reel's video out of the cloud (reel.mp4, or its pieces and their list) and marks the reel.
export async function removeVideo(store, id, now = Date.now()) {
  const files = (await store.files(id)).filter(isVideoFile).map(n => `${id}/${n}`);
  if (files.length) await store.remove(files);
  await store.update(id, { video_removed_at: new Date(now).toISOString() });
  return files.length;
}

// Makes room in the bucket for `need` more bytes of reel `keep`'s video (whose own earlier files the upload replaces),
// keeping the videos under the budget; `extra` frees that much more on top, whatever the budget says (the cloud said
// no although the sums said yes). Run it inside serial(). Returns { ok, used, budget, freed, removed, need }: ok false
// when even taking out every video that may go leaves too little.
export async function makeRoom(deps, { need = 0, keep = null, extra = 0, now = Date.now() } = {}) {
  const { store, log } = deps;
  const budget = deps.budget ?? budgetBytes();
  const sizes = new Map((await store.cloudVideos()).map(v => [v.id, Number(v.bytes) || 0]));
  const used = [...sizes.values()].reduce((a, b) => a + b, 0);
  const mine = keep ? sizes.get(keep) ?? 0 : 0;
  let over = Math.max(0, used - mine + need - budget) + extra;
  const result = { ok: true, used, budget, need, freed: 0, removed: [] };
  if (over <= 0) return result;
  if (need > budget) return { ...result, ok: false, tooBig: true };
  const busy = deps.guard?.busy ?? new Set();
  const noted = (deps.noCopyLogged ??= new Set());
  const rows = (await store.cloudReels()).filter(r => r.id !== keep && !busy.has(r.id) && !r.restore_requested_at && sizes.get(r.id) > 0);
  for (const r of removalOrder(rows)) {
    if (over <= 0) break;
    if (!hasPcCopy(deps, r)) {
      if (!noted.has(r.id)) log?.(`cloud: kept ${r.slug ?? r.id}: this PC has no copy to put it back from`);
      noted.add(r.id);
      continue;
    }
    try {
      await removeVideo(store, r.id, now);
      const bytes = sizes.get(r.id);
      over -= bytes;
      result.freed += bytes;
      result.removed.push(r.id);
      log?.(`cloud: removed the video of ${r.slug ?? r.id} (${formatBytes(bytes)}; ${r.downloaded_at ? `downloaded ${r.downloaded_at}` : 'never downloaded'}) to stay under ${formatBytes(budget)}`);
    } catch (e) {
      log?.(`cloud: ${r.slug ?? r.id}: ${e.message}`);
    }
  }
  return { ...result, ok: over <= 0 };
}

// What the reel page says when a video stays on the PC only.
export function noRoomText(room, size) {
  if (room.tooBig) {
    return `Hindi inilagay sa cloud ang video: mas malaki ito (${formatBytes(size)}) kaysa sa kayang itabi ng cloud `
      + `(${formatBytes(room.budget)}). Nasa PC mo ito, sa folder na Kwentong Bayan Videos.`;
  }
  return `Hindi inilagay sa cloud ang video: puno na ang cloud (${formatBytes(room.used)} ng video, ${formatBytes(room.budget)} ang `
    + 'hangganan), at walang ibang video roon na puwedeng alisin. Nasa PC mo ito; pindutin ang “Kunin mula sa PC” mamaya, kapag '
    + 'may lugar na.';
}
const refusedText = e => `Hindi tinanggap ng cloud ang video dahil puno na ito (${e.message}). Nasa PC mo ito; subukan ulit `
  + 'mamaya ang “Kunin mula sa PC”.';

// Puts reel `id`'s video `file` in the cloud within the budget: makes room, uploads (in pieces when it is long,
// lib/pieces.mjs), and when the cloud still refuses for space, frees as much again and tries once more. A cloud that
// can't be measured (the database down) doesn't stop the upload. Never throws for space: returns { ok: true }, or
// { ok: false, why } with what to tell the owner, after taking back any pieces that went up. Other errors are thrown.
export function putVideo(deps, id, file, { retry } = {}) {
  return serial(deps, async () => {
    const log = deps.log;
    const size = statSync(file).size;
    const room = opts => makeRoom(deps, { need: size, keep: id, ...opts })
      .catch(e => { log?.(`cloud: could not measure the bucket (${e.message}); uploading anyway`); return { ok: true }; });
    const upload = () => uploadVideo(deps.store, id, file, { max: deps.pieceBytes, retry });
    const giveUp = async why => {
      log?.(`cloud: the video of ${id} stays on the PC only: ${why}`);
      const left = (await deps.store.files(id).catch(() => [])).filter(isVideoFile).map(n => `${id}/${n}`);
      if (left.length) await deps.store.remove(left).catch(e => log?.(`cloud: ${id}: ${e.message}`));
      return { ok: false, why: why.slice(0, 500) };
    };
    deps.guard.busy.add(id);
    try {
      const first = await room();
      if (!first.ok) return giveUp(noRoomText(first, size));
      let refused;
      try {
        await upload();
        return { ok: true };
      } catch (e) {
        if (!isOutOfSpace(e)) throw e;
        refused = e;
        log?.(`cloud: no room for the video of ${id} (${e.message}): freeing ${formatBytes(size)} more and trying once more`);
      }
      const second = await room({ extra: size });
      if (!second.ok && second.removed?.length === 0) return giveUp(refusedText(refused));    // nothing more may go
      try {
        await upload();
        return { ok: true };
      } catch (e) {
        if (!isOutOfSpace(e)) throw e;
        return giveUp(refusedText(e));
      }
    } finally {
      deps.guard.busy.delete(id);
    }
  });
}

// A small upload (a thumbnail, a post kit) that the cloud refuses for space: frees its size and tries once more.
export async function withRoom(deps, id, bytes, write) {
  try {
    return await write();
  } catch (e) {
    if (!isOutOfSpace(e)) throw e;
    deps.log?.(`cloud: no room for a file of ${id} (${e.message}): freeing some and trying once more`);
    await serial(deps, () => makeRoom(deps, { keep: id, extra: Math.max(bytes, 1e6) })).catch(() => {});
    return write();
  }
}
