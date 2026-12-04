const CACHE = 'grocio-shell-v4';
const SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/src/styles.css',
  '/src/main.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Network-first for Supabase API calls (never serve stale grocery data
// offline-silently) and for the app shell itself. The shell used to be
// cache-first, which meant a deployed change only ever reached an open tab
// once the CACHE name above was manually bumped — easy to forget, and the
// visible symptom was exactly "refreshing doesn't pick up the change".
// Network-first fixes that: online, a refresh always gets the latest
// deployed file; the cache is only a fallback for offline use, and it's
// kept current by writing every successful network response into it as it
// comes back, not just at install time.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.hostname.endsWith('supabase.co') || url.hostname.endsWith('esm.sh')) {
    event.respondWith(
      fetch(event.request).catch(() => caches.match(event.request))
    );
    return;
  }
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy)).catch(() => {});
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
