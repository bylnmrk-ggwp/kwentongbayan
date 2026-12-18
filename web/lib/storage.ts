// Where the videos are. The PC is where they live: the worker copies every finished reel into a folder inside the
// project folder, "Kwentong Bayan Videos" (worker/lib/pcfolder.mjs). The cloud (Supabase's free plan, 1 GB in all) is only a
// short-lived drop box, so the owner can watch, download or share the newest videos on the phone: the PC takes a video
// out a day after it is downloaded or shared (the days picked on the Settings page), and keeps the cloud's videos under
// a budget, the oldest out first, downloaded or not (worker/lib/room.mjs). The thumbnail, the post kit, the script and
// the reel stay, and "Kunin mula sa PC" puts a video back.

// The columns the cleanup adds to a reel (supabase/migrations/20261216110000_video_cleanup.sql, 20261216120000_pc_video_folder.sql).
export type StoredVideo = {
  downloaded_at: string | null;          // the last time the owner downloaded or shared the video
  video_removed_at: string | null;       // when the PC took it out of the cloud (or, for a new reel, kept it out: it didn't fit)
  restore_requested_at: string | null;   // "Kunin mula sa PC" pressed: the PC uploads it again
  restore_error: string | null;          // why the PC couldn't put it in the cloud
  pc_file?: string | null;               // the video's file name in the PC's folder, once copied there
};

// The PC's numbers, as the worker publishes them in worker_status.
export type PcNumbers = {
  pc_folder: string | null;
  pc_videos: number | null;
  pc_bytes: number | null;
  pc_free: number | null;
  cloud_budget: number | null;
};

// The free plan's storage, counted the way the meter counts it (1 GB = 1000 MB), so the warning comes a little early
// rather than late.
export const STORAGE_LIMIT = 1_000_000_000;
export const WARN_AT = 0.8;
// Under this much free on the PC's drive, the website warns: a full disk stops the renders and the copies.
export const LOW_DISK = 10_000_000_000;

// Bytes as the owner reads them: 850 KB, 420 MB, 1.2 GB.
export function formatBytes(bytes: number): string {
  const b = Math.max(0, bytes);
  if (b >= 1e9) return `${Number((b / 1e9).toFixed(b < 1e10 ? 1 : 0))} GB`;
  if (b >= 1e6) return `${Math.round(b / 1e6)} MB`;
  return `${Math.max(b > 0 ? 1 : 0, Math.round(b / 1e3))} KB`;
}

export type Meter = { text: string; percent: number; level: 'ok' | 'warn' | 'full'; hint: string | null };

// What the cloud is for, in one line, with the budget when the PC has said it.
export function cloudNote(budget: number | null | undefined): string {
  const cap = budget && budget > 0 ? `Hanggang ${formatBytes(budget)} lang ng video ang itinatabi rito: kapag lumampas, inaalis ng PC ang pinakaluma.`
    : 'Kusang inaalis ng PC ang mga lumang video rito.';
  return `Pansamantala lang ang mga video sa cloud, para mapanood, ma-download o ma-share mo sa phone. ${cap} Nasa PC mo ang lahat.`;
}

// "Pansamantala sa cloud: 90 MB sa 1 GB", how full it is, and from 80% a warning with what to do. null when the
// database didn't say.
export function storageMeter(used: number | null | undefined, budget: number | null = null): Meter | null {
  if (used === null || used === undefined || !Number.isFinite(used)) return null;
  const share = used / STORAGE_LIMIT;
  const percent = Math.min(100, Math.floor(share * 100));
  const text = `Pansamantala sa cloud: ${formatBytes(used)} sa ${formatBytes(STORAGE_LIMIT)}`;
  if (share < WARN_AT) return { text, percent, level: 'ok', hint: null };
  const cap = budget && budget > 0 ? `kapag lampas na sa ${formatBytes(budget)} ang mga video` : 'kapag marami na ang mga video';
  const what = `Inaalis ng PC ang pinakalumang video sa cloud ${cap}, basta naka-on ito: buksan ang PC para malinis nito. `
    + 'Nasa PC mo pa rin ang lahat ng video. O burahin ang mga lumang reel.';
  return share >= 1
    ? { text, percent, level: 'full', hint: `Puno na ang cloud: hindi muna mailalagay roon ng PC ang mga bagong video (nasa PC mo pa rin ang mga ito). ${what}` }
    : { text, percent, level: 'warn', hint: `Malapit nang mapuno ang cloud (${percent}%). ${what}` };
}

// "Desktop\Kwentong Bayan Videos": the folder as the owner finds it, its last two parts.
export function folderLabel(path: string | null | undefined): string | null {
  const parts = String(path ?? '').split(/[\\/]+/).filter(Boolean);
  return parts.length ? parts.slice(-2).join('\\') : null;
}

export type PcLine = { text: string; folder: string | null; low: boolean; hint: string | null };

