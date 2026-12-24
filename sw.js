// Experiencia · funcionamiento sin conexión
// En cada cambio de la app hay que subir VERSION (v1, v2, v3…).
const VERSION = 'v11';
const CACHE = 'experiencia-' + VERSION;
const ARCHIVOS = [
  './', './index.html', './styles.css', './manrope.woff2', './iconos.js', './cripto.js', './db.js', './natacion.js', './modelo.js', './imagenes.js', './sync.js', './notion.js',
  './bloqueo.js', './vistas.js', './editores.js', './ajustes.js', './diag.js', './app.js',
  './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png'
];

self.addEventListener('install', e => {
  // Se piden con ?v= para que GitHub no devuelva ninguna copia antigua de un archivo
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(ARCHIVOS.map(async u => {
    const r = await fetch(new Request(u + '?v=' + VERSION, { cache: 'reload' }));
    if (!r.ok) throw new Error('Falta ' + u);
    await c.put(u, r);
  }))).then(() => self.skipWaiting()));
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
