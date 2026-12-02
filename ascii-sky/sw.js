// Offline support: network first (so updates arrive), falling back to the cache.
const CACHE = 'ascii-sky-v1';
const ASSETS = [
  './', 'index.html', 'styles.css', 'icon.svg', 'manifest.webmanifest',
  'js/app.js', 'js/catalog.js', 'js/glyphs.js', 'js/mathx.js', 'js/orientation.js', 'js/render.js', 'js/sky.js',
  'vendor/astronomy.js', 'vendor/geomag.js',
  'data/stars.bin', 'data/lines.json', 'data/info.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || Promise.reject(new Error('offline')))),
  );
});
