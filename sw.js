/* Al-Bir offline shell.
   Rule: while online you always get the newest build (network first for the page,
   the game script and the HTML). When the network is gone you get the last good
   copy. Bump VERSION whenever the shipped assets change so old copies are purged. */
const VERSION = 'v2';
const CACHE = 'al-ism-al-naqes-' + VERSION;
const ASSETS = [
  './',
  './index.html',
  './city.js',
  './lib1.js',
  './lib2.js',
  './lib3.js',
  './voice/voice/v1.b64',
  './voice/voice/v2.b64',
  './voice/voice/v3.b64',
  './voice/voice/v4.b64',
  './voice/voice/v5.b64',
  './voice/voice/oldman.b64',
  './voice/voice/huda.b64',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const fresh = req.mode === 'navigate'
    || /\/index\.html$/.test(url.pathname)
    || /\/city\.js$/.test(url.pathname);

  if (fresh) {
    e.respondWith((async () => {
      try {
        // do not let a slow network hold the phone on a blank screen
        const r = await Promise.race([
          fetch(req, { cache: 'no-store' }),
          new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 6000)),
        ]);
        if (r && r.ok) {
          const c = await caches.open(CACHE);
          c.put(req, r.clone());
          if (req.mode === 'navigate') c.put(new Request('./index.html'), r.clone());
        }
        return r;
      } catch (err) {
        const c = await caches.open(CACHE);
        const hit = await c.match(req, { ignoreSearch: true });
        if (hit) return hit;
        return (await c.match('./index.html')) || Response.error();
      }
    })());
    return;
  }

  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const r = await fetch(req);
      if (r && r.ok) c.put(req, r.clone());
      return r;
    } catch (err) {
      return Response.error();
    }
  })());
});
