// Migration-only worker: no fetch handler and no offline caching.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const suffix = self.registration.scope;
    for (const key of await caches.keys()) {
      if ((key.startsWith('workbox-precache-') && key.endsWith(suffix)) ||
          key === 'google-fonts-cache' || key === 'gstatic-fonts-cache') {
        await caches.delete(key);
      }
    }
    await self.registration.unregister();
  })());
});
