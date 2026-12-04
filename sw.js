const CACHE_NAME = 'little-big-math-v1';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './word-problems.html',
  './brackets.html',
  './combinations.html',
  './multiply-divide.html',
  './area-perimeter.html',
  './fractions.html',
  './geometry.html',
  './measurement.html',
  './data-coding.html',
  './probability.html',
  './styles.css',
  './word-problems.css',
  './brackets.css',
  './combinations.css',
  './multiply-divide.css',
  './area-perimeter.css',
  './fractions.css',
  './geometry.css',
  './measurement.css',
  './data-coding.css',
  './probability.css',
  './nav.js',
  './app.js',
  './brackets.js',
  './combinations.js',
  './multiply-divide.js',
  './area-perimeter.js',
  './fractions.js',
  './geometry-model.js',
  './geometry.js',
  './measurement.js',
  './data-coding.js',
  './probability.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Never cache cross-origin requests or /api/* cloud sync endpoints
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // Network-first with cache fallback so updates arrive immediately when online,
  // while the entire playground still loads offline.
  event.respondWith(
    fetch(req)
      .then(resp => {
        if (resp && resp.ok && resp.type === 'basic') {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, copy)).catch(() => {});
        }
        return resp;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true }).then(cached => {
          if (cached) return cached;
          if (req.mode === 'navigate') return caches.match('./index.html');
          return new Response('', { status: 503, statusText: 'Offline' });
        })
      )
  );
});
