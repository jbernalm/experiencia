// Experiencia · funcionamiento sin conexión
// En cada cambio de la app hay que subir VERSION (v1, v2, v3…).
const VERSION = 'v3';
const CACHE = 'experiencia-' + VERSION;
const ARCHIVOS = [
  './', './index.html', './styles.css', './cripto.js', './db.js', './modelo.js', './imagenes.js', './sync.js', './notion.js',
  './bloqueo.js', './vistas.js', './editores.js', './ajustes.js', './app.js',
  './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('experiencia-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return; // el script de Google va directo
  e.respondWith(
    caches.match(r, { ignoreSearch: true, cacheName: CACHE }).then(c => c || (r.mode === 'navigate' ? caches.match('./index.html', { cacheName: CACHE }) : null))
      .then(c => c || fetch(r))
  );
});
