// Service Worker de SpotPlay para modo PWA Pantalla Completa sin barra de Chrome
const CACHE_NAME = 'spotplay-cache-v14';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  // Estrategia Network-First para que nunca sirva código JS ni HTML desactualizado
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
