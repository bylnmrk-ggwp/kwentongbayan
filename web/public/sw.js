// The studio's service worker. It shows the phone notifications the PC sends (worker/lib/notify.mjs) and opens the
// reel's page when one is tapped, even with the studio closed. It does nothing else: no caching, so the studio always
// loads fresh. components/PushToggle.tsx registers it when the owner turns notifications on (lib/push.ts).

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

const text = v => (typeof v === 'string' ? v : '');

function message(data) {
  if (!data) return {};
  try {
    const m = data.json();
    return m && typeof m === 'object' ? m : {};
  } catch {
    return { body: data.text() };
  }
}

self.addEventListener('push', event => {
  const m = message(event.data);
  const tag = text(m.tag);
  event.waitUntil(self.registration.showNotification(text(m.title) || 'Kwentong Bayan', {
    body: text(m.body),
    icon: '/icon.png',
    lang: 'fil',
    ...(tag && { tag, renotify: true }),     // the same reel's next news replaces the last, and still buzzes
    data: { url: text(m.url) || '/' },
  }));
});

// Only a page of the studio itself is ever opened, whatever the message says.
function target(url) {
  const home = `${self.location.origin}/`;
  try {
    const u = new URL(url || '/', self.location.origin);
    return u.origin === self.location.origin ? u.href : home;
  } catch {
    return home;
  }
}

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = target(event.notification.data && event.notification.data.url);
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(open => {
    const here = open.find(w => w.url === url);
    return here ? here.focus() : self.clients.openWindow(url);
  }));
});
