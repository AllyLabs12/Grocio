const CACHE = 'grocio-shell-v5';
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
// Network-first fixes that in principle, but a plain fetch() still honors
// the *browser's own* HTTP cache underneath this handler — GitHub Pages
// serves static files with a Cache-Control max-age, so for a few minutes
// after a deploy, "go to the network" can still mean "the browser quietly
// hands back what it cached a minute ago" rather than an actual request —
// the exact same symptom, one layer lower, and the reason a refresh could
// still look stale right after pushing. cache: 'no-store' below forces a
// real round-trip for the app's own files every time, so once GitHub
// Pages has actually published the new deploy, the very next refresh gets
// it. (esm.sh/Supabase requests are left on a plain fetch(): esm.sh URLs
// are version-pinned in the import map and never change, so caching them
// is free and correct, and Supabase's own API responses shouldn't be
// written into this cache at all regardless.)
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
    fetch(event.request, { cache: 'no-store' })
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy)).catch(() => {});
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
