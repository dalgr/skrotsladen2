// Everything is kept on the telephone, so the sleigh runs in the woods too. build.sh fills in the list.
const VERSION = 'ebf06540cd86';
const SHELL = ['./', 'style.css', 'app.js', 'files.js', 'voice.js', 'player.js', 'manifest.webmanifest', 'head.ttf', 'body.ttf', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
const NAME = 'skrot-' + VERSION;
self.addEventListener('install', e => {
  e.waitUntil(caches.open(NAME).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    // engine files carry a mark of what is in them, so those that are still in use move along
    const now = await caches.open(NAME);
    const keep = new Set(['land-f4a3188f7c.jpg', 'plain-b1b2d104bb.wasm', 'voice-e835199551.wasm', 'webgl-15c0050282.wasm', 'webgl-4d0d390a42.js', 'webgpu-338c5fd73c.wasm', 'webgpu-f31b0ba99c.js'].map(u => new URL(u, self.registration.scope).href));
    for (const n of await caches.keys()) {
      if (n === NAME || !n.startsWith('skrot-')) continue;
      const old = await caches.open(n);
      for (const r of await old.keys()) if (keep.has(r.url)) await now.put(r, await old.match(r));
      await caches.delete(n);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('message', e => {
  e.waitUntil((async () => {
    const c = await caches.open(NAME);
    for (const u of e.data.keep ?? []) if (!await c.match(new URL(u, self.registration.scope).href)) await c.add(u);
    for (const p of await self.clients.matchAll()) p.postMessage('kept');
  })());
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(NAME);
    const key = e.request.mode === 'navigate' ? new URL('./', self.registration.scope).href : u.origin + u.pathname;
    const hit = await cache.match(key);
    if (hit) return hit;
    const r = await fetch(e.request);
    if (r.ok) e.waitUntil(cache.put(key, r.clone()));
    return r;
  })());
});
