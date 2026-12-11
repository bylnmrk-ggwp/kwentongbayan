// The dashboard's arithmetic on the page snapshots the worker saves every hour (page_stats): how the numbers moved,
// and the rules that say what to fix. Pure, so lib/dashboard.test.ts can check it.

// One reel in a snapshot, as worker/lib/stats.mjs writes it.
export type ReelStat = {
  id: string;
  posted: string | null;
  title: string;
  seconds: number | null;
  link: string | null;
  plays: number | null;
  avg_ms: number | null;       // average milliseconds watched per play
  followers: number | null;    // followers the reel brought
  reactions: number | null;
  comments: number | null;
  shares: number;
  retention: number[];         // share of viewers still watching, from the start to the end of the reel
};
export type Point = { at: string; value: number | null };

const HOUR = 3_600_000;
export const MAX_POSTS_A_DAY = 3;
export const MIN_PLAYS = 50;       // fewer plays than this is too few to judge a reel by
export const WEAK_WATCH = 0.3;
// Still watching at HOOK_AT seconds. Facebook's retention graph stays near 100% for the first ~4 seconds, so the
// hook shows at 6 s: on the page's first reels the weakest kept 53-59% there and the rest 68-90%.
export const HOOK_AT = 6;
export const WEAK_HOOK = 0.6;
export const FEW_COMMENTS = 1;     // per 1,000 plays

// Whether a reading taken at `thenAt` can stand for `hours` before the latest reading: at or before that moment, and
// no more than an eighth of the window past it (3 hours for a day, 21 for a week). Counting from the latest reading,
// not from now, keeps a PC that was off from showing +0; the limit keeps a gap in the readings from passing a 4-day
// change off as "24 oras".
export function comparable(latestAt: string, thenAt: string, hours: number): boolean {
  const target = Date.parse(latestAt) - hours * HOUR, then = Date.parse(thenAt);
  return then <= target && target - then <= (hours * HOUR) / 8;
}

// The latest value minus the one from `hours` before it (the last reading with a value at or before then); null when
// there is no such reading close enough (see comparable).
export function change(points: Point[], hours: number): number | null {
  const latest = points.at(-1);
  if (latest?.value == null) return null;
  const target = Date.parse(latest.at) - hours * HOUR;
  const then = points.filter(p => p.value != null && Date.parse(p.at) <= target).at(-1);
  return then && comparable(latest.at, then.at, hours) ? latest.value - then.value! : null;
}

// The share of the reel an average play lasts.
export const watched = (r: ReelStat): number | null => (r.avg_ms == null || !r.seconds ? null : r.avg_ms / 1000 / r.seconds);

// The share of viewers still watching at second `sec`, read from the reel's retention graph.
export function holdAt(r: ReelStat, sec: number): number | null {
  const g = r.retention;
  if (g.length < 2 || !r.seconds) return null;
  return g[Math.min(g.length - 1, Math.round((sec / r.seconds) * (g.length - 1)))];
}

export const perThousand = (n: number | null, plays: number): number | null => (n == null || plays <= 0 ? null : (n / plays) * 1000);

export type Fix = { kind: 'too_many' | 'watch' | 'hook' | 'comments'; text: string; reels: string[] };

const pct = (x: number) => `${Math.round(x * 100)}%`;

// The reels posted in the 24 hours before now.
export const postedToday = (reels: ReelStat[], now: number) => reels.filter(r => r.posted && now - Date.parse(r.posted) < 24 * HOUR);

// The note by a finished reel's download buttons, said when the owner is about to post: how many reels went up in the
// last 24 hours (from the latest reading), against the limit. null: no reading yet, so only the rule.
export function postingPace(count: number | null): { warn: boolean; text: string } {
  if (count === null) {
    return { warn: false, text: `Hanggang ${MAX_POSTS_A_DAY} reel bawat araw, mga 4 na oras ang pagitan: kapag sobra, binabawasan ng Facebook ang pagpapakita.` };
  }
  if (count >= MAX_POSTS_A_DAY) {
    return { warn: true, text: `${count} reel na ang na-post sa nakaraang 24 oras. I-schedule ito para bukas (sa Meta Business Suite), mga 4 na oras ang pagitan: kapag lampas sa ${MAX_POSTS_A_DAY} bawat araw, binabawasan ng Facebook ang pagpapakita.` };
  }
  return { warn: false, text: `${count} sa ${MAX_POSTS_A_DAY} reel sa nakaraang 24 oras. Mag-iwan ng mga 4 na oras sa pagitan ng mga post.` };
}

