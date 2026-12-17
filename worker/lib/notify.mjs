// Phone notifications (Web Push with VAPID): when a reel's script is ready to approve, its video is done, or it
// failed, the PC tells every phone of the owner's that turned notifications on (the website's "I-on ang abiso sa
// phone"), even with the studio closed. The phone's service worker (web/public/sw.js) shows it, and a tap opens the
// reel's page. A push never holds up or fails a reel: every error is only logged.
//
// The key pair lives in worker/.env (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY; `node scripts/vapid.mjs` makes one). The
// worker publishes the public key for the website (worker_status.push_key), so the phone subscribes with the very key
// the PC signs with. With no keys set, the worker runs as before and sends nothing.
import { createECDH } from 'node:crypto';

// Where a notification about a reel leads, and the texts. The same reel's notifications share a tag, so "Tapos na ang
// video" replaces "Handa na ang script" on the phone instead of piling up.
const TITLE = 'Kwentong Bayan';
const NAME_MAX = 80;

const clip = text => {
  const raw = String(text).replace(/\s+/g, ' ').trim();
  return raw.length > NAME_MAX ? `${raw.slice(0, NAME_MAX - 1).trimEnd()}…` : raw;
};

// The reel as the owner knows it: the story Claude chose, else their topic, with the episode.
export function reelName(reel) {
  const name = clip(reel?.title || reel?.topic || 'ang reel mo');
  return reel?.episode ? `Episode ${reel.episode}: ${name}` : name;
}

const BODY = {
  script_ready: name => `Handa na ang script: ${name} — i-approve mo na`,
  done: name => `Tapos na ang video: ${name}`,
  failed: name => `May problema sa reel: ${name}`,
};
// The statuses that send a notification.
export const PUSHED = Object.keys(BODY);

// The notification for a reel that reached `status`, or null for a status that sends none.
export function pushMessage(status, reel) {
  const body = BODY[status];
  if (!body || !reel?.id) return null;
  return { title: TITLE, body: body(reelName(reel)), url: `/reels/${reel.id}`, tag: `reel-${reel.id}` };
}

// A message on the Code page that the PC finished (lib/code.mjs): it leads to its conversation, named by the owner's
// own words. Stopping one from the page sends nothing: the owner did it.
const CODE_BODY = {
  done: name => `Tapos na ang code: ${name}`,
  failed: name => `Hindi natapos ang code: ${name}`,
};
export function codePushMessage(status, run) {
  const body = CODE_BODY[status];
  if (!body || !run?.thread) return null;
  return { title: TITLE, body: body(clip(run.prompt || 'ang mensahe mo')), url: `/code/${run.thread}`, tag: `code-${run.thread}` };
}

export const TEST_MESSAGE = { title: TITLE, body: 'Gumagana ang abiso sa phone mo ✓ Ganito ang darating kapag handa na ang script o tapos na ang video.',
  url: '/account', tag: 'test' };

// The push service answers 404 or 410 for a phone that turned notifications off or unsubscribed: it never comes back.
const gone = e => e?.statusCode === 404 || e?.statusCode === 410;

// Sends `message` to each phone. A dead phone is dropped from the table; any other failure is logged and the phone
// kept (the push service may be down for a moment). Returns how many phones took it.
export async function deliver({ store, send, log }, subs, message) {
  const payload = JSON.stringify(message);
  const took = await Promise.all(subs.map(async sub => {
    try {
      await send(sub, payload);
      return 1;
    } catch (e) {
      if (gone(e)) {
        log?.('push: a phone turned notifications off; removed it');
        await store.dropPushSubscription(sub.endpoint).catch(err => log?.('push: could not remove it:', err.message));
      } else {
        log?.(`push: not sent${e?.statusCode ? ` (HTTP ${e.statusCode})` : ''}: ${e?.message ?? e}`);
      }
      return 0;
    }
  }));
  return took.reduce((a, b) => a + b, 0);
}

// notify(id, status): tells the owner's phones that reel `id` reached `status`, when that status sends one.
export function notifier({ store, send, log }) {
  return async function notify(id, status) {
    if (!PUSHED.includes(status)) return 0;
    try {
      const subs = await store.pushSubscriptions();
      if (!subs.length) return 0;
      const reel = await store.reelTitle(id);
      return await deliver({ store, send, log }, subs, pushMessage(status, { ...reel, id }));
    } catch (e) {
      log?.('push:', e.message);
      return 0;
    }
  };
}

