// The cloud storage the reels use, and its cleanup. Supabase's free plan holds 1 GB in all and a reel takes about 27
// MB a minute, so once the owner has downloaded or shared a reel's video, the PC deletes it from the cloud after the
// days picked on the Account page (worker/lib/cleanup.mjs). The thumbnail, the post kit, the script and the reel stay,
// and the PC keeps its copy, so "Ibalik ang video" can put it back.

// The columns the cleanup adds to a reel (supabase/migrations/20261216110000_video_cleanup.sql).
export type StoredVideo = {
  downloaded_at: string | null;          // the last time the owner downloaded or shared the video
  video_removed_at: string | null;       // when the PC deleted it from the cloud
  restore_requested_at: string | null;   // "Ibalik ang video" pressed: the PC uploads it again
  restore_error: string | null;          // why the PC couldn't
};

// The free plan's storage, counted the way the meter counts it (1 GB = 1000 MB), so the warning comes a little early
// rather than late.
export const STORAGE_LIMIT = 1_000_000_000;
export const WARN_AT = 0.8;

// Bytes as the owner reads them: 850 KB, 420 MB, 1.2 GB.
export function formatBytes(bytes: number): string {
  const b = Math.max(0, bytes);
  if (b >= 1e9) return `${Number((b / 1e9).toFixed(b < 1e10 ? 1 : 0))} GB`;
  if (b >= 1e6) return `${Math.round(b / 1e6)} MB`;
  return `${Math.max(b > 0 ? 1 : 0, Math.round(b / 1e3))} KB`;
}

export type Meter = { text: string; percent: number; level: 'ok' | 'warn' | 'full'; hint: string | null };

// "Nagamit: 420 MB sa 1 GB", how full it is, and from 80% a warning with what to do. null when the database didn't say.
export function storageMeter(used: number | null | undefined, keep: number | null = DEFAULT_KEEP_DAYS): Meter | null {
  if (used === null || used === undefined || !Number.isFinite(used)) return null;
  const share = used / STORAGE_LIMIT;
  const percent = Math.min(100, Math.floor(share * 100));
  const text = `Nagamit: ${formatBytes(used)} sa ${formatBytes(STORAGE_LIMIT)}`;
  if (share < WARN_AT) return { text, percent, level: 'ok', hint: null };
  const what = keep === null
    ? 'Naka-“Huwag burahin” ang paglilinis: pumili ng ilang araw sa Account para kusang mabura ng PC ang mga na-download mo nang video, o burahin ang mga lumang reel.'
    : `I-download o i-share ang mga tapos nang video: buburahin ng PC sa cloud ang bawat isa ${keep} araw pagkatapos (may kopya pa rin sa PC). O burahin ang mga lumang reel.`;
  return share >= 1
    ? { text, percent, level: 'full', hint: `Puno na ang storage: hindi na makakapag-upload ang PC ng bagong video. ${what}` }
    : { text, percent, level: 'warn', hint: `Malapit nang mapuno ang storage (${percent}%). ${what}` };
}

// How long after a download the video stays in the cloud: the owner's choice on the Account page. 7 days until they
// pick (the same as worker/lib/cleanup.mjs DEFAULT_KEEP_DAYS); "Huwag burahin" is null and keeps every video.
export const DEFAULT_KEEP_DAYS = 7;
export const KEEP_CHOICES: { value: string; label: string }[] = [
  { value: '3', label: '3 araw' },
  { value: '7', label: '7 araw (inirerekomenda)' },
  { value: '14', label: '14 araw' },
  { value: '30', label: '30 araw' },
  { value: 'never', label: 'Huwag burahin' },
];

// A choice from the list as it is saved: days, or null for never. undefined when it isn't one of them.
export function parseKeep(value: string): number | null | undefined {
  if (value === 'never') return null;
  return KEEP_CHOICES.some(c => c.value === value) ? Number(value) : undefined;
}

// The saved setting (no row yet: undefined) as the list's choice. A number from elsewhere shows as the default.
export function keepValue(days: number | null | undefined): string {
  if (days === null) return 'never';
  const v = String(days ?? DEFAULT_KEEP_DAYS);
  return KEEP_CHOICES.some(c => c.value === v) ? v : String(DEFAULT_KEEP_DAYS);
}

// The setting from the database: the row's days (null: never), or the default when there is no row.
export const keepDays = (row: { keep_video_days: number | null } | null | undefined): number | null =>
  row ? row.keep_video_days : DEFAULT_KEEP_DAYS;

const DAY = 86_400_000;

// When the PC takes a downloaded video out of the cloud: `days` after the last download. null when it never will (not
// downloaded or shared, or "Huwag burahin"). The same rule as worker/lib/cleanup.mjs videosToRemove.
export function removalDate(downloadedAt: string | null | undefined, days: number | null): Date | null {
  const at = downloadedAt ? Date.parse(downloadedAt) : NaN;
  if (!Number.isFinite(at) || days === null || !(days > 0)) return null;
  return new Date(at + days * DAY);
}

// Whether the next cleanup takes this reel's video: finished, downloaded long enough ago, still there, not being put back.
export function willRemove(r: StoredVideo & { status: string }, days: number | null, now: number): boolean {
  const when = removalDate(r.downloaded_at, days);
  return r.status === 'done' && !r.video_removed_at && !r.restore_requested_at && when !== null && when.getTime() <= now;
}

const day = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'Asia/Manila' });
const dayTime = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' });

// What a removed reel's page says.
export const removedText = (downloadedAt: string | null) =>
  `Inalis na sa cloud ang video para makatipid ng espasyo${downloadedAt ? ` (na-download mo na noong ${dayTime.format(new Date(downloadedAt))})` : ''}.`;

// Under the download buttons of a video the owner has downloaded: when it leaves the cloud. null before a download.
export function keepNote(downloadedAt: string | null, days: number | null): string | null {
  if (!downloadedAt) return null;
  const when = removalDate(downloadedAt, days);
  const got = `Na-download mo na ito noong ${dayTime.format(new Date(downloadedAt))}.`;
  return when
    ? `${got} Aalisin ng PC ang video sa cloud sa ${day.format(when)} para makatipid ng espasyo; may kopya pa rin sa PC mo.`
    : `${got} Hindi ito buburahin sa cloud (Huwag burahin).`;
}
