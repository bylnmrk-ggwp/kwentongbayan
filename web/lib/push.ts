// Phone notifications (Web Push), the website's side. The PC sends them (worker/lib/notify.mjs) to every phone that
// turned them on here; this phone's service worker (public/sw.js) shows them, and a tap opens the reel. The PC
// publishes the VAPID public key it signs with (worker_status.push_key), and the phone subscribes with exactly that
// key, so the two can never disagree; the private key never leaves the PC.

// The key as the browser's pushManager.subscribe wants it: the bytes of the base64url text.
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

// Whether a subscription was made with this key (its options.applicationServerKey). New keys on the PC mean the phone
// must subscribe again, which the website does by itself.
export function sameKey(current: ArrayBuffer | null | undefined, key: string): boolean {
  if (!current || !key) return false;
  const a = new Uint8Array(current), b = keyBytes(key);
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

// A subscription as it is saved (supabase/migrations/20261216100000_push_notifications.sql).
export type SavedSubscription = { endpoint: string; p256dh: string; auth: string };

const B64URL = /^[A-Za-z0-9_-]+=*$/;

// The browser's subscription (PushSubscription.toJSON()), checked before it is saved: an https address of at most 1000
// characters and both keys. null when it isn't one.
export function parseSubscription(value: unknown): SavedSubscription | null {
  const v = (value ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  const { endpoint } = v, p256dh = v.keys?.p256dh, auth = v.keys?.auth;
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || typeof p256dh !== 'string' || typeof auth !== 'string') return null;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (!B64URL.test(p256dh) || p256dh.length > 200 || !B64URL.test(auth) || auth.length > 100) return null;
  return { endpoint, p256dh, auth };
}

// What the notification switch shows on this phone.
//   unsupported: the browser can't get notifications (an old one, or an iPhone outside the home screen)
//   no-key:      the PC hasn't set notifications up (no VAPID keys in worker/.env, or it hasn't started since)
//   denied:      the owner blocked notifications for the site; only Chrome's site settings can undo that
//   off / on:    this phone gets them or not
export type PushView = 'unsupported' | 'no-key' | 'denied' | 'off' | 'on';

export function pushView(s: { supported: boolean; key: string | null; permission: NotificationPermission; subscribed: boolean }): PushView {
  if (!s.supported) return 'unsupported';
  if (!s.key) return 'no-key';
  if (s.permission === 'denied') return 'denied';
  return s.permission === 'granted' && s.subscribed ? 'on' : 'off';
}

export const PUSH_TEXT: Record<PushView, string> = {
  unsupported: 'Hindi kaya ng browser na ito ang abiso. Buksan ang studio sa Chrome ng Android phone mo.',
  'no-key': 'Hindi pa naka-set up sa PC ang abiso. Kapag naka-set up na at naka-on ang PC, dito mo ito i-o-on.',
  denied: 'Naka-block ang abiso para sa site na ito. Sa Chrome: ⋮ › Settings › Site settings › Notifications, hanapin ang studio at piliin ang Allow. Pagkatapos, i-reload ang page.',
  off: 'Padadalhan ka ng abiso sa phone na ito kapag handa na ang script, tapos na ang video, o may problema, kahit sarado ang studio.',
  on: 'Naka-on ang abiso sa phone na ito. Darating ito kapag handa na ang script, tapos na ang video, o may problema.',
};

// This phone's choice, kept in the browser: 'on' after the owner turned notifications on here (so the website keeps
// the subscription saved and renews it after new keys), 'off' after they turned them off (so nothing turns them on
// again by itself). The one-time prompt on the reel list remembers it was answered.
export const PUSH_CHOICE = 'kb-push';
export const PROMPT_ANSWERED = 'kb-push-prompt';

// The gentle prompt on the reel list shows once: only while notifications could be turned on here and the browser
// hasn't asked yet, and never again once answered.
export const showPrompt = (view: PushView, permission: NotificationPermission, answered: boolean) =>
  view === 'off' && permission === 'default' && !answered;

// What the test button says once the PC has the request.
export const testSent = (pcOnline: boolean) => pcOnline
  ? 'Ipinadala na sa PC. Darating ang abiso sa phone na ito sa loob ng mga 30 segundo.'
  : 'Naka-off ang PC mo, kaya hindi pa maipadala. Darating ito pag naka-on na ang PC (sa loob ng 10 minuto).';

// --- In the browser. The browser's objects come in as arguments, so tests can pass fakes (lib/push.test.ts). ---

type PushSub = { endpoint: string; options?: { applicationServerKey?: ArrayBuffer | null }; toJSON(): unknown; unsubscribe(): Promise<boolean> };
type PushReg = { pushManager: { getSubscription(): Promise<PushSub | null>; subscribe(o: PushSubscriptionOptionsInit): Promise<PushSub> } };
export type PushNav = { serviceWorker: { register(url: string, o: RegistrationOptions): Promise<unknown>; ready: Promise<PushReg>;
  getRegistration(scope?: string): Promise<PushReg | undefined> } };
export type PushPermission = { permission: NotificationPermission; requestPermission(): Promise<NotificationPermission> };
type Save = (subscription: unknown) => Promise<{ error?: string } | null>;

// Whether this browser can get push notifications at all.
export const pushSupported = (w: { navigator?: object; PushManager?: unknown; Notification?: unknown } | undefined) =>
  !!w?.navigator && 'serviceWorker' in w.navigator && !!w.PushManager && !!w.Notification;

// The permission and this phone's subscription, as the page opens. No service worker yet means no subscription.
export async function readPush(nav: PushNav, perm: PushPermission): Promise<{ permission: NotificationPermission; subscription: PushSub | null }> {
  const reg = await nav.serviceWorker.getRegistration('/');
  return { permission: perm.permission, subscription: (await reg?.pushManager.getSubscription()) ?? null };
}

// Subscribes with the PC's key (a subscription made with older keys is dropped first) and saves it.
async function subscribeAndSave(key: string, nav: PushNav, save: Save): Promise<{ endpoint: string; error?: string }> {
  await nav.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
  const reg = await nav.serviceWorker.ready;                  // subscribing needs the worker active, not only registered
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub.options?.applicationServerKey, key)) {
    await sub.unsubscribe().catch(() => false);
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
  const saved = await save(sub.toJSON());
  return { endpoint: sub.endpoint, ...(saved?.error && { error: saved.error }) };
}

