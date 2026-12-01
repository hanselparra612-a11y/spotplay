import crypto from 'node:crypto';

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data, 'utf8').digest('hex');
}

function hmac(key, data) {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function hmacHex(key, data) {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest('hex');
}

function encodeRfc3986(str) {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

// Escudo Anti-Bots en memoria del nodo Serverless: frena ráfagas automatizadas por IP
const ipBuckets = new Map();
const IP_WINDOW_MS = 10 * 60 * 1000; // 10 minutos
const IP_MAX_PRESIGNS = 16; // Máx 8 videos (video + miniatura) cada 10 min por IP

function checkIpRateLimit(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  const ip = (Array.isArray(forwarded) ? forwarded[0] : String(forwarded || '')).split(',')[0].trim() || 'unknown';
  const now = Date.now();

  if (ipBuckets.size > 500) {
    for (const [k, v] of ipBuckets.entries()) {
      if (now - v.start > IP_WINDOW_MS) ipBuckets.delete(k);
    }
  }

  const record = ipBuckets.get(ip);
  if (!record || now - record.start > IP_WINDOW_MS) {
    ipBuckets.set(ip, { start: now, count: 1 });
    return true;
  }
  if (record.count >= IP_MAX_PRESIGNS) {
    return false;
  }
  record.count += 1;
  return true;
}

/**
 * Genera una URL prefirmada S3 (AWS Signature V4) para subir archivos directo del celular a Cloudflare R2
 * sin pasar el peso del video por Vercel y con $0 de costo de banda ancha.
 */
export default async function handler(req, res) {
  // Cabeceras CORS para permitir tanto web como la APK nativa de Spot Play
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido' });
  }

  const accountId = (process.env.R2_ACCOUNT_ID || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucketName = (process.env.R2_BUCKET_NAME || 'spotplay-videos-vidos').trim();
  const publicBaseUrl = (process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '');

  // Si aún no se han cargado las llaves en Vercel, avisar limpiamente para usar respaldo automático
  if (!accountId || !accessKeyId || !secretAccessKey || !publicBaseUrl) {
    return res.status(200).json({
      configured: false,
      message: 'Variables de entorno de Cloudflare R2 pendientes de configurar.',
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});

    // 🛡️ Trampa invisible Honeypot contra bots automáticos
    if (body.website_hp && String(body.website_hp).trim() !== '') {
      return res.status(403).json({ configured: false, error: 'Solicitud automatizada bloqueada' });
    }

    // 🛡️ Freno por IP contra ráfagas de scripts
    if (!checkIpRateLimit(req)) {
      return res.status(429).json({
        configured: false,
        error: 'Demasiadas solicitudes seguidas. Intenta nuevamente en unos minutos.',
      });
    }

    const folder = body.folder === 'thumbnails' ? 'thumbnails' : 'videos';
    const rawExt = String(body.ext || (folder === 'thumbnails' ? 'jpg' : 'mp4'))
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '') || 'mp4';

    const safeId = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const objectKey = `${folder}/${safeId}.${rawExt}`;

    const host = `${accountId}.r2.cloudflarestorage.com`;
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const region = 'auto';
    const service = 's3';
    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

    const encodedKey = objectKey.split('/').map(encodeRfc3986).join('/');
    const canonicalUri = `/${encodeRfc3986(bucketName)}/${encodedKey}`;

    const queryParams = [
      ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
      ['X-Amz-Credential', `${accessKeyId}/${credentialScope}`],
      ['X-Amz-Date', amzDate],
      ['X-Amz-Expires', '900'],
      ['X-Amz-SignedHeaders', 'host'],
    ];

    const canonicalQueryString = queryParams
      .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
      .join('&');

    const canonicalHeaders = `host:${host}\n`;
    const signedHeaders = 'host';
    const payloadHash = 'UNSIGNED-PAYLOAD';

    const canonicalRequest = [
      'PUT',
      canonicalUri,
      canonicalQueryString,
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');

    const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
    const kRegion = hmac(kDate, region);
    const kService = hmac(kRegion, service);
    const kSigning = hmac(kService, 'aws4_request');
    const signature = hmacHex(kSigning, stringToSign);

    const uploadUrl = `https://${host}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
    const publicUrl = `${publicBaseUrl}/${objectKey}`;

    return res.status(200).json({
      configured: true,
      uploadUrl,
      publicUrl,
      objectKey,
    });
  } catch (err) {
    console.error('Error generando firma Cloudflare R2:', err);
    return res.status(500).json({
      configured: false,
      error: 'No se pudo generar la URL firmada de Cloudflare R2',
    });
  }
}
