// The offline copy of the game, for the home-screen install. build.mjs writes this file to sw.js with the
// build's version stamped in (0307927a10e7), so every release build makes a new service worker and a new
// cache; nobody has to bump anything by hand.
// The game itself (index.html) is fetched fresh from the network on every launch when there's a signal,
// so a push is picked up the next time the game opens; with no signal, or a very slow one, the cached copy
// starts instead (and the fresh one, if it arrives later, is kept for next time).
const VERSION = '0307927a10e7';
const CACHE = 'headcount-' + VERSION;
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => Promise.all(FILES.map((u) => fetch(u, { cache: 'no-cache' }).then((r) => { if (r.ok) return c.put(u, r); }).catch(() => {}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('headcount-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
const isGame = (url) => /\/(index\.html)?$/.test(url.pathname);
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate' || isGame(url)) { e.respondWith(game(url)); return; }
  e.respondWith(caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }))));
});
async function game(url) {
  const c = await caches.open(CACHE);
  const fresh = fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' }).then((r) => { if (r.ok) c.put('./index.html', r.clone()); return r; });
  const slow = new Promise((res) => setTimeout(res, 5000, null));
  try {
    const r = await Promise.race([fresh, slow]);
    if (r && r.ok) return r;
  } catch (err) { /* offline */ }
  return (await c.match('./index.html')) || fresh;
}
