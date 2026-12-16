// Storage cleanup. Supabase's free plan holds 1 GB in all, and a reel takes about 27 MB a minute, so once the owner has
// downloaded or shared a reel's video (reels.downloaded_at, set by the website), the worker deletes the video from the
// bucket after the days the owner picked on the Account page (studio_settings.keep_video_days: 7 until they pick,
// null for "huwag burahin"): reel.mp4, or its pieces and reel.mp4.json. The thumbnail, the post kit, the script and
// the row stay, and the reel is marked (video_removed_at). A video never downloaded or shared is never deleted, nor one
// the PC no longer has a copy of (a download can be cancelled half way), so "Ibalik ang video" can always put it back.
//
// The way back: the PC keeps every finished reel in reels/<slug>/ (lib/stages.mjs runRenderStage), with upload.mp4,
// the very file that was uploaded. "Ibalik ang video" on the reel page sets restore_requested_at; the worker uploads
// that file again, or says on the page that the PC no longer has it.
import { closeSync, openSync, readSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { isVideoFile, uploadVideo } from './pieces.mjs';

const DAY = 86_400_000;
const HOUR = 3_600_000;
export const DEFAULT_KEEP_DAYS = 7;          // the same as web/lib/storage.ts DEFAULT_KEEP_DAYS
const SLUG = /^[a-z0-9][a-z0-9-]*$/;         // the same rule as lib/stages.mjs: reels/<slug> stays inside reels/

// The days the owner picked: undefined (never picked) is the default, null is never.
export const keepDays = picked => (picked === undefined ? DEFAULT_KEEP_DAYS : picked);

// The reels whose video goes now: finished, downloaded or shared at least `days` days before `now`, still in the
// bucket, and not being put back. The same rule as web/lib/storage.ts removalDate.
export function videosToRemove(reels, days, now) {
  if (days === null || !(days > 0)) return [];
  const cutoff = now - days * DAY;
  return reels.filter(r => r.status === 'done' && r.downloaded_at && !r.video_removed_at && !r.restore_requested_at
    && Date.parse(r.downloaded_at) <= cutoff);
}

// About once an hour: on the worker's first pass, then an hour after the last.
export const cleanupDue = (now, last) => last == null || now - last >= HOUR;

// Deletes the videos that are due (videosToRemove) and marks each reel. A reel whose files couldn't be deleted is left
// unmarked, so the next pass tries again; once marked, a reel is never looked at again. Returns how many went.
export async function runCleanup(deps, now = Date.now()) {
  const { store, log } = deps;
  deps.cleanedAt = now;
  const days = keepDays(await store.keepVideoDays());
  if (days === null) return 0;
  const due = videosToRemove(await store.downloadedVideos(new Date(now - days * DAY).toISOString()), days, now);
  let removed = 0;
  for (const reel of due) {
    if (!localVideo(deps.root, reel.slug)) {
      if (!(deps.noCopyLogged ??= new Set()).has(reel.id)) log?.(`cleanup: kept ${reel.slug ?? reel.id} in the cloud: this PC has no copy to put it back from`);
      deps.noCopyLogged.add(reel.id);
      continue;
    }
    try {
      const files = (await store.files(reel.id)).filter(isVideoFile).map(n => `${reel.id}/${n}`);
      if (files.length) await store.remove(files);
      await store.update(reel.id, { video_removed_at: new Date(now).toISOString() });
      removed++;
      log?.(`cleanup: removed the video of ${reel.slug ?? reel.id} from the cloud (downloaded ${reel.downloaded_at}; ${files.length} file(s))`);
    } catch (e) {
      log?.(`cleanup: ${reel.slug ?? reel.id}: ${e.message}`);
    }
  }
  return removed;
}

// An mp4 starts with its "ftyp" box. A file a power cut left as zeros (or cut short to nothing) doesn't, and is never
// uploaded as the owner's video.
export function looksLikeMp4(file) {
  try {
    if (statSync(file).size < 12) return false;
    const head = Buffer.alloc(12);
    const fd = openSync(file, 'r');
    try {
      readSync(fd, head, 0, 12, 0);
    } finally {
      closeSync(fd);
    }
    return head.toString('latin1', 4, 8) === 'ftyp';
  } catch {
    return false;
  }
}

// The PC's copy of a reel's video: upload.mp4, the file that was uploaded, or else the finished <slug>.mp4, which is
// made into upload.mp4 the same way (logo, size) before it goes up. null when the PC has neither.
export function localVideo(root, slug) {
  if (!root || !slug || !SLUG.test(slug)) return null;
  const dir = join(root, 'reels', slug);
  const upload = join(dir, 'upload.mp4'), finished = join(dir, `${slug}.mp4`);
  if (looksLikeMp4(upload)) return { upload, from: null };
  if (looksLikeMp4(finished)) return { upload, from: finished };
  return null;
}

export const NO_COPY = 'Wala na sa PC ang kopya ng video na ito, kaya hindi na ito maibabalik.';

// Puts back each video the owner asked for ("Ibalik ang video"), from the PC's copy, then clears the request and the
// download, so the video stays until the owner downloads it again. With no copy, or when the upload fails, it says so
// on the reel page (restore_error) and clears the request, so the owner can ask again.
export async function runRestores(deps) {
  const { store, media, root, log } = deps;
  const retry = deps.retry ?? (write => write());
  let restored = 0;
  for (const reel of await store.restoreRequests()) {
    const name = reel.slug ?? reel.id;
    try {
      if (reel.status !== 'done' || !reel.video_removed_at) {          // nothing to put back
        await store.update(reel.id, { restore_requested_at: null });
        continue;
      }
      const copy = localVideo(root, reel.slug);
      if (!copy) {
        await store.update(reel.id, { restore_requested_at: null, restore_error: NO_COPY });
        log?.(`restore: ${name}: no copy on this PC`);
        continue;
      }
      if (copy.from) await media.compress(copy.from, copy.upload);
      await uploadVideo(store, reel.id, copy.upload, { max: deps.pieceBytes, retry });
      // Deleted on the website while it went up: take the files back down, or nobody could ever delete them.
      if (!(await store.reelExists(reel.id))) {
        const files = (await store.files(reel.id)).filter(isVideoFile).map(n => `${reel.id}/${n}`);
        if (files.length) await store.remove(files);
        continue;
      }
      await store.update(reel.id, { video_removed_at: null, downloaded_at: null, restore_requested_at: null, restore_error: null });
      restored++;
      log?.(`restore: put the video of ${name} back in the cloud`);
    } catch (e) {
      log?.(`restore: ${name}: ${e.message}`);
      await store.update(reel.id, { restore_requested_at: null, restore_error: `Hindi naibalik ang video: ${e.message}`.slice(0, 500) })
        .catch(err => log?.(`restore: ${name}: ${err.message}`));
    }
  }
  return restored;
}

// The small jobs that must not wait for a render (index.mjs runs this every 20 s on its own timer, like the
// heartbeat): a test notification the owner asked for, videos to put back, and, about once an hour, the cleanup. Each
// is on its own: one failing doesn't stop the others, and one that failed rests 5 minutes (the database down, or its
// tables not made yet) instead of filling the log every 20 seconds.
const REST_MS = 5 * 60_000;
export async function runChores(deps, now = Date.now()) {
  const failed = (deps.choreFailedAt ??= {});
  const step = async (what, job) => {
    if (now - (failed[what] ?? -Infinity) < REST_MS) return;
    try {
      await job();
      delete failed[what];
    } catch (e) {
      failed[what] = now;
      deps.log?.(`${what}: ${e.message}`);
    }
  };
  await step('push test', () => deps.push.sendTests(now));
  await step('restore', () => runRestores(deps));
  if (cleanupDue(now, deps.cleanedAt)) await step('cleanup', () => runCleanup(deps, now));
}
