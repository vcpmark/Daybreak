// Network first, so updates show up right away; saved copy when offline. Raise the number when files are added or removed.
const CACHE = 'daybreak-v2';
const A = ['asphalt.webp', 'asphalt_nr.webp', 'wear.webp', 'grass.webp', 'dirt.webp', 'noise.webp', 'car_ao.webp', 'tread.webp', 'leaf_aspen.webp', 'leaf_oak.webp', 'leaf_ash.webp', 'leaf_pine.webp', 'bark_birch.webp', 'bark_oak.webp', 'sky.jpg', 'car.bin', 'trees.bin', 'env.hdr'];
const FILES = ['./', 'index.html', 'arcade.js', 'manifest.webmanifest', 'lib/three.module.min.js', ...['main', 'util', 'track', 'look', 'world', 'car', 'post', 'sound'].map(f => `src/${f}.js`), ...A.map(f => 'assets/' + f), 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('daybreak-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./'))));
});
