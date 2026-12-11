import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPage, GRAPH } from '../lib/facebook.mjs';

const TOKEN = 'secret-page-token';
// A stand-in for graph.facebook.com: answers by path, and records every URL asked for.
function fakeGraph(routes) {
  const f = async url => {
    f.urls.push(String(url));
    const u = new URL(url);
    const key = u.pathname.replace(new URL(GRAPH).pathname + '/', '') + (u.searchParams.get('after') ? `?after=${u.searchParams.get('after')}` : '');
    const body = routes[key];
    if (body === undefined) return new Response(JSON.stringify({ error: { message: `no route ${key}`, code: 100 } }), { status: 400 });
    return new Response(JSON.stringify(body), { status: body.error ? 400 : 200 });
  };
  f.urls = [];
  return f;
}

test('readPage reads the followers and every reel, page by page, with all of its lifetime numbers', async () => {
  const fetch = fakeGraph({
    P: { name: 'Kwentong Bayan', followers_count: 24 },
    'P/video_reels': { data: [{ id: 'r1', description: 'May ahas daw?', created_time: '2026-12-10T07:54:00+0000', length: 39.9 }],
      paging: { cursors: { after: 'c1' }, next: 'https://graph.facebook.com/next' } },
    'P/video_reels?after=c1': { data: [{ id: 'r2', description: 'Tay, sa kanto na lang' }], paging: { cursors: { after: 'c2' } } },
    r1: { likes: { summary: { total_count: 81 } }, comments: { summary: { total_count: 2 } } },
    'r1/video_insights': { data: [{ name: 'blue_reels_play_count', values: [{ value: 12000 }] },
      { name: 'post_video_avg_time_watched', values: [{ value: 14300 }] }] },
    r2: { likes: { summary: { total_count: 47 } } },
    'r2/video_insights': { data: [] },
  });
  const out = await readPage({ pageId: 'P', token: TOKEN, fetch });
  assert.deepEqual(out.page, { name: 'Kwentong Bayan', followers: 24 });
  assert.equal(out.reels.length, 2);
  assert.deepEqual(out.reels[0], { id: 'r1', posted: '2026-12-10T07:54:00+0000', caption: 'May ahas daw?', seconds: 39.9, link: null,
    likes: 81, comments: 2, insights: { blue_reels_play_count: 12000, post_video_avg_time_watched: 14300 } });
  assert.equal(out.reels[1].comments, null, 'a count Facebook leaves out stays unknown, not 0');
  assert.ok(fetch.urls.every(u => u.startsWith(GRAPH)), 'only graph.facebook.com is asked');
  assert.ok(!fetch.urls.some(u => /[?&]metric=/.test(u)), 'no metric is named, so a retired one cannot fail the call');
});

test("readPage keeps a reel whose numbers can't be read, with the reason", async () => {
  const fetch = fakeGraph({ P: { followers_count: 3 }, 'P/video_reels': { data: [{ id: 'r1' }] }, r1: {} });
  const out = await readPage({ pageId: 'P', token: TOKEN, fetch });
  assert.equal(out.reels.length, 1);
  assert.match(out.reels[0].unread.join(' '), /no route r1\/video_insights/);
});

test("a page that can't be read fails with Facebook's reason, never with the token", async () => {
  const fetch = fakeGraph({ P: { error: { message: 'Error validating access token: Session has expired', code: 190 } } });
  await assert.rejects(readPage({ pageId: 'P', token: TOKEN, fetch }), e => {
    assert.match(e.message, /Session has expired/);
    assert.equal(e.code, 190);
    assert.ok(!e.message.includes(TOKEN));
    return true;
  });
  const down = async () => { throw new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } }); };
  await assert.rejects(readPage({ pageId: 'P', token: TOKEN, fetch: down }), e => !e.message.includes(TOKEN) && /ENOTFOUND/.test(e.message));
});
