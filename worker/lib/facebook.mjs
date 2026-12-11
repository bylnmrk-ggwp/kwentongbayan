// Reads the owner's Facebook page through Meta's Graph API with a Page access token the owner made
// (docs/facebook-page-token.md): the page's followers and, for each reel, its caption, length, when it was posted, and
// the numbers Facebook keeps for it. Nothing is posted or changed. The token goes only to graph.facebook.com and never
// into an error message or a log.

export const GRAPH = 'https://graph.facebook.com/v26.0';
const MAX_REELS = 100;

// A Graph API error names its cause (an expired token, a missing permission); the URL, which holds the token, is
// never part of it.
async function get(path, params, { token, fetch }) {
  const url = new URL(`${GRAPH}/${path}`);
  for (const [k, v] of Object.entries({ ...params, access_token: token })) url.searchParams.set(k, v);
  let res;
  try {
    res = await fetch(url);
  } catch (e) {
    throw new Error(`facebook: ${path.split('/').pop()}: ${e.cause?.code ?? e.message}`);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    const err = body.error ?? {};
    throw Object.assign(new Error(`facebook: ${err.message ?? `HTTP ${res.status}`}`), { code: err.code });
  }
  return body;
}

// Every metric Facebook gives for a reel, lifetime values, by name. Asking for none in particular gets all of them,
// so a metric Meta retires just stops appearing instead of failing the call.
function metrics(body) {
  const out = {};
  for (const m of body.data ?? []) {
    const value = m.values?.at(-1)?.value;
    if (value !== undefined) out[m.name] = value;
  }
  return out;
}

const count = edge => edge?.summary?.total_count ?? null;

// The page and its newest reels (up to 100). A reel whose numbers can't be read is kept with what is known and the
// reason, so one odd reel doesn't stop the report; a page that can't be read at all (a bad token) throws.
export async function readPage({ pageId, token, fetch = globalThis.fetch }) {
  const opts = { token, fetch };
  const page = await get(pageId, { fields: 'name,followers_count,fan_count' }, opts);
  const reels = [];
  let after = null;
  while (reels.length < MAX_REELS) {
    const list = await get(`${pageId}/video_reels`,
      { fields: 'id,description,created_time,length,permalink_url', limit: '50', ...(after && { after }) }, opts);
    reels.push(...(list.data ?? []));
    after = list.paging?.next ? list.paging?.cursors?.after : null;
    if (!after || !list.data?.length) break;
  }
  const out = [];
  for (const r of reels.slice(0, MAX_REELS)) {
    const reel = { id: r.id, posted: r.created_time ?? null, caption: r.description ?? '', seconds: r.length ?? null,
      link: r.permalink_url ?? null, likes: null, comments: null, insights: {}, unread: [] };
    try {
      const v = await get(r.id, { fields: 'likes.summary(true).limit(0),comments.summary(true).limit(0)' }, opts);
      reel.likes = count(v.likes);
      reel.comments = count(v.comments);
    } catch (e) {
      reel.unread.push(e.message);
    }
    try {
      reel.insights = metrics(await get(`${r.id}/video_insights`, { period: 'lifetime' }, opts));
    } catch (e) {
      reel.unread.push(e.message);
    }
    if (!reel.unread.length) delete reel.unread;
    out.push(reel);
  }
  return { page: { name: page.name ?? null, followers: page.followers_count ?? page.fan_count ?? null }, reels: out };
}
