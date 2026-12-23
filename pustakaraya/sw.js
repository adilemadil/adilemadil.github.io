/* Pustaka Raya service worker. Menyimpan kerangka aplikasi dan katalog bawaan; data lain diambil langsung dari sumbernya. */
const VERSION = 'pustakaraya-v3';
const SHELL = ['./', 'config.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await Promise.all(SHELL.map(async u => { const r = await fetch(u, { cache: 'reload' }); if (r.ok) await c.put(u, r); }));
    await self.skipWaiting();
  })());
});

// Satu domain dipakai bersama SakuIGD, OrthoKlas, dan Mini Pocket: hapus hanya kerangka lama milik sendiri.
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (/^pustakaraya-v\d+$/.test(k) && k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

const fresh = async (req, key) => {
  const c = await caches.open(VERSION);
  const net = fetch(req, { cache: 'no-cache' }).then(async r => { if (r && r.ok) await c.put(key, r.clone()); return r; });
  const saved = await c.match(key);
  if (!saved) return net;
  const slow = new Promise(ok => setTimeout(() => ok(saved), 3000));
  return Promise.race([net.then(r => r && r.ok ? r : saved), slow]).catch(() => saved);
};

// katalog bawaan: pakai salinan tersimpan, sambil memeriksa versi baru di belakang layar
const KATALOG = 'pustakaraya-katalog';
const daftar = async (req, e) => {
  const c = await caches.open(KATALOG), url = new URL(req.url), saved = await c.match(req.url);
  const net = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(async r => {
    if (r.ok) { for (const k of await c.keys()) if (new URL(k.url).pathname === url.pathname && k.url !== req.url) await c.delete(k); await c.put(req.url, r.clone()); }
    return r;
  });
  if (saved) { e.waitUntil(net.catch(() => { })); return saved; }
  return net.then(async r => r.ok ? r : (await c.match(req.url, { ignoreSearch: true })) || r).catch(async x => { const s = await c.match(req.url, { ignoreSearch: true }); if (s) return s; throw x; });
};

self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL('./', location).pathname)) return;
  if (req.mode === 'navigate') return e.respondWith(fresh(new Request(u.pathname + u.search, { credentials: 'same-origin' }), './'));
  if (/\/katalog-\w+\.json$/.test(u.pathname)) return e.respondWith(daftar(req, e));
  if (u.pathname.endsWith('/config.js')) return e.respondWith(fresh(req, 'config.js'));
  e.respondWith(caches.open(VERSION).then(async c => (await c.match(req, { ignoreSearch: true })) || fetch(req)));
});
