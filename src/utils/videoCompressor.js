/**
 * Compresor inteligente en navegador para videos pesados de galería.
 * Reduce videos grabados en 1080p/4K (20–50 Mbps) a 720p nítido (~1.45 Mbps)
 * para que incluso un video de 2 minutos cargue rápido y sin pausas en el feed.
 */

const HARD_SIZE_THRESHOLD_BYTES = 32 * 1024 * 1024; // 32 MB
const BITRATE_THRESHOLD_BPS = 2_500_000; // 2.5 Mbps
const MIN_SIZE_FOR_BITRATE_CHECK = 10 * 1024 * 1024; // 10 MB

function pickSupportedMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {}
  }
  return '';
}

function loadVideoMetadata(url) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.playsInline = true;
    v.onloadedmetadata = () => {
      resolve({
        video: v,
        duration: Number.isFinite(v.duration) ? v.duration : 0,
        width: v.videoWidth || 720,
        height: v.videoHeight || 1280,
      });
    };
    v.onerror = () => reject(new Error('No se pudo leer la metadata del video'));
    v.src = url;
  });
}

export function shouldCompressVideo(fileOrBlob, durationSec = 0) {
  if (!fileOrBlob || !fileOrBlob.size) return false;
  if (fileOrBlob.size > HARD_SIZE_THRESHOLD_BYTES) return true;
  if (durationSec > 0 && fileOrBlob.size > MIN_SIZE_FOR_BITRATE_CHECK) {
    const estimatedBps = (fileOrBlob.size * 8) / durationSec;
    return estimatedBps > BITRATE_THRESHOLD_BPS;
  }
  return false;
}

export async function compressVideoIfNeeded(fileOrBlob, { onProgress } = {}) {
  if (!fileOrBlob || typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
    return { blob: fileOrBlob, compressed: false };
  }

  const mimeType = pickSupportedMimeType();
  if (!mimeType) {
    return { blob: fileOrBlob, compressed: false };
  }

  const sourceUrl = URL.createObjectURL(fileOrBlob);
  let videoEl = null;
  let audioCtx = null;
  let rafId = null;

  try {
    const meta = await loadVideoMetadata(sourceUrl);
    videoEl = meta.video;
    const { duration, width, height } = meta;

    if (!shouldCompressVideo(fileOrBlob, duration)) {
      return { blob: fileOrBlob, compressed: false };
    }

    // Escalar manteniendo proporción con máximo 720px en el lado corto (dimensiones pares)
    const shortSide = Math.min(width, height);
    const scale = shortSide > 720 ? 720 / shortSide : 1;
    const targetW = Math.max(2, Math.round(width * scale) & ~1);
    const targetH = Math.max(2, Math.round(height * scale) & ~1);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    if (typeof canvas.captureStream !== 'function') {
      return { blob: fileOrBlob, compressed: false };
    }

    const ctx = canvas.getContext('2d', { alpha: false });
    const canvasStream = canvas.captureStream(30);
    const combinedTracks = [...canvasStream.getVideoTracks()];

    // Capturar audio sin reproducir sonido por los parlantes durante la compresión
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx();
        const sourceNode = audioCtx.createMediaElementSource(videoEl);
        const destNode = audioCtx.createMediaStreamDestination();
        sourceNode.connect(destNode);
        destNode.stream.getAudioTracks().forEach((track) => combinedTracks.push(track));
      }
    } catch {
      // Si el navegador bloquea AudioContext en segundo plano, continuar con video
    }

    const mixedStream = new MediaStream(combinedTracks);
    const chunks = [];
    const recorder = new MediaRecorder(mixedStream, {
      mimeType,
      videoBitsPerSecond: 1_450_000,
      audioBitsPerSecond: 128_000,
    });

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const resultBlob = await new Promise((resolve, reject) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        if (rafId) cancelAnimationFrame(rafId);
        if (recorder.state !== 'inactive') {
          try { recorder.stop(); } catch {}
        }
      };

      recorder.onstop = () => {
        const outType = mimeType.split(';')[0] || 'video/mp4';
        resolve(new Blob(chunks, { type: outType }));
      };
      recorder.onerror = () => reject(new Error('Error durante compresión MediaRecorder'));

      videoEl.onended = () => {
        if (onProgress) onProgress(100);
        finish();
      };
      videoEl.onerror = () => {
        finish();
        reject(new Error('Error leyendo video durante compresión'));
      };

      const drawFrame = () => {
        if (finished || videoEl.paused || videoEl.ended) return;
        ctx.drawImage(videoEl, 0, 0, targetW, targetH);
        if (onProgress && duration > 0) {
          onProgress(Math.min(99, Math.round((videoEl.currentTime / duration) * 100)));
        }
        rafId = requestAnimationFrame(drawFrame);
      };

      videoEl.muted = false;
      videoEl.volume = 1;
      videoEl.currentTime = 0;

      recorder.start(250);
      videoEl.play()
        .then(() => {
          rafId = requestAnimationFrame(drawFrame);
        })
        .catch((err) => {
          finish();
          reject(err);
        });
    });

    if (!resultBlob || resultBlob.size < 10_240 || resultBlob.size >= fileOrBlob.size) {
      return { blob: fileOrBlob, compressed: false };
    }

    const ext = resultBlob.type.includes('mp4') ? 'mp4' : 'webm';
    const baseName = (fileOrBlob.name || `spotplay-${Date.now()}`).replace(/\.[^.]+$/, '');
    const optimizedFile = new File([resultBlob], `${baseName}.${ext}`, { type: resultBlob.type });
    return { blob: optimizedFile, compressed: true };
  } catch {
    return { blob: fileOrBlob, compressed: false };
  } finally {
    if (rafId) cancelAnimationFrame(rafId);
    if (videoEl) {
      try {
        videoEl.pause();
        videoEl.removeAttribute('src');
        videoEl.load();
      } catch {}
    }
    if (audioCtx) {
      try { audioCtx.close(); } catch {}
    }
    try { URL.revokeObjectURL(sourceUrl); } catch {}
  }
}
