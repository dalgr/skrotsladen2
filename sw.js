// Everything is kept on the telephone, so the sleigh runs in the woods too. build.sh fills in the list.
const VERSION = '8fa77675bf00';
const SHELL = ['./', 'style.css', 'app.js', 'files.js', 'voice.js', 'player.js', 'manifest.webmanifest', 'head.ttf', 'body.ttf', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
const NAME = 'skrot-' + VERSION;
self.addEventListener('install', e => {
  e.waitUntil(caches.open(NAME).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    // engine files carry a mark of what is in them, so those that are still in use move along
    const now = await caches.open(NAME);
    const keep = new Set(['land-ed32b95227.jpg', 'plain-7414e7bff5.wasm', 'voice-19a0d950f3.wasm', 'webgl-d8a4ffbe66.wasm', 'webgl-ed6f656c9e.js', 'webgpu-a50cd4f0cc.js', 'webgpu-e82a82ad39.wasm'].map(u => new URL(u, self.registration.scope).href));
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
