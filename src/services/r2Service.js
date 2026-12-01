import { isNativeApp } from '../utils/apiUrl';

const VERCEL_PROD_ORIGIN = 'https://spotplay-lime.vercel.app';

function getPresignEndpoint() {
  if (isNativeApp()) {
    return `${VERCEL_PROD_ORIGIN}/api/r2-presign`;
  }
  return '/api/r2-presign';
}

function dataUrlToBlob(dataUrl) {
  try {
    if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) return null;
    const [header, base64] = dataUrl.split(',');
    if (!base64) return null;
    const mimeMatch = header.match(/data:([^;]+);base64/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

function putBlobWithProgress(uploadUrl, blob, contentType, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', contentType || 'application/octet-stream');

    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const pct = Math.round((event.loaded / event.total) * 100);
          onProgress(pct);
        }
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(true);
      } else {
        reject(new Error(`Error HTTP ${xhr.status} subiendo archivo a Cloudflare R2`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Error de red al subir directamente a Cloudflare R2 (verifica CORS del bucket)'));
    };

    xhr.send(blob);
  });
}

/**
 * Intenta subir el video y su miniatura directamente a Cloudflare R2 ($0 banda ancha).
 * Si R2 aún no está configurado en Vercel, devuelve `{ configured: false }` para usar el respaldo.
 */
export async function uploadVideoToR2(file, thumbnailDataUrl, onProgress) {
  const endpoint = getPresignEndpoint();
  const mime = file?.type || 'video/mp4';
  const ext = mime.includes('webm') ? 'webm' : mime.includes('quicktime') ? 'mov' : 'mp4';

  const presignRes = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folder: 'videos', ext, website_hp: '' }),
  });

  if (!presignRes.ok) {
    return { configured: false };
  }

  const presignData = await presignRes.json();
  if (!presignData || !presignData.configured || !presignData.uploadUrl || !presignData.publicUrl) {
    return { configured: false };
  }

  // 1. Subir el video directo a Cloudflare R2
  await putBlobWithProgress(presignData.uploadUrl, file, mime, onProgress);

  // 2. Subir también la miniatura ligera JPG a Cloudflare R2 si existe
  let publicThumbUrl = '';
  const thumbBlob = dataUrlToBlob(thumbnailDataUrl);
  if (thumbBlob) {
    try {
      const thumbPresignRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folder: 'thumbnails', ext: 'jpg', website_hp: '' }),
      });
      if (thumbPresignRes.ok) {
        const thumbData = await thumbPresignRes.json();
        if (thumbData?.configured && thumbData.uploadUrl && thumbData.publicUrl) {
          await putBlobWithProgress(thumbData.uploadUrl, thumbBlob, 'image/jpeg');
          publicThumbUrl = thumbData.publicUrl;
        }
      }
    } catch (thumbErr) {
      console.warn('Miniatura en R2 omitida, usando respaldo local:', thumbErr);
    }
  }

  return {
    configured: true,
    videoUrl: presignData.publicUrl,
    thumbnail: publicThumbUrl,
  };
}