// notifyCode(run, status): the same for a message on the Code page.
export function codeNotifier({ store, send, log }) {
  return async function notifyCode(run, status) {
    const message = codePushMessage(status, run);
    if (!message) return 0;
    try {
      const subs = await store.pushSubscriptions();
      return subs.length ? await deliver({ store, send, log }, subs, message) : 0;
    } catch (e) {
      log?.('push:', e.message);
      return 0;
    }
  };
}

// The store, with a push after each save that moves a reel to a status that sends one: this is where the worker
// changes a reel's status (lib/stages.mjs saves through store.update), so no stage has to remember to notify. The push
// goes only once the save has worked; everything else is the store itself.
export function withNotify(store, notify) {
  const s = Object.create(store);
  s.update = async (id, fields) => {
    await store.update(id, fields);
    if (fields && PUSHED.includes(fields.status)) await notify(id, fields.status);
  };
  return s;
}

// A test the owner asked for on the website ("Subukan ang abiso") goes to the phone that asked, then is cleared. One
// asked for more than 10 minutes ago (the PC was off) is only cleared: a test that turns up hours later only confuses.
const TEST_FRESH_MS = 10 * 60_000;
export async function sendTests({ store, send, log }, now = Date.now()) {
  const asked = (await store.pushSubscriptions()).filter(s => s.test_requested_at);
  let sent = 0;
  for (const sub of asked) {
    const fresh = now - Date.parse(sub.test_requested_at) < TEST_FRESH_MS;
    if (fresh) sent += await deliver({ store, send, log }, [sub], TEST_MESSAGE);
    await store.clearPushTest(sub.endpoint).catch(e => log?.('push: could not clear a test:', e.message));
  }
  return sent;
}

// The VAPID subject the push services may write to about this sender. A plain https: address, not the owner's email.
export const DEFAULT_SUBJECT = 'https://kwentongbayan.vercel.app';

// Whether the two keys are a VAPID pair: a P-256 private key (32 bytes, base64url) and the public key it makes (65
// bytes). Two keys from different runs of scripts/vapid.mjs would sign pushes every push service refuses.
export function vapidPair(publicKey, privateKey) {
  const b64url = /^[A-Za-z0-9_-]+$/;
  if (!b64url.test(publicKey ?? '') || !b64url.test(privateKey ?? '')) return false;
  try {
    const ecdh = createECDH('prime256v1');
    ecdh.setPrivateKey(Buffer.from(privateKey, 'base64url'));
    return ecdh.getPublicKey().toString('base64url') === publicKey;
  } catch {
    return false;
  }
}

// Push as worker/.env sets it up: { publicKey, notify, notifyCode, sendTests, note }. With no keys, or keys that aren't
// a pair, it sends nothing and `note` is the one line the worker logs about it; the worker runs as before. `log` is for
// sending problems later. `webpush` is the web-push package (tests pass a fake).
export async function pushSetup(env, { store, log, webpush } = {}) {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } = env;
  const subject = env.VAPID_SUBJECT || DEFAULT_SUBJECT;
  const off = reason => ({ publicKey: null, notify: async () => 0, notifyCode: async () => 0, sendTests: async () => 0, note: `${reason}: no phone notifications` });
  if (!publicKey || !privateKey) return off('no VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY in worker/.env');
  if (!vapidPair(publicKey, privateKey)) return off('the VAPID keys in worker/.env are not a pair (make new ones: node scripts/vapid.mjs)');
  if (!/^(https:|mailto:)/.test(subject)) return off('VAPID_SUBJECT in worker/.env must start with https: or mailto:');
  const lib = webpush ?? await import('web-push');
  const vapidDetails = { subject, publicKey, privateKey };
  const send = (sub, payload) => lib.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
    payload, { vapidDetails, TTL: 24 * 3600, urgency: 'high', timeout: 15_000 });
  const deps = { store, send, log };
  return { publicKey, notify: notifier(deps), notifyCode: codeNotifier(deps), sendTests: now => sendTests(deps, now), note: null };
}
