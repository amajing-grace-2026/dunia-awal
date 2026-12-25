// Service worker Dunia Awal — jaringan dulu, simpanan dipakai saat offline.
// Naikkan CACHE setiap rilis, bersama ?v= di index.html.
const CACHE = 'dunia-awal-v14';
const JS = ['data', 'world', 'sim', 'penjaga', 'tujuan', 'atlas', 'gl', 'render', 'ui-penjaga', 'ui-tujuan', 'suara', 'kartu', 'ui'];
const CORE = ['./', './manifest.webmanifest', './brand/logo-kecil-gelap.svg', './brand/ikon-192.png', './brand/ikon-512.png', ...JS.map(f => `./js/${f}.js?v=14`)];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // Cache Storage dipakai bersama semua aplikasi di origin ini: hapus hanya simpanan lama milik sendiri
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => /^dunia-awal-v\d+$/.test(k) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(new URL('./', location).pathname)) return;
  const nav = req.mode === 'navigate';
  const simpan = () => caches.match(nav ? './' : req, { cacheName: CACHE, ignoreSearch: nav });
  // no-cache = tanya server dulu, supaya rilis baru tidak tertahan simpanan peramban (GitHub Pages: 10 menit)
  e.respondWith(
    fetch(req.url, { cache: 'no-cache' }).then(res => {
      if (res.ok && !nav) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy))); }
      return res.ok ? res : simpan().then(hit => hit || res);
    }).catch(() => simpan().then(hit => hit || Response.error()))
  );
});
