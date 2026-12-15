/**
 * 💰 MODO AHORRO EXTREMO: Caché local inteligente de videos vistos (CacheStorage + LRU en RAM)
 * Evita volver a descargar de Cloudinary / R2 los videos que el usuario ya vio en su teléfono,
 * reduciendo a CERO el gasto repetido de banda ancha al hacer scroll o volver a entrar a la app.
 */

const VIDEO_CACHE_NAME = 'spotplay-video-eco-v1';
const MAX_DISK_VIDEOS = 24;
const MAX_RAM_BLOBS = 8;
const MAX_CACHEABLE_BYTES = 35 * 1024 * 1024; // Máx 35 MB por video cacheado en teléfono

const ramBlobUrls = new Map(); // remoteUrl -> blobUrl
const inFlightWarmups = new Set();
let prefetchAbortController = null;
let prefetchRunToken = 0;

function isCacheSupported() {
  return typeof window !== 'undefined' && 'caches' in window && typeof URL?.createObjectURL === 'function';
}

function rememberRamBlob(remoteUrl, blobUrl) {
  if (ramBlobUrls.has(remoteUrl)) {
    const prev = ramBlobUrls.get(remoteUrl);
    ramBlobUrls.delete(remoteUrl);
    ramBlobUrls.set(remoteUrl, prev);
    return prev;
  }
  if (ramBlobUrls.size >= MAX_RAM_BLOBS) {
    const oldestKey = ramBlobUrls.keys().next().value;
    const oldestBlobUrl = ramBlobUrls.get(oldestKey);
    ramBlobUrls.delete(oldestKey);
    if (oldestBlobUrl) {
      try {
        URL.revokeObjectURL(oldestBlobUrl);
      } catch {}
    }
  }
  ramBlobUrls.set(remoteUrl, blobUrl);
  return blobUrl;
}

/**
 * Devuelve un blob: URL instantáneo desde la memoria del dispositivo si el video ya fue cacheado,
 * o null si aún no está en caché (para que reproduzca en streaming sin espera).
 */
export async function getCachedVideoUrl(remoteUrl) {
  if (!remoteUrl || typeof remoteUrl !== 'string' || !remoteUrl.startsWith('http')) {
    return null;
  }
  if (ramBlobUrls.has(remoteUrl)) {
    return rememberRamBlob(remoteUrl, ramBlobUrls.get(remoteUrl));
  }
  if (!isCacheSupported()) return null;

  try {
    const cache = await caches.open(VIDEO_CACHE_NAME);
    const cachedResponse = await cache.match(remoteUrl);
    if (!cachedResponse || !cachedResponse.ok) return null;

    const blob = await cachedResponse.blob();
    if (!blob || blob.size < 1024) return null;

    const blobUrl = URL.createObjectURL(blob);
    return rememberRamBlob(remoteUrl, blobUrl);
  } catch {
    return null;
  }
}

async function fetchAndCacheVideo(remoteUrl, signal) {
  if (
    !remoteUrl ||
    typeof remoteUrl !== 'string' ||
    !remoteUrl.startsWith('http') ||
    !isCacheSupported() ||
    ramBlobUrls.has(remoteUrl) ||
    inFlightWarmups.has(remoteUrl)
  ) {
    return;
  }

  inFlightWarmups.add(remoteUrl);
  try {
    const cache = await caches.open(VIDEO_CACHE_NAME);
    const existing = await cache.match(remoteUrl);
    if (existing && existing.ok) {
      const existingBlob = await existing.blob();
      if (existingBlob && existingBlob.size >= 1024) {
        rememberRamBlob(remoteUrl, URL.createObjectURL(existingBlob));
      }
      return;
    }

    const response = await fetch(remoteUrl, {
      mode: 'cors',
      credentials: 'omit',
      cache: 'force-cache',
      signal,
    });

    if (!response || !response.ok || response.status !== 200) return;

    const contentLength = Number(response.headers.get('content-length') || 0);
    if (contentLength > MAX_CACHEABLE_BYTES) {
      try { response.body?.cancel(); } catch {}
      return;
    }

    const cloned = response.clone();
    const blob = await response.blob();
    if (!blob || blob.size < 1024 || blob.size > MAX_CACHEABLE_BYTES) return;

    await cache.put(remoteUrl, cloned);
    rememberRamBlob(remoteUrl, URL.createObjectURL(blob));

    // Recortar caché antigua si supera el máximo para cuidar el espacio del celular
    const keys = await cache.keys();
    if (keys.length > MAX_DISK_VIDEOS) {
      const excess = keys.length - MAX_DISK_VIDEOS;
      for (let i = 0; i < excess; i++) {
        await cache.delete(keys[i]);
      }
    }
  } catch {
    // Silencioso si fue abortado al hacer scroll, si CORS no permite o no hay espacio
  } finally {
    inFlightWarmups.delete(remoteUrl);
  }
}

/**
 * Guarda silenciosamente en el almacenamiento caché del teléfono un video que el usuario
 * ya terminó de reproducir o ya tiene completamente en búfer.
 */
export async function warmCacheAfterWatch(remoteUrl) {
  return fetchAndCacheVideo(remoteUrl);
}

/**
 * Precarga de forma secuencial (1 a la vez) los próximos videos del feed en segundo plano,
 * cancelando descargas obsoletas si el usuario desliza rápido.
 */
export async function prefetchVideosSequentially(urls = []) {
  if (!isCacheSupported() || !Array.isArray(urls) || urls.length === 0) return;

  if (prefetchAbortController) {
    try { prefetchAbortController.abort(); } catch {}
  }
  const controller = new AbortController();
  prefetchAbortController = controller;
  const runToken = ++prefetchRunToken;

  for (const url of urls) {
    if (runToken !== prefetchRunToken || controller.signal.aborted) break;
    if (typeof url !== 'string' || !url.startsWith('http')) continue;
    await fetchAndCacheVideo(url, controller.signal);
  }
}
