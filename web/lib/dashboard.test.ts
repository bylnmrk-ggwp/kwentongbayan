// node --test lib/dashboard.test.ts   (Node strips the types itself)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { change, comparable, watched, holdAt, fixes, perThousand, gained, top, watchRanking, byPostHour, postedToday, postingPace, WEAK_WATCH, type ReelStat } from './dashboard.ts';

const NOW = Date.parse('2026-12-11T12:00:00Z');
const H = 3_600_000;
const ago = (hours: number) => new Date(NOW - hours * H).toISOString();
const reel = (o: Partial<ReelStat> = {}): ReelStat => ({ id: 'r', posted: ago(48), title: 'Bakunawa', seconds: 40, link: null, plays: 1000,
  avg_ms: 20_000, followers: 1, reactions: 10, comments: 5, shares: 0, retention: [], ...o });

test('change is the latest value minus the one from that many hours before it', () => {
  const points = [{ at: ago(25), value: 24 }, { at: ago(23), value: 26 }, { at: ago(0), value: 30 }];
  assert.equal(change(points, 24), 6, 'from the last point at or before 24 hours before the latest');
  assert.equal(change(points, 72), null, 'no point that old');
  assert.equal(change([{ at: ago(25), value: null }, { at: ago(0), value: 30 }], 24), null);
  assert.equal(change([{ at: ago(24), value: 20 }, { at: ago(0), value: null }], 24), null, 'no latest value');
  assert.equal(change([], 24), null);
});

test('change counts from the latest reading, so a PC that was off shows the real change, not +0', () => {
  // The PC went off 30 hours ago: the latest reading is that old, and so is everything before it.
  const points = [{ at: ago(55), value: 10 }, { at: ago(54), value: 12 }, { at: ago(31), value: 18 }, { at: ago(30), value: 20 }];
  assert.equal(change(points, 24), 8, '20 at the last reading minus 12 a day before it');
});

test('change gives no number when the reading before is far older than the window (the PC was off then)', () => {
  // Off for 3 days, back an hour ago: the reading before the gap is 4 days old, so "24 oras" would cover 4 days.
  const points = [{ at: ago(96), value: 10 }, { at: ago(1), value: 30 }, { at: ago(0), value: 31 }];
  assert.equal(change(points, 24), null);
  assert.equal(change(points, 168), null, 'nothing a week back');
  // A week back is a wider window, so a gap of a few hours there still counts.
  const week = [{ at: ago(180), value: 5 }, { at: ago(0), value: 30 }];
  assert.equal(change(week, 168), 25, '12 hours past the week');
});

test('comparable says whether an older reading stands for that many hours before the latest', () => {
  assert.equal(comparable(ago(0), ago(25), 24), true);
  assert.equal(comparable(ago(0), ago(23), 24), false, 'not old enough');
  assert.equal(comparable(ago(0), ago(28), 24), false, 'more than 3 hours past the day');
  assert.equal(comparable(ago(30), ago(54), 24), true, 'measured from the latest reading, not from now');
});

test('watched is the share of the reel an average play lasts', () => {
  assert.ok(Math.abs(watched(reel({ avg_ms: 17913, seconds: 39 }))! - 0.4593) < 0.001);
  assert.equal(watched(reel({ avg_ms: null })), null);
  assert.equal(watched(reel({ seconds: null })), null);
});

test('holdAt reads the retention graph at a second of the reel', () => {
  const graph = Array.from({ length: 41 }, (_, i) => (i <= 3 ? 0.9995 : 0.8 - i / 100));
  assert.equal(holdAt(reel({ seconds: 40, retention: graph }), 3), 0.9995);
  assert.equal(holdAt(reel({ seconds: 40, retention: graph }), 40), graph[40]);
  assert.equal(holdAt(reel({ retention: [0.5] }), 3), null, 'one point is not a graph');
  assert.equal(holdAt(reel({ seconds: null, retention: graph }), 3), null);
});

test('perThousand is per 1,000 plays', () => {
  assert.equal(perThousand(6, 20_000), 0.3);
  assert.equal(perThousand(6, 0), null);
  assert.equal(perThousand(null, 100), null);
});

test('fixes flags too many posts, weak watch time, weak hooks (under 60% left at 6 s) and few comments', () => {
  // Facebook's graph stays near 100% for the first ~4 seconds; viewers leave around 4-6 s. 55% left at 6 s of 10 s.
  const hookGraph = [1, 1, 1, 1, 1, 0.8, 0.55, 0.5, 0.4, 0.3, 0.2];
  const reels = [
    reel({ id: 'a', title: 'A', posted: ago(1), plays: 60, avg_ms: 10_000, seconds: 40, comments: 2 }),   // 25% watched, enough plays
    reel({ id: 'b', title: 'B', posted: ago(2), plays: 10, avg_ms: 1_000, seconds: 40, comments: 2 }),    // 2.5% but only 10 plays
    reel({ id: 'c', title: 'C', posted: ago(3), plays: 4930, seconds: 10, avg_ms: 6_000, retention: hookGraph, comments: 0 }),
    reel({ id: 'd', title: 'D', posted: ago(4), plays: 0, comments: 0 }),
    reel({ id: 'e', title: 'E', posted: ago(30), plays: 0, comments: 0 }),
  ];
  const f = fixes(reels, NOW);
  const by = (k: string) => f.find(x => x.kind === k);
  assert.deepEqual(by('too_many')?.reels, ['A', 'B', 'C', 'D'], '4 posts in the last 24 hours');
  assert.deepEqual(by('watch')?.reels, ['A'], 'B has too few plays to judge');
  assert.deepEqual(by('hook')?.reels, ['C']);
  assert.equal(fixes([reel({ seconds: 10, retention: [1, 1, 1, 1, 0.9, 0.8, 0.65, 0.6, 0.5, 0.4, 0.3] })], NOW).length, 0, '65% at 6 s is fine');
  assert.ok(by('comments'), '4 comments in 5,000 plays is fewer than 1 per 1,000');
  assert.match(by('comments')!.text, /i-pin bilang unang comment/, 'the caption already ends in a question: the advice is the pinned one');
  assert.equal(f.length, 4);
});

