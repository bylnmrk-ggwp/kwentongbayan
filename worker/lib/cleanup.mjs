// The cloud's cleanup. The PC is where the videos live (lib/pcfolder.mjs: the Desktop folder, and reels/<slug>/); the
// Supabase bucket is only a short-lived drop box for the phone. So the worker takes a video out of the bucket:
//  - a short time after the owner downloads or shares it (reels.downloaded_at, set by the website): the days picked on
//    the Account page, studio_settings.keep_video_days, 1, 3 or 7, and 1 until they pick;
//  - whenever the bucket's videos go over the budget (lib/room.mjs), oldest first, downloaded or not.
// Only the video goes: reel.mp4, or its pieces and reel.mp4.json. The thumbnail, the post kit, the script and the row
// stay, and the reel is marked (video_removed_at). A video the PC has no good copy of is never taken out.
//
// The way back: "Kunin mula sa PC" on the reel page sets restore_requested_at; the worker uploads the PC's copy again,
// from reels/<slug>/ (upload.mp4, the very file that was uploaded, or the finished video made into one again), else
// from the Desktop folder (the file reels.pc_file names), or says on the page that the PC has neither.
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { desktopVideo, hasPcCopy, localVideo, pcStats, runExports } from './pcfolder.mjs';
import { budgetBytes, makeRoom, putVideo, removeVideo, serial } from './room.mjs';
import { isVideoFile } from './pieces.mjs';
import { removeOldFiles } from './code.mjs';
import { runEleven } from './eleven.mjs';

export { looksLikeMp4, localVideo } from './pcfolder.mjs';

const DAY = 86_400_000;
const HOUR = 3_600_000;
export const DEFAULT_KEEP_DAYS = 1;          // the same as web/lib/storage.ts DEFAULT_KEEP_DAYS
export const KEEP_MAX_DAYS = 7;              // the longest choice; "Huwag burahin" (null, from before) is this now

// The days the owner picked: undefined (never picked) is the default; null, the "Huwag burahin" of before, is the
// longest choice; anything else is held to 1 to 7.
export function keepDays(picked) {
  if (picked === undefined) return DEFAULT_KEEP_DAYS;
  if (picked === null) return KEEP_MAX_DAYS;
  const n = Math.round(Number(picked));
  return Number.isFinite(n) ? Math.min(KEEP_MAX_DAYS, Math.max(1, n)) : DEFAULT_KEEP_DAYS;
}

// The reels whose video goes now by the days rule: finished, downloaded or shared at least `days` days before `now`,
// still in the bucket, and not being put back. The same rule as web/lib/storage.ts willRemove.
export function videosToRemove(reels, days, now) {
  if (!(days > 0)) return [];
  const cutoff = now - days * DAY;
  return reels.filter(r => r.status === 'done' && r.downloaded_at && !r.video_removed_at && !r.restore_requested_at
    && Date.parse(r.downloaded_at) <= cutoff);
}

// About once an hour: on the worker's first pass, then an hour after the last.
export const cleanupDue = (now, last) => last == null || now - last >= HOUR;

// The hourly pass: takes out the videos due by the days rule, then keeps the bucket under the budget. A reel whose
// files couldn't be deleted is left unmarked, so the next pass tries again; once marked, a reel is never looked at
// again. Returns how many went.
export async function runCleanup(deps, now = Date.now()) {
  const { store, log } = deps;
  deps.cleanedAt = now;
  const days = keepDays(await store.keepVideoDays());
  const due = videosToRemove(await store.downloadedVideos(new Date(now - days * DAY).toISOString()), days, now);
  let removed = 0;
  await serial(deps, async () => {
    for (const reel of due) {
      if (deps.guard?.busy?.has(reel.id)) continue;
      if (!hasPcCopy(deps, reel)) {
        if (!(deps.noCopyLogged ??= new Set()).has(reel.id)) log?.(`cleanup: kept ${reel.slug ?? reel.id} in the cloud: this PC has no copy to put it back from`);
        deps.noCopyLogged.add(reel.id);
        continue;
      }
      try {
        const files = await removeVideo(store, reel.id, now);
        removed++;
        log?.(`cleanup: removed the video of ${reel.slug ?? reel.id} from the cloud (downloaded ${reel.downloaded_at}; ${files} file(s))`);
      } catch (e) {
        log?.(`cleanup: ${reel.slug ?? reel.id}: ${e.message}`);
      }
    }
    const room = await makeRoom(deps, { now });
    removed += room.removed.length;
    if (!room.ok) log?.(`cleanup: the cloud's videos are over the budget, and none left may go (no copy on this PC)`);
  });
  return removed;
}

export const NO_COPY = 'Wala sa PC ang video na ito (wala sa reels/ at sa folder na Kwentong Bayan Videos), kaya hindi ito '
  + 'maipapadala sa cloud.';

