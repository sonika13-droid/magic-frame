/* Magic Frame — Service Worker v9
   Strategy: network-first for app code and CDN assets */

const CACHE_NAME = 'magic-frame-v9';
const LOCAL_ASSETS = [
  './',
  './index.html',
  './index%20(1).html',
  './manifest.json',
  './tracking.js',
  './studio.js',
  './icon.svg'
];

// Install: pre-cache local assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(LOCAL_ASSETS).catch((err) => {
        console.warn('[SW] Pre-cache failed (normal in dev):', err);
      });
    })
  );
  self.skipWaiting();
});

// Activate: clean old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k.startsWith("magic-frame-") && k !== CACHE_NAME).map((k) => {
          console.log('[SW] Deleting old cache:', k);
          return caches.delete(k);
        })
      )
    )
  );
  self.clients.claim();
});

// Fetch: route requests
self.addEventListener('fetch', (event) => {
  const url = event.request.url;

  // Skip non-GET requests and chrome-extension requests
  if (event.request.method !== 'GET' || url.startsWith('chrome-extension')) return;

  // Refresh the app shell and code online, with offline fallback.
  const requestUrl = new URL(url);
  const localCode = requestUrl.origin === self.location.origin &&
    (event.request.mode === 'navigate' || requestUrl.pathname.endsWith('.js'));
  const cdnAsset = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(requestUrl.hostname);
  if (localCode || cdnAsset) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response.ok || response.type === 'opaque') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone)).catch(() => {});
          }
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Local assets: cache-first, fallback to network
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (!response || response.status !== 200 || response.type === 'opaque') return response;
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return response;
      });
    })
  );
});