test('postedToday counts the reels posted in the last 24 hours', () => {
  const reels = [reel({ posted: ago(1) }), reel({ posted: ago(23.9) }), reel({ posted: ago(24.1) }), reel({ posted: null })];
  assert.equal(postedToday(reels, NOW).length, 2);
});

test('postingPace warns from the 3rd post in 24 hours, and says the limit before', () => {
  assert.equal(postingPace(null).warn, false, 'no reading yet: only the rule');
  assert.match(postingPace(null).text, /Hanggang 3 reel bawat araw/);
  assert.equal(postingPace(1).warn, false);
  assert.match(postingPace(1).text, /1 sa 3 reel/);
  assert.equal(postingPace(3).warn, true);
  assert.match(postingPace(15).text, /15 reel na ang na-post[^]*I-schedule ito/);
});

test('fixes stays quiet when the page is doing fine', () => {
  const ok = [reel({ id: 'a', posted: ago(1), comments: 5 }), reel({ id: 'b', posted: ago(30), comments: 5 })];
  assert.deepEqual(fixes(ok, NOW), []);
});

test("gained is each reel's plays since the older snapshot, or all of them if it is newer", () => {
  const older = [reel({ id: 'a', plays: 100 })];
  const g = gained([reel({ id: 'a', plays: 160 }), reel({ id: 'b', plays: 40 })], older);
  assert.equal(g.get('a'), 60);
  assert.equal(g.get('b'), 40, 'posted since then');
  assert.equal(gained([reel({ id: 'a' })], null).get('a'), null, 'nothing to compare with yet');
});

test('top ranks reels by a number, largest first, leaving out missing and zero', () => {
  const reels = [reel({ id: 'a', plays: 5 }), reel({ id: 'b', plays: null }), reel({ id: 'c', plays: 900 }), reel({ id: 'd', plays: 0 }), reel({ id: 'e', plays: 40 })];
  assert.deepEqual(top(reels, r => r.plays, 2).map(x => [x.reel.id, x.value]), [['c', 900], ['e', 40]]);
  assert.deepEqual(top(reels, r => r.plays, 10).map(x => x.reel.id), ['c', 'e', 'a']);
});

test('byPostHour averages plays per Manila time slot, only for reels a day old or more', () => {
  const at = (manila: string) => new Date(`${manila}+08:00`).toISOString();
  const reels = [
    reel({ id: 'a', posted: at('2026-12-10T15:22:00'), plays: 10_000 }),   // 3:22 PM
    reel({ id: 'b', posted: at('2026-12-10T15:54:00'), plays: 2_000 }),    // 3:54 PM
    reel({ id: 'c', posted: at('2026-12-10T19:01:00'), plays: 2_600 }),    // 7:01 PM
    reel({ id: 'd', posted: at('2026-12-09T23:30:00'), plays: 15 }),       // 11:30 PM
    reel({ id: 'e', posted: at('2026-12-11T19:30:00'), plays: 1 }),        // too new
    reel({ id: 'f', posted: at('2026-12-10T08:00:00'), plays: null }),     // no number
  ];
  assert.deepEqual(byPostHour(reels, NOW), [
    { label: '3–6 PM', avg: 6_000, count: 2 },
    { label: '6–9 PM', avg: 2_600, count: 1 },
    { label: '9 PM–12 AM', avg: 15, count: 1 },
  ]);
});

test('watchRanking keeps the longest-watched reels and every weak one, so a weak reel is never cut', () => {
  // 12 reels with enough plays: 10 watched 40-85%, 2 under 30%, and one weak reel with too few plays to judge.
  const good = Array.from({ length: 10 }, (_, i) => reel({ id: `g${i}`, seconds: 40, avg_ms: 16_000 + i * 2_000 }));
  const weak = [reel({ id: 'w1', seconds: 40, avg_ms: 10_000 }), reel({ id: 'w2', seconds: 40, avg_ms: 4_000 })];
  const few = reel({ id: 'few', plays: 10, seconds: 40, avg_ms: 1_000 });
  const ranked = watchRanking([...weak, few, ...good], 8);
  assert.deepEqual(ranked.map(x => x.reel.id), ['g9', 'g8', 'g7', 'g6', 'g5', 'g4', 'g3', 'g2', 'w1', 'w2']);
  assert.ok(ranked.slice(-2).every(x => x.value < WEAK_WATCH));
  assert.deepEqual(watchRanking([reel({ id: 'a', avg_ms: null })], 8), [], 'no watch time, no bar');
});
