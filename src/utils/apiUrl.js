import { Capacitor } from '@capacitor/core';

export const BACKEND_URL = 'https://spotplay-1.onrender.com';

export function isNativeApp() {
  return typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform();
}

export function getApiUrl(path = '') {
  if (isNativeApp()) {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    return `${BACKEND_URL}${cleanPath}`;
  }
  return path;
}

// 🚀 Genera automáticamente una miniatura ultraligera del primer fotograma (~35 KB) si el video está en Cloudinary
export function getAutoVideoThumbnail(videoUrl) {
  if (!videoUrl || typeof videoUrl !== 'string') return '';
  if (videoUrl.includes('res.cloudinary.com') && videoUrl.includes('/video/upload/')) {
    return videoUrl
      .replace('/video/upload/', '/video/upload/so_0,w_480,c_limit,q_auto:eco,f_auto/')
      .replace(/\.(mp4|mov|webm|mkv)$/i, '.jpg');
  }
  return '';
}

export function resolveMediaUrl(url = '') {
  if (!url) return '';
  let finalUrl = url;

  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:') || url.startsWith('data:')) {
    finalUrl = url;
  } else if (isNativeApp()) {
    const cleanPath = url.startsWith('/') ? url : `/${url}`;
    finalUrl = `${BACKEND_URL}${cleanPath}`;
  }

  // 💰 MODO AHORRO EXTREMO DE BANDA ANCHA:
  // Entrega vertical móvil optimizada (540p eco, máx ~1.2 Mbps), bajando videos de 20MB a ~1.2MB sin perder nitidez en celular
  if (typeof finalUrl === 'string' && finalUrl.includes('res.cloudinary.com')) {
    if (finalUrl.includes('/video/upload/') && !finalUrl.includes('/q_auto')) {
      finalUrl = finalUrl.replace('/video/upload/', '/video/upload/q_auto:eco,w_540,c_limit,vc_h264,br_1200k/');
    } else if (finalUrl.includes('/image/upload/') && !finalUrl.includes('/q_auto')) {
      finalUrl = finalUrl.replace('/image/upload/', '/image/upload/q_auto:eco,f_auto,w_420,c_limit/');
    }
  }

  return finalUrl;
}
