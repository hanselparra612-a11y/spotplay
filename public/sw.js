// Service Worker de Spot Play: Pantalla Completa PWA + Modo Ahorro Extremo para Miniaturas
const CACHE_NAME = 'spotplay-cache-v18';
const THUMB_CACHE = 'spotplay-thumbs-eco-v1';
const MAX_THUMBS = 80;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME && key !== THUMB_CACHE && key !== 'spotplay-video-eco-v1') {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

function isCacheableImage(url) {
  return (
    (url.includes('res.cloudinary.com') || url.includes('.r2.dev/') || url.includes('/uploads/thumbnails/')) &&
    /\.(jpg|jpeg|png|webp|avif)(\?|$)/i.test(url)
  );
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const reqUrl = event.request.url || '';

  // 💰 Cache-First para miniaturas y portadas de videos: 0 gasto repetido de imágenes
  if (isCacheableImage(reqUrl)) {
    event.respondWith(
      caches.open(THUMB_CACHE).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        try {
          const networkRes = await fetch(event.request);
          if (networkRes && networkRes.ok && networkRes.status === 200) {
            cache.put(event.request, networkRes.clone()).then(async () => {
              const keys = await cache.keys();
              if (keys.length > MAX_THUMBS) {
                cache.delete(keys[0]);
              }
            }).catch(() => {});
          }
          return networkRes;
        } catch (err) {
          return cached || Response.error();
        }
      })
    );
    return;
  }

  // Estrategia Network-First para código JS, CSS y HTML (siempre actualizado)
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
