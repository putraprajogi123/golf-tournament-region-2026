/* Service worker — Golf Tournament Region 2026
 * Menyimpan aplikasi & 18 gambar hole di HP agar tetap jalan saat sinyal lemah.
 * Naikkan VERSION setiap kali ada perubahan file supaya HP mengambil versi baru.
 */
const VERSION = 'gtr26-v3';
const ASSETS = [
  './',
  'index.html',
  'app.js',
  'scoring.js',
  'config.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
  'holes/hole01.jpg',
  'holes/hole02.jpg',
  'holes/hole03.jpg',
  'holes/hole04.jpg',
  'holes/hole05.jpg',
  'holes/hole06.jpg',
  'holes/hole07.jpg',
  'holes/hole08.jpg',
  'holes/hole09.jpg',
  'holes/hole10.jpg',
  'holes/hole11.jpg',
  'holes/hole12.jpg',
  'holes/hole13.jpg',
  'holes/hole14.jpg',
  'holes/hole15.jpg',
  'holes/hole16.jpg',
  'holes/hole17.jpg',
  'holes/hole18.jpg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // API Apps Script: selalu langsung ke jaringan (jangan di-cache)
  if (url.hostname.endsWith('google.com') || url.hostname.endsWith('googleusercontent.com')) return;

  // Google Fonts: cache saat pertama dimuat
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(
      caches.open(VERSION + '-fonts').then((c) =>
        c.match(req).then((hit) => hit || fetch(req).then((res) => { c.put(req, res.clone()); return res; }))
      )
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Halaman & file kode: coba jaringan dulu (agar update terbaru), kalau gagal pakai cache
  const isCode = req.mode === 'navigate' || /\.(html|js|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/');
  if (isCode) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html')))
    );
    return;
  }

  // Gambar & ikon: cache dulu
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});
