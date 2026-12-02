// Service worker: lets Steady be installed as an app. No notifications, no offline data caching.
const ICON = "/steady/icons/icon-192.png";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open("steady-icons-v1").then((c) => c.add(ICON)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  // Drop any push subscription left over from earlier versions.
  event.waitUntil(
    self.registration.pushManager
      .getSubscription()
      .then((s) => s && s.unsubscribe())
      .catch(() => {})
      .then(() => self.clients.claim()),
  );
});