// Where a video to put back comes from: reels/<slug>/ first, else the Desktop folder's copy, which is made into an
// upload (logo, size) in reels/_restore/ and deleted once it is up. null when the PC has neither.
function restoreSource(deps, reel) {
  const local = localVideo(deps.root, reel.slug);
  if (local) return { ...local, scratch: false };
  const desk = desktopVideo(deps.videoDir, reel.pc_file);
  if (desk && deps.root) return { upload: join(deps.root, 'reels', '_restore', `${reel.id}.mp4`), from: desk, scratch: true };
  return null;
}

// "Kunin mula sa PC": puts back each video the owner asked for, from the PC's copy, within the cloud's budget, then
// clears the request and the download: it is a fresh drop, taken out again a day after it is downloaded or shared, or
// by the budget. With no copy, no room, or a failed upload, it says so on the reel page (restore_error) and clears the
// request, so the owner can ask again.
export async function runRestores(deps) {
  const { store, media, log } = deps;
  const retry = deps.retry ?? (write => write());
  let restored = 0;
  for (const reel of await store.restoreRequests()) {
    const name = reel.slug ?? reel.id;
    let copy = null;
    try {
      if (reel.status !== 'done' || !reel.video_removed_at) {          // nothing to put back
        await store.update(reel.id, { restore_requested_at: null });
        continue;
      }
      copy = restoreSource(deps, reel);
      if (!copy) {
        await store.update(reel.id, { restore_requested_at: null, restore_error: NO_COPY });
        log?.(`restore: ${name}: no copy on this PC`);
        continue;
      }
      if (copy.from) {
        mkdirSync(dirname(copy.upload), { recursive: true });
        await media.compress(copy.from, copy.upload);
      }
      const put = await putVideo(deps, reel.id, copy.upload, { retry });
      if (!put.ok) {
        await store.update(reel.id, { restore_requested_at: null, restore_error: put.why });
        continue;
      }
      // Deleted on the website while it went up: take the files back down, or nobody could ever delete them.
      if (!(await store.reelExists(reel.id))) {
        const files = (await store.files(reel.id)).filter(isVideoFile).map(n => `${reel.id}/${n}`);
        if (files.length) await store.remove(files);
        continue;
      }
      await store.update(reel.id, { video_removed_at: null, downloaded_at: null, restore_requested_at: null, restore_error: null,
        uploaded_at: new Date().toISOString() });
      restored++;
      log?.(`restore: put the video of ${name} back in the cloud${copy.scratch ? ' (from the Desktop folder)' : ''}`);
    } catch (e) {
      log?.(`restore: ${name}: ${e.message}`);
      await store.update(reel.id, { restore_requested_at: null, restore_error: `Hindi naipadala ang video: ${e.message}`.slice(0, 500) })
        .catch(err => log?.(`restore: ${name}: ${err.message}`));
    } finally {
      if (copy?.scratch) rmSync(copy.upload, { force: true });
    }
  }
  return restored;
}

// The folder's numbers for the website's meter, about every 10 minutes, and soon after a copy changed them.
const PC_STATS_MS = 10 * 60_000;
export const pcStatsDue = (now, last, changed) => changed || last == null || now - last >= PC_STATS_MS;
export async function publishPcStats(deps, now = Date.now()) {
  if (deps.guard) deps.guard.pcChanged = false;
  deps.pcStatsAt = now;
  await deps.store.publishPc({ ...pcStats(deps.videoDir), cloud_budget: deps.budget ?? budgetBytes() });
}

// The small jobs that must not wait for a render (index.mjs runs this every 20 s on its own timer, like the
// heartbeat): a test notification the owner asked for, videos to put back, copying finished reels into the PC's video
// folder (all of them on the first pass, the backfill; then once an hour, for any that failed), and about once an hour
// the cleanup, the Code page's old files (lib/code.mjs removeOldFiles), and the folder's numbers for the website; and
// an ElevenLabs key saved on the website, into worker/.env (lib/eleven.mjs), checked again hourly. Each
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
  if (deps.videoDir && (deps.exportsMore || cleanupDue(now, deps.exportedAt))) {
    await step('pc folder', async () => {
      const fresh = !deps.exportsMore;
      deps.exportsMore = false;
      const { more } = await runExports(deps, { fresh });
      deps.exportsMore = more;
      if (fresh) deps.exportedAt = now;
    });
  }
  if (cleanupDue(now, deps.cleanedAt)) await step('cleanup', () => runCleanup(deps, now));
  if (deps.owner && cleanupDue(now, deps.codeFilesAt)) await step('code files', () => removeOldFiles(deps, now));
  if (deps.envFile) await step('elevenlabs', () => runEleven(deps, now));
  if (deps.videoDir && pcStatsDue(now, deps.pcStatsAt, deps.guard?.pcChanged)) await step('pc stats', () => publishPcStats(deps, now));
}