// What to fix, from the latest snapshot's reels: each rule names the reels it is about.
export function fixes(reels: ReelStat[], now: number): Fix[] {
  const out: Fix[] = [];
  const today = postedToday(reels, now);
  if (today.length > MAX_POSTS_A_DAY) {
    out.push({ kind: 'too_many', reels: today.map(r => r.title),
      text: `${today.length} reel ang na-post sa nakaraang 24 oras. Hanggang ${MAX_POSTS_A_DAY} lang bawat araw: kapag sobra, binabawasan ng Facebook ang pagpapakita sa mga sumunod.` });
  }
  const judged = reels.filter(r => (r.plays ?? 0) >= MIN_PLAYS);
  const weakWatch = judged.filter(r => (watched(r) ?? 1) < WEAK_WATCH);
  if (weakWatch.length) {
    out.push({ kind: 'watch', reels: weakWatch.map(r => r.title),
      text: `Wala pang ${pct(WEAK_WATCH)} ng reel ang napapanood: paikliin, o bilisan ang kwento sa gitna.` });
  }
  const weakHook = judged.filter(r => (holdAt(r, HOOK_AT) ?? 1) < WEAK_HOOK);
  if (weakHook.length) {
    out.push({ kind: 'hook', reels: weakHook.map(r => r.title),
      text: `Wala pang ${pct(WEAK_HOOK)} ang nanonood pa pagdating ng ${HOOK_AT} segundo: palakasin ang unang linya (hook) at ang unang eksena.` });
  }
  const plays = reels.reduce((n, r) => n + (r.plays ?? 0), 0);
  const comments = reels.reduce((n, r) => n + (r.comments ?? 0), 0);
  const rate = perThousand(comments, plays);
  if (rate !== null && rate < FEW_COMMENTS) {
    out.push({ kind: 'comments', reels: [],
      text: `${rate.toFixed(1)} comment lang bawat 1,000 plays: pagka-post, i-pin bilang unang comment ang isang tanong (nasa "Unang comment" ng post kit), at sagutin ang bawat comment sa unang oras: mas ipinapakita ng Facebook ang reel na may usapan.` });
  }
  return out;
}

// Each reel's plays since the older snapshot (all of them for a reel posted since); null with nothing to compare.
export function gained(latest: ReelStat[], older: ReelStat[] | null): Map<string, number | null> {
  const before = new Map((older ?? []).map(r => [r.id, r.plays ?? 0]));
  return new Map(latest.map(r => [r.id, older === null || r.plays == null ? null : r.plays - (before.get(r.id) ?? 0)]));
}

// The reels with the most of a number, largest first, leaving out reels without it or at zero.
export function top(reels: ReelStat[], value: (r: ReelStat) => number | null, n: number): { reel: ReelStat; value: number }[] {
  return reels.map(reel => ({ reel, value: value(reel) ?? 0 })).filter(x => x.value > 0)
    .sort((a, b) => b.value - a.value).slice(0, n);
}

// The "how long watched" bars: the n reels watched longest plus every weak one (under WEAK_WATCH), longest first, so
// a weak reel is never cut from the chart. Only reels with MIN_PLAYS plays are judged.
export function watchRanking(reels: ReelStat[], n: number): { reel: ReelStat; value: number }[] {
  return reels.filter(r => (r.plays ?? 0) >= MIN_PLAYS)
    .flatMap(reel => { const value = watched(reel); return value === null ? [] : [{ reel, value }]; })
    .sort((a, b) => b.value - a.value)
    .filter((x, i) => i < n || x.value < WEAK_WATCH);
}

// Time slots of the day in Manila, by the hour they start.
const SLOTS = [
  { from: 0, label: '12–6 AM' }, { from: 6, label: '6–9 AM' }, { from: 9, label: '9 AM–12 PM' }, { from: 12, label: '12–3 PM' },
  { from: 15, label: '3–6 PM' }, { from: 18, label: '6–9 PM' }, { from: 21, label: '9 PM–12 AM' },
];
const manilaHour = new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Manila' });

// Average plays per reel by the Manila time slot it was posted in, for reels at least a day old (a newer reel has had
// less time), in the order of the day; slots with no reel are left out.
export function byPostHour(reels: ReelStat[], now: number): { label: string; avg: number; count: number }[] {
  const sums = SLOTS.map(() => ({ plays: 0, count: 0 }));
  for (const r of reels) {
    if (!r.posted || r.plays == null || now - Date.parse(r.posted) < 24 * HOUR) continue;
    const hour = Number(manilaHour.format(new Date(r.posted)));
    const slot = SLOTS.findLastIndex(s => s.from <= hour);
    sums[slot].plays += r.plays;
    sums[slot].count++;
  }
  return SLOTS.flatMap((s, i) => (sums[i].count ? [{ label: s.label, avg: Math.round(sums[i].plays / sums[i].count), count: sums[i].count }] : []));
}
