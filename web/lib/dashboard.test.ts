// node --test lib/dashboard.test.ts   (Node strips the types itself)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { change, watched, holdAt, fixes, perThousand, gained, top, byPostHour, type ReelStat } from './dashboard.ts';

const NOW = Date.parse('2026-12-11T12:00:00Z');
const H = 3_600_000;
const ago = (hours: number) => new Date(NOW - hours * H).toISOString();
const reel = (o: Partial<ReelStat> = {}): ReelStat => ({ id: 'r', posted: ago(48), title: 'Bakunawa', seconds: 40, link: null, plays: 1000,
  avg_ms: 20_000, followers: 1, reactions: 10, comments: 5, shares: 0, retention: [], ...o });

test('change is the latest value minus the one from that many hours ago', () => {
  const points = [{ at: ago(30), value: 24 }, { at: ago(23), value: 26 }, { at: ago(0), value: 30 }];
  assert.equal(change(points, NOW, 24), 6, 'from the last point at or before 24 hours ago');
  assert.equal(change(points, NOW, 72), null, 'no point that old');
  assert.equal(change([{ at: ago(30), value: null }, { at: ago(0), value: 30 }], NOW, 24), null);
  assert.equal(change([], NOW, 24), null);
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
  assert.equal(f.length, 4);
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
