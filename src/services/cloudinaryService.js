/**
 * Servicio de almacenamiento y optimización de videos en la nube con Cloudinary
 * Cloud Name: zdr8noor
 * Upload Preset: t9ohyb19 (Unsigned)
 */

export const CLOUDINARY_CLOUD_NAME = 'zdr8noor';
export const CLOUDINARY_UPLOAD_PRESET = 't9ohyb19';

/**
 * Sube un archivo o blob de video directamente a Cloudinary con reporte de progreso
 * @param {Blob|File} file - Archivo o Blob de video
 * @param {Function} onProgress - Callback con porcentaje (0 - 100)
 * @returns {Promise<{ videoUrl: string, thumbnail: string, duration: number, publicId: string }>}
 */
export function uploadVideoToCloudinary(file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const url = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/video/upload`;

    xhr.open('POST', url, true);

    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const percent = Math.round((event.loaded / event.total) * 100);
          onProgress(percent);
        }
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const res = JSON.parse(xhr.responseText);
          const secureUrl = res.secure_url || res.url;
          // Cloudinary genera automáticamente la miniatura en JPG reemplazando la extensión o usando el public_id
          const publicId = res.public_id;
          const autoThumbnail = `https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/video/upload/so_0/${publicId}.jpg`;

          resolve({
            videoUrl: secureUrl,
            thumbnail: autoThumbnail,
            duration: res.duration || 0,
            publicId: publicId,
            format: res.format,
            bytes: res.bytes,
          });
        } catch (e) {
          reject(new Error('Respuesta inválida de Cloudinary'));
        }
      } else {
        try {
          const errRes = JSON.parse(xhr.responseText);
          reject(new Error(errRes.error?.message || `Error HTTP ${xhr.status} al subir a Cloudinary`));
        } catch {
          reject(new Error(`Error HTTP ${xhr.status} al subir a Cloudinary`));
        }
      }
    };

    xhr.onerror = () => {
      reject(new Error('Error de conexión de red al subir a Cloudinary'));
    };

    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
    formData.append('resource_type', 'video');

    xhr.send(formData);
  });
}
