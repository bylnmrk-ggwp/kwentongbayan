// Stand-ins for the phone notifications and the storage cleanup: the memory store (fakes.mjs) with the owner's phones
// and settings, and a push sender that records what it would have sent.
import { memoryStore } from './fakes.mjs';

// Same contract as the push and cleanup part of supabaseStore (lib/store.mjs).
export function cloudStore(rows = [], { subs = [], keep } = {}) {
  const s = memoryStore(rows);
  Object.assign(s, {
    subs, keep, pushKey: 'unset', dropped: [], cleared: [],
    async publishPushKey(key) { s.pushKey = key; },
    async reelTitle(id) {
      const r = rows.find(x => x.id === id);
      return r ? { title: r.title ?? null, topic: r.topic, episode: r.episode ?? null } : null;
    },
    async pushSubscriptions() { return s.subs.map(x => ({ test_requested_at: null, ...x })); },
    async dropPushSubscription(endpoint) { s.dropped.push(endpoint); s.subs = s.subs.filter(x => x.endpoint !== endpoint); },
    async clearPushTest(endpoint) {
      s.cleared.push(endpoint);
      for (const x of s.subs) if (x.endpoint === endpoint) x.test_requested_at = null;
    },
    async keepVideoDays() { return s.keep; },
    async downloadedVideos(before) {
      return rows.filter(r => r.status === 'done' && r.downloaded_at && r.downloaded_at < before && !r.video_removed_at
        && !r.restore_requested_at).map(r => ({ ...r }));
    },
    async restoreRequests() { return rows.filter(r => r.restore_requested_at).map(r => ({ ...r })); },
    async reelExists(id) { return rows.some(r => r.id === id); },
  });
  return s;
}

// A phone's subscription, as the website saves it.
export const phone = (n, extra = {}) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/phone-${n}`, p256dh: `key${n}`, auth: `auth${n}`, ...extra });

// The push service: records each send; `dead` endpoints answer 410 (or 404), `down` ones 500.
export function fakeSender({ dead = {}, down = [] } = {}) {
  const f = async (sub, payload) => {
    f.sent.push({ endpoint: sub.endpoint, keys: [sub.p256dh, sub.auth], message: JSON.parse(payload) });
    const status = dead[sub.endpoint] ?? (down.includes(sub.endpoint) ? 500 : null);
    if (status) throw Object.assign(new Error(`Received unexpected response code ${status}`), { statusCode: status });
  };
  f.sent = [];
  return f;
}
