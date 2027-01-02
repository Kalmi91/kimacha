// The notification of the daily reminder (lib/webPush.ts). It has no fetch handler on purpose: it never stands between the app and the
// network, so it cannot serve an old version. The push has no text in it: the app stores the text here in the learner's language.
const STORE = 'kimacha-reminder';
const TEXT = '/reminder-text';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

async function storedText() {
  try {
    const found = await (await caches.open(STORE)).match(TEXT);
    return found ? (await found.json()).body : undefined;
  } catch {
    return undefined;
  }
}

self.addEventListener('push', (event) => {
  event.waitUntil(
    storedText().then((body) =>
      self.registration.showNotification('Kimacha', { body: body || 'Your words are waiting. A short round is enough.', icon: '/apple-touch-icon.png', tag: 'kimacha-reminder' }),
    ),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((open) => (open.length > 0 ? open[0].focus() : self.clients.openWindow('/?src=push'))),
  );
});