// "Sa PC: 47 video · 6.1 GB · 120 GB pa ang bakante", and a warning when the PC's drive is low. null before the PC has
// counted its folder.
export function pcLine(pc: Partial<PcNumbers> | null | undefined): PcLine | null {
  if (!pc || pc.pc_videos == null || pc.pc_bytes == null) return null;
  const parts = [`Sa PC: ${pc.pc_videos} video`, formatBytes(pc.pc_bytes)];
  const free = pc.pc_free;
  if (free != null) parts.push(`${formatBytes(free)} pa ang bakante`);
  const low = free != null && free < LOW_DISK;
  return {
    text: parts.join(' · '),
    folder: folderLabel(pc.pc_folder),
    low,
    hint: low ? `Paubos na ang espasyo sa PC: ${formatBytes(free!)} na lang ang bakante. Kapag naubos, hindi na makakagawa o makakapag-save `
      + 'ng video ang PC. Ilipat sa ibang drive ang mga lumang video, o magbura ng hindi na kailangan.' : null,
  };
}

// How long after a download the video stays in the cloud: the owner's choice on the Settings page, 1, 3 or 7 days,
// and 1 until they pick (the same as worker/lib/cleanup.mjs DEFAULT_KEEP_DAYS). The budget may take it out sooner.
export const DEFAULT_KEEP_DAYS = 1;
export const KEEP_MAX_DAYS = 7;
export const KEEP_CHOICES: { value: string; label: string }[] = [
  { value: '1', label: '1 araw (inirerekomenda)' },
  { value: '3', label: '3 araw' },
  { value: '7', label: '7 araw' },
];

// A choice from the list as it is saved. undefined when it isn't one of them.
export function parseKeep(value: string): number | undefined {
  return KEEP_CHOICES.some(c => c.value === value) ? Number(value) : undefined;
}

// The saved days as the list's choice. A number not in the list shows as the default.
export function keepValue(days: number | null | undefined): string {
  const v = String(days ?? DEFAULT_KEEP_DAYS);
  return KEEP_CHOICES.some(c => c.value === v) ? v : String(DEFAULT_KEEP_DAYS);
}

// The setting from the database: the row's days, or the default when there is no row. The "Huwag burahin" of before
// (null) is the longest choice; anything else is held to 1 to 7, as the worker does.
export function keepDays(row: { keep_video_days: number | null } | null | undefined): number {
  if (!row) return DEFAULT_KEEP_DAYS;
  if (row.keep_video_days === null) return KEEP_MAX_DAYS;
  const n = Math.round(Number(row.keep_video_days));
  return Number.isFinite(n) ? Math.min(KEEP_MAX_DAYS, Math.max(1, n)) : DEFAULT_KEEP_DAYS;
}

const DAY = 86_400_000;

// When the PC takes a downloaded video out of the cloud by the days rule: `days` after the last download. null when it
// wasn't downloaded or shared.
export function removalDate(downloadedAt: string | null | undefined, days: number): Date | null {
  const at = downloadedAt ? Date.parse(downloadedAt) : NaN;
  if (!Number.isFinite(at) || !(days > 0)) return null;
  return new Date(at + days * DAY);
}

// Whether the next cleanup takes this reel's video by the days rule: finished, downloaded long enough ago, still there,
// not being put back. The same rule as worker/lib/cleanup.mjs videosToRemove.
export function willRemove(r: StoredVideo & { status: string }, days: number, now: number): boolean {
  const when = removalDate(r.downloaded_at, days);
  return r.status === 'done' && !r.video_removed_at && !r.restore_requested_at && when !== null && when.getTime() <= now;
}

const dayTime = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' });
const daysWord = (days: number) => (days === 1 ? 'isang araw' : `${days} araw`);

// What a reel whose video is only on the PC says. It never says the owner downloaded it unless they did: most videos
// the PC took out to make room never were.
export function onPcText(downloadedAt: string | null): string {
  const got = downloadedAt ? ` Na-download o na-share mo ito noong ${dayTime.format(new Date(downloadedAt))}.` : '';
  return `Wala ito ngayon sa cloud, para may lugar ang mga bagong video.${got}`;
}

// How "Kunin mula sa PC" works, under its button.
export function fetchNote(days: number): string {
  return 'Ipapadala ito ulit ng PC sa cloud sa loob ng ilang minuto, pero habang naka-on lang ang PC. Pagdating, mapapanood, '
    + `mada-download at mai-share mo ito sa phone. Pansamantala lang ulit ito roon: aalisin ito ng PC ${daysWord(days)} matapos mong `
    + 'i-download o i-share, o mas maaga kapag kailangan ng lugar.';
}

// Under the download buttons of a video in the cloud: when it leaves. Downloaded or shared: the day and hour it goes.
// Not yet: that it is only there for a while.
export function keepNote(downloadedAt: string | null, days: number): string {
  const when = removalDate(downloadedAt, days);
  if (downloadedAt && when) {
    return `Na-download o na-share mo ito noong ${dayTime.format(new Date(downloadedAt))}. Aalisin ng PC ang video sa cloud bandang `
      + `${dayTime.format(when)}, o mas maaga kapag kailangan ng lugar; nasa PC mo pa rin ito.`;
  }
  return `Pansamantala lang ang video sa cloud: aalisin ito ng PC ${daysWord(days)} matapos mong i-download o i-share, o mas maaga `
    + 'kapag kailangan ng lugar ng mga bagong video. Nasa PC mo pa rin ito.';
}

// Where the PC's copy is, for the owner to find it: "Desktop\Kwentong Bayan Videos\2026-12-10 Ang Kapre.mp4".
export function pcFileText(file: string | null | undefined, folder: string | null | undefined): string | null {
  if (!file) return null;
  const where = folderLabel(folder) ?? 'Kwentong Bayan Videos';
  return `${where}\\${file}`;
}
