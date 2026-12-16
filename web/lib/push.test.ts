// node --test lib/push.test.ts   (Node strips the types itself)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { PUSH_TEXT, keepPush, keyBytes, parseSubscription, pushSupported, pushView, readPush, sameKey, showPrompt, testSent, turnOff,
  turnOn, type PushNav, type PushPermission } from './push.ts';

// A VAPID public key as the PC publishes it (65 bytes, base64url).
const KEY = 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM';
const OTHER = Buffer.alloc(65, 9).toString('base64url');
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc:123';
const SUB = { endpoint: ENDPOINT, expirationTime: null, keys: { p256dh: 'BFq_k3y-1', auth: 'aUth_2' } };

test('the key goes to the browser as its bytes, and a subscription made with it is recognised', () => {
  const bytes = keyBytes(KEY);
  assert.equal(bytes.length, 65);
  assert.deepEqual(Buffer.from(bytes), Buffer.from(KEY, 'base64url'));
  assert.equal(sameKey(bytes.buffer, KEY), true);
  assert.equal(sameKey(keyBytes(OTHER).buffer, KEY), false, 'new keys on the PC: subscribe again');
  assert.equal(sameKey(null, KEY), false);
  assert.equal(sameKey(bytes.buffer, ''), false);
});

test("the browser's subscription is checked before it is saved", () => {
  assert.deepEqual(parseSubscription(SUB), { endpoint: ENDPOINT, p256dh: 'BFq_k3y-1', auth: 'aUth_2' });
  for (const bad of [null, undefined, 'x', {}, { ...SUB, endpoint: 'http://push.example/x' }, { ...SUB, endpoint: 'not a url' },
    { ...SUB, endpoint: `https://x.example/${'a'.repeat(1000)}` }, { ...SUB, keys: {} }, { ...SUB, keys: { p256dh: 'a b', auth: 'c' } },
    { ...SUB, keys: { p256dh: 'a', auth: 'c'.repeat(101) } }, { ...SUB, keys: { p256dh: 5, auth: 'c' } }]) {
    assert.equal(parseSubscription(bad), null, JSON.stringify(bad));
  }
});

test('what the switch shows on this phone', () => {
  const s = { supported: true, key: KEY, permission: 'default' as NotificationPermission, subscribed: false };
  assert.equal(pushView({ ...s, supported: false }), 'unsupported');
  assert.equal(pushView({ ...s, key: null }), 'no-key');
  assert.equal(pushView({ ...s, permission: 'denied' }), 'denied');
  assert.equal(pushView(s), 'off');
  assert.equal(pushView({ ...s, permission: 'granted' }), 'off', 'allowed, but this phone has no subscription');
  assert.equal(pushView({ ...s, permission: 'granted', subscribed: true }), 'on');
  for (const v of ['unsupported', 'no-key', 'denied', 'off', 'on'] as const) assert.ok(PUSH_TEXT[v].length > 20);
  assert.match(PUSH_TEXT.denied, /Site settings/);
});

test('the prompt on the reel list shows once, only while the browser has not asked yet', () => {
  assert.equal(showPrompt('off', 'default', false), true);
  assert.equal(showPrompt('off', 'default', true), false, 'answered before');
  assert.equal(showPrompt('off', 'granted', false), false, 'allowed already: the Account page has the switch');
  assert.equal(showPrompt('denied', 'denied', false), false);
  assert.equal(showPrompt('no-key', 'default', false), false, 'the PC has no keys yet');
  assert.equal(showPrompt('on', 'granted', false), false);
});

test('the test button says whether the PC can send it now', () => {
  assert.match(testSent(true), /30 segundo/);
  assert.match(testSent(false), /Naka-off ang PC/);
});

test('push is offered only where the browser has a service worker, PushManager and Notification', () => {
  assert.equal(pushSupported({ navigator: { serviceWorker: {} }, PushManager: class {}, Notification: class {} }), true);
  assert.equal(pushSupported({ navigator: {}, PushManager: class {}, Notification: class {} }), false);
  assert.equal(pushSupported({ navigator: { serviceWorker: {} }, Notification: class {} }), false);
  assert.equal(pushSupported(undefined), false);
});

