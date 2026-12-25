// El JS y el CSS llevan hash en el nombre y no se conocen aquí: el build (vite.config.js) rellena
// esta lista. Sin ella la primera visita no los guardaba y la app no abría sin conexión.
const BUILD = [/* build-assets */];
const CACHE = 'diamonds-v22';
// El timbre de Web Push del pilar (@dotrino/proxy-client): sin esto el push no despierta a nadie.
importScripts('./dotrino-push-sw.js');
const ASSETS = [
  ...BUILD,
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;

  // La navegación (el HTML) va network-first: así los cambios desplegados se ven
  // de inmediato y solo se cae a la caché si no hay red (offline).
  const isNavigation = e.request.mode === 'navigate' ||
    (e.request.destination === 'document');
  if (isNavigation) {
    e.respondWith(
      fetch(e.request).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(e.request).then(c => c || caches.match('./index.html')))
    );
    return;
  }

  // El resto (iconos, manifest): cache-first con refresco en segundo plano.
  e.respondWith(
    // ignoreVary: lo precacheado se pidió sin `Origin` y los módulos se piden con él.
    caches.match(e.request, { ignoreVary: true }).then(cached => {
      const network = fetch(e.request).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
