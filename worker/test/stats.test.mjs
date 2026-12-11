import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compactPage, statsDue } from '../lib/stats.mjs';

// The shape readPage returns, with numbers as Facebook gave them for the Bakunawa reel.
const REEL = {
  id: '1', posted: '2026-12-10T07:54:00+0000', caption: 'May ahas daw na kumakain ng buwan?\nAlamat ng Bakunawa #alamat',
  seconds: 39.966, link: 'https://www.facebook.com/reel/1', likes: 84, comments: 3,
  insights: {
    blue_reels_play_count: 10348, fb_reels_total_plays: 13806, post_video_avg_time_watched: 22322, post_video_followers: 2,
    post_video_likes_by_reaction_type: { REACTION_LIKE: 101, REACTION_LOVE: 1, REACTION_ANGER: 1 },
    post_video_social_actions: { COMMENT: 3, SHARE: 3 },
    post_video_retention_graph: { 0: 0.9998, 1: 0.99974, 10: 0.6547, 2: 0.9994 },
  },
};

test('compactPage keeps the numbers the dashboard needs for each reel', () => {
  const s = compactPage({ page: { name: 'Kwentong Bayan', followers: 24 }, reels: [REEL] });
  assert.equal(s.followers, 24);
  assert.equal(s.plays, 10348);
  assert.deepEqual(s.reels[0], {
    id: '1', posted: '2026-12-10T07:54:00+0000', title: 'May ahas daw na kumakain ng buwan?', seconds: 40.0,
    link: 'https://www.facebook.com/reel/1', plays: 10348, avg_ms: 22322, followers: 2, reactions: 103, comments: 3, shares: 3,
    retention: [1, 1, 0.999, 0.655],
  });
});

test('compactPage falls back when Facebook leaves a number out', () => {
  const bare = { id: '2', posted: null, caption: 'x'.repeat(100), seconds: null, link: null, likes: 5, comments: null,
    insights: { fb_reels_total_plays: 40, post_video_social_actions: { COMMENT: 2 } } };
  const none = { ...bare, id: '3', likes: null, insights: {} };
  const s = compactPage({ page: { followers: null }, reels: [bare, none] });
  assert.deepEqual(s.reels[0], { id: '2', posted: null, title: 'x'.repeat(80), seconds: null, link: null, plays: 40, avg_ms: null,
    followers: null, reactions: 5, comments: 2, shares: 0, retention: [] });
  assert.equal(s.reels[1].plays, null);
  assert.equal(s.reels[1].reactions, null);
  assert.equal(s.plays, 40, 'a reel with no plays number adds nothing');
  assert.equal(s.followers, null);
});

test('a snapshot is due an hour after the last one, and a failed try is tried again 10 minutes later', () => {
  const now = Date.parse('2026-12-11T10:00:00Z');
  assert.equal(statsDue(now, null, null), true, 'the first one');
  assert.equal(statsDue(now, '2026-12-11T09:01:00Z', null), false, '59 minutes ago');
  assert.equal(statsDue(now, '2026-12-11T09:00:00Z', null), true, 'an hour ago');
  assert.equal(statsDue(now, '2026-12-11T09:01:00Z', now - 59 * 60_000), false, 'a try that saved waits the hour');
  assert.equal(statsDue(now, '2026-12-11T08:00:00Z', now - 5 * 60_000), false, 'a failed try 5 minutes ago waits');
  assert.equal(statsDue(now, null, now - 10 * 60_000), true, 'and tries again after 10 minutes: the internet drops for minutes');
});

// Two reels as compactPage writes them, for the snapshot before.
const before = (reels, plays = reels.reduce((n, r) => n + (r.plays ?? 0), 0)) => ({ plays, reels });
const read = (id, plays, extra = {}) => ({ id, posted: null, caption: id, seconds: 40, link: null, likes: 1, comments: 0,
  insights: plays == null ? {} : { blue_reels_play_count: plays }, ...extra });

test('the total adds each reel\'s new plays to the last total, so a reel past the newest 100 stays counted', () => {
  const prev = before([{ id: 'a', plays: 600 }, { id: 'b', plays: 400 }], 1000);
  // b is now past readPage's newest 100; a gained 50 plays and c is new.
  const s = compactPage({ page: { followers: 30 }, reels: [read('a', 650), read('c', 70)] }, prev);
  assert.equal(s.plays, 1000 + 50 + 70);
});

test("a reel whose plays couldn't be read this hour keeps its last plays instead of counting as zero", () => {
  const prev = before([{ id: 'a', plays: 600 }, { id: 'b', plays: 400 }]);
  const s = compactPage({ page: { followers: 30 }, reels: [read('a', 610), read('b', null, { unread: ['fetch failed'] })] }, prev);
  assert.equal(s.reels[1].plays, 400);
  assert.equal(s.plays, 1010, 'no dip in the plays line');
});

test('without a snapshot before, the total is the sum of the reels read', () => {
  assert.equal(compactPage({ page: {}, reels: [read('a', 5), read('b', null)] }, null).plays, 5);
  assert.equal(compactPage({ page: {}, reels: [read('a', 5)] }, { plays: 900, reels: null }).plays, 5, 'its reels were dropped');
});
