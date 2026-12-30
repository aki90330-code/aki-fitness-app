// 有網路就用最新版，沒網路（健身房地下室）改用上次存下來的版本。
const CACHE = 'aki-fitness';
const FILES = ['./', 'style.css', 'manifest.webmanifest', 'js/app.js', 'js/lib.js', 'js/store.js', 'js/rest.js', 'js/exercises.js', 'js/figure.js', 'js/machines.js', 'js/machines-more.js', 'js/moves.js', 'js/move-view.js', 'js/machine-guide.js', 'js/organize.js', 'js/body.js', 'js/calendar.js', 'js/photo.js', 'js/run-ai.js', 'js/cardio.js', 'js/plan.js', 'js/sync.js', 'js/cloud.js', 'js/config.js',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request, { cache: 'no-cache', signal: AbortSignal.timeout(5000) });
      if (res.ok) await cache.put(e.request, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
