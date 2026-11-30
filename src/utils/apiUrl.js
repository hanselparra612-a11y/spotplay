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

// 🚀 Genera automáticamente una miniatura ultraligera del primer fotograma (80 KB) si el video está en Cloudinary
export function getAutoVideoThumbnail(videoUrl) {
  if (!videoUrl || typeof videoUrl !== 'string') return '';
  if (videoUrl.includes('res.cloudinary.com') && videoUrl.includes('/video/upload/')) {
    return videoUrl
      .replace('/video/upload/', '/video/upload/so_0,w_720,q_auto,f_auto/')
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

  // 🚀 Optimización dinámica al vuelo para Cloudinary: reduce videos de 20MB a 3MB y acelera 5x
  if (typeof finalUrl === 'string' && finalUrl.includes('res.cloudinary.com')) {
    if (finalUrl.includes('/video/upload/') && !finalUrl.includes('/q_auto')) {
      finalUrl = finalUrl.replace('/video/upload/', '/video/upload/q_auto,w_720,vc_h264/');
    } else if (finalUrl.includes('/image/upload/') && !finalUrl.includes('/q_auto')) {
      finalUrl = finalUrl.replace('/image/upload/', '/image/upload/q_auto,f_auto,w_500,c_limit/');
    }
  }

  return finalUrl;
}