// A browser with a fake service worker and push manager.
function fakeBrowser({ permission = 'default' as NotificationPermission, answer = 'granted' as NotificationPermission, existing = null as null | { key: string; endpoint: string } } = {}) {
  const calls: string[] = [];
  const sub = (key: string, endpoint: string) => ({
    endpoint, options: { applicationServerKey: keyBytes(key).buffer },
    toJSON: () => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } }),
    unsubscribe: async () => { calls.push(`unsubscribe ${endpoint}`); current = null; return true; },
  });
  let current = existing ? sub(existing.key, existing.endpoint) : null;
  const reg = { pushManager: {
    getSubscription: async () => current,
    subscribe: async (o: PushSubscriptionOptionsInit) => {
      calls.push(`subscribe ${o.userVisibleOnly} ${Buffer.from(o.applicationServerKey as Uint8Array).toString('base64url')}`);
      current = sub(Buffer.from(o.applicationServerKey as Uint8Array).toString('base64url'), 'https://fcm.googleapis.com/fcm/send/new');
      return current;
    },
  } };
  let registered = false;
  const nav: PushNav = { serviceWorker: {
    register: async (url, o) => { calls.push(`register ${url} ${o.scope} ${o.updateViaCache}`); registered = true; return reg; },
    get ready() { calls.push('ready'); return Promise.resolve(reg); },
    getRegistration: async () => (registered || existing ? reg : undefined),
  } };
  const perm: PushPermission = { permission, requestPermission: async () => { calls.push('ask'); perm.permission = answer; return answer; } };
  const saved: unknown[] = [];
  const save = async (s: unknown) => { saved.push(s); return null; };
  return { nav, perm, calls, saved, save };
}

test('"I-on ang abiso": asks, registers the service worker, subscribes with the PC\'s key and saves the phone', async () => {
  const b = fakeBrowser();
  const r = await turnOn({ key: KEY, nav: b.nav, perm: b.perm, save: b.save });
  assert.deepEqual(r, { permission: 'granted', endpoint: 'https://fcm.googleapis.com/fcm/send/new' });
  assert.deepEqual(b.calls, ['ask', 'register /sw.js / none', 'ready', `subscribe true ${KEY}`]);
  assert.deepEqual(b.saved, [{ endpoint: 'https://fcm.googleapis.com/fcm/send/new', keys: { p256dh: 'p', auth: 'a' } }]);
});

test('"I-on ang abiso": a refusal subscribes nothing; a phone already subscribed with older keys subscribes again', async () => {
  const no = fakeBrowser({ answer: 'denied' });
  assert.deepEqual(await turnOn({ key: KEY, nav: no.nav, perm: no.perm, save: no.save }), { permission: 'denied' });
  assert.deepEqual(no.calls, ['ask']);
  assert.equal(no.saved.length, 0);

  const old = fakeBrowser({ permission: 'granted', existing: { key: OTHER, endpoint: 'https://fcm.googleapis.com/fcm/send/old' } });
  await turnOn({ key: KEY, nav: old.nav, perm: old.perm, save: old.save });
  assert.deepEqual(old.calls, ['register /sw.js / none', 'ready', 'unsubscribe https://fcm.googleapis.com/fcm/send/old', `subscribe true ${KEY}`]);

  const same = fakeBrowser({ permission: 'granted', existing: { key: KEY, endpoint: ENDPOINT } });
  const r = await turnOn({ key: KEY, nav: same.nav, perm: same.perm, save: same.save });
  assert.equal(r.endpoint, ENDPOINT, 'the same subscription, saved again');
  assert.ok(!same.calls.some(c => c.startsWith('subscribe') || c.startsWith('unsubscribe')));
});

test('a save the server refused is reported', async () => {
  const b = fakeBrowser({ permission: 'granted' });
  const r = await turnOn({ key: KEY, nav: b.nav, perm: b.perm, save: async () => ({ error: 'Hindi na-save. Subukan ulit.' }) });
  assert.equal(r.error, 'Hindi na-save. Subukan ulit.');
});

test('"I-off": the PC forgets the phone, then the browser does', async () => {
  const b = fakeBrowser({ permission: 'granted', existing: { key: KEY, endpoint: ENDPOINT } });
  const forgot: string[] = [];
  await turnOff({ nav: b.nav, forget: async e => { forgot.push(e); b.calls.push('forget'); } });
  assert.deepEqual(forgot, [ENDPOINT]);
  assert.deepEqual(b.calls, ['forget', `unsubscribe ${ENDPOINT}`]);
  assert.equal((await readPush(b.nav, b.perm)).subscription, null);
});

