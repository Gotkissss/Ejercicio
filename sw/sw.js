/* Service worker de Mi Rutina. Generado en el build (ver vite.config.ts). */
const VERSION = '__VERSION__';
const CACHE = `mi-rutina-${VERSION}`;
const PRECACHE = __PRECACHE__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { credentials: 'same-origin' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mi-rutina-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Avisos: llegan aunque la app esté cerrada. iOS exige mostrar siempre una notificación.
self.addEventListener('push', (event) => {
  let msg = {};
  try {
    msg = event.data.json();
  } catch {
    /* sin contenido: se muestra un aviso genérico */
  }
  event.waitUntil(
    self.registration
      .showNotification(msg.title || 'Mi Rutina', {
        body: msg.body || 'Tienes novedades en Tekras.',
        tag: msg.tag,
        icon: '/icons/icon-192.png',
        lang: 'es',
      })
      .then(() => self.registration.getNotifications())
      .then((all) => self.navigator.setAppBadge?.(all.length))
      .catch(() => {}),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
      const open = windows[0];
      if (!open) return self.clients.openWindow('/?ir=tekras');
      open.postMessage({ ir: 'tekras' });
      return open.focus();
    }),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return; // siempre a la red

  // Navegación: red primero (para recibir actualizaciones), caché si no hay internet.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put('/', copy));
          }
          return res;
        })
        .catch(() => caches.match('/').then((r) => r || Response.error())),
    );
    return;
  }

  // Archivos estáticos: caché primero, luego red (y se guardan).
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(request, copy));
          }
          return res;
        }),
    ),
  );
});