// "I-on ang abiso sa phone": asks the browser's permission (on the owner's tap), then subscribes and saves.
export async function turnOn({ key, nav, perm, save }: { key: string; nav: PushNav; perm: PushPermission; save: Save }):
  Promise<{ permission: NotificationPermission; endpoint?: string; error?: string }> {
  const permission = perm.permission === 'granted' ? 'granted' : await perm.requestPermission();
  if (permission !== 'granted') return { permission };
  return { permission, ...(await subscribeAndSave(key, nav, save)) };
}

// "I-off": the PC stops sending here, and the browser forgets the subscription.
export async function turnOff({ nav, forget }: { nav: PushNav; forget: (endpoint: string) => Promise<unknown> }) {
  const sub = await (await nav.serviceWorker.getRegistration('/'))?.pushManager.getSubscription();
  if (!sub) return;
  await forget(sub.endpoint);
  await sub.unsubscribe();
}

// When a page opens on a phone that turned notifications on here: keeps it subscribed with the PC's current key, and
// saved (the PC drops a phone the push service calls gone). Never asks for permission; does nothing after "I-off".
export async function keepPush({ key, nav, perm, save, choice }: { key: string | null; nav: PushNav; perm: PushPermission; save: Save;
  choice: string | null }): Promise<string | null> {
  if (choice !== 'on' || perm.permission !== 'granted' || !key) return null;
  return (await subscribeAndSave(key, nav, save)).endpoint;
}