test('opening a page keeps a phone that turned notifications on subscribed and saved, and never asks by itself', async () => {
  const on = fakeBrowser({ permission: 'granted', existing: { key: OTHER, endpoint: 'https://fcm.googleapis.com/fcm/send/old' } });
  assert.equal(await keepPush({ key: KEY, nav: on.nav, perm: on.perm, save: on.save, choice: 'on' }), 'https://fcm.googleapis.com/fcm/send/new');
  assert.equal(on.saved.length, 1);
  for (const [why, b, choice, key] of [
    ['turned off here', fakeBrowser({ permission: 'granted' }), 'off', KEY],
    ['never turned on here', fakeBrowser({ permission: 'granted' }), null, KEY],
    ['permission not given', fakeBrowser({ permission: 'default' }), 'on', KEY],
    ['the PC has no key', fakeBrowser({ permission: 'granted' }), 'on', null],
  ] as const) {
    assert.equal(await keepPush({ key, nav: b.nav, perm: b.perm, save: b.save, choice }), null, why);
    assert.deepEqual(b.calls, [], why);
  }
});

// The service worker itself (public/sw.js), run with a fake `self`.
function serviceWorker() {
  const on: Record<string, (e: unknown) => void> = {};
  const shown: { title: string; options: NotificationOptions & { renotify?: boolean } }[] = [];
  const opened: string[] = [], focused: string[] = [];
  let windows: { url: string; focus: () => void }[] = [];
  const self = {
    location: { origin: 'https://kwentongbayan.vercel.app' },
    addEventListener: (type: string, fn: (e: unknown) => void) => { on[type] = fn; },
    skipWaiting: () => {},
    registration: { showNotification: async (title: string, options: NotificationOptions) => { shown.push({ title, options }); } },
    clients: {
      claim: async () => {},
      matchAll: async () => windows,
      openWindow: async (url: string) => { opened.push(url); },
    },
  };
  vm.runInNewContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), { self, URL });
  const waits: Promise<unknown>[] = [];
  const fire = async (type: string, event: object) => {
    on[type]({ ...event, waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
  };
  const data = (v: string) => ({ json: () => JSON.parse(v), text: () => v });
  const setWindows = (urls: string[]) => { windows = urls.map(url => ({ url, focus: () => { focused.push(url); } })); };
  return { fire, data, shown, opened, focused, setWindows };
}

test('the service worker shows the PC\'s notification, the same reel\'s news replacing the last', async () => {
  const sw = serviceWorker();
  await sw.fire('push', { data: sw.data(JSON.stringify({ title: 'Kwentong Bayan', body: 'Tapos na ang video: Alamat ng Pinya',
    url: '/reels/abc', tag: 'reel-abc' })) });
  assert.equal(sw.shown[0].title, 'Kwentong Bayan');
  assert.equal(sw.shown[0].options.body, 'Tapos na ang video: Alamat ng Pinya');
  assert.equal(sw.shown[0].options.tag, 'reel-abc');
  assert.equal(sw.shown[0].options.renotify, true);
  assert.equal(sw.shown[0].options.icon, '/icon.png');
  assert.equal((sw.shown[0].options.data as { url: string }).url, '/reels/abc');
  await sw.fire('push', { data: sw.data('plain words') });
  assert.equal(sw.shown[1].title, 'Kwentong Bayan');
  assert.equal(sw.shown[1].options.body, 'plain words');
  assert.equal(sw.shown[1].options.tag, undefined, 'no tag: renotify must not be set either');
  await sw.fire('push', { data: null });
  assert.equal(sw.shown.length, 3, 'a push always shows something (Chrome requires it)');
});

test('tapping the notification opens the reel, or brings its open tab forward; never another site', async () => {
  const sw = serviceWorker();
  const tap = (url: unknown) => sw.fire('notificationclick', { notification: { data: { url }, close: () => {} } });
  await tap('/reels/abc');
  assert.deepEqual(sw.opened, ['https://kwentongbayan.vercel.app/reels/abc']);
  sw.setWindows(['https://kwentongbayan.vercel.app/reels/abc']);
  await tap('/reels/abc');
  assert.deepEqual(sw.focused, ['https://kwentongbayan.vercel.app/reels/abc']);
  sw.setWindows([]);
  await tap('https://evil.example/phish');
  await tap('//evil.example/x');
  await tap(undefined);
  assert.deepEqual(sw.opened.slice(1), ['https://kwentongbayan.vercel.app/', 'https://kwentongbayan.vercel.app/', 'https://kwentongbayan.vercel.app/']);
});
