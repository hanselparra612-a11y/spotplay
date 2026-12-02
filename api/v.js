const VITRINA_ORIGIN = (
  process.env.VITRINA_PUBLIC_URL || 'https://reflects-wet-heated-likewise.trycloudflare.com'
).replace(/\/+$/, '');

export default async function handler(req, res) {
  const { id = '', t = '', a = '', d = '', p = '', pr = '' } = req.query || {};
  const origin = 'https://spotplay-lime.vercel.app';
  const videoId = String(id || '').trim();
  const isVitrinaProduct = videoId.startsWith('vid-') || Boolean(p);

  // Catálogo de respaldo rápido para videos de Spot Play
  const KNOWN_ITEMS = {
    'uploaded-1795607383694': {
      title: '🎬 El capibara - @Leonardo en Spot Play',
      desc: 'Mira este video viral en Spot Play.',
      thumb: `${origin}/uploads/thumbnails/uploaded-1795607383694.jpg`,
    },
    'uploaded-1795587739664': {
      title: '🎬 Este loro es increíble 🫢 - @Leonardo en Spot Play',
      desc: 'Mira este video viral en Spot Play.',
      thumb: `${origin}/uploads/thumbnails/uploaded-1795587739664.jpg`,
    },
    'uploaded-1795587626497': {
      title: '🎬 14 de Calima - @Leonardo en Spot Play',
      desc: 'Mira este video viral en Spot Play.',
      thumb: `${origin}/uploads/thumbnails/uploaded-1795587626497.jpg`,
    },
    'uploaded-1795566300403': {
      title: '🎬 La carrera 10 de cali - @Leonardo en Spot Play',
      desc: 'Mira este video viral en Spot Play.',
      thumb: `${origin}/uploads/thumbnails/uploaded-1795566300403.jpg`,
    },
    'uploaded-1795566187773': {
      title: '🎬 Gusanote - @Leonardo en Spot Play',
      desc: 'Mira este video viral en Spot Play.',
      thumb: `${origin}/uploads/thumbnails/uploaded-1795566187773.jpg`,
    },
    'uploaded-1795566076564': {
      title: '🎬 Elefantito estelar - @Leonardo en Spot Play',
      desc: 'Mira este video viral en Spot Play.',
      thumb: `${origin}/uploads/thumbnails/uploaded-1795566076564.jpg`,
    },
    'uploaded-1795219120957': {
      title: '🎬 Bajando a cañaveral centenario - @Leonardo en Spot Play',
      desc: 'Mira este video viral en Spot Play.',
      thumb: `${origin}/uploads/thumbnails/uploaded-1795219120957.jpg`,
    },
  };

  const known = KNOWN_ITEMS[videoId];

  let author = a ? decodeSafe(a) : '';
  let product = p ? decodeSafe(p) : '';
  let price = pr ? decodeSafe(pr) : '';
  const customDesc = d ? decodeSafe(d) : '';
  const customThumb = t ? decodeSafe(t) : '';

  // Si es producto de Vitrina y faltan datos en la URL, consultar en vivo a VitrinaSpot
  if (isVitrinaProduct && videoId && (!product || !price || !author)) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2500);
      const r = await fetch(`${VITRINA_ORIGIN}/api/videos/${encodeURIComponent(videoId)}`, {
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (r.ok) {
        const vData = await r.json();
        if (vData) {
          if (!product && vData.title) product = String(vData.title).trim();
          if (!price && (vData.priceFormatted || vData.price)) {
            price =
              vData.priceFormatted && vData.priceFormatted !== '$0 COP'
                ? vData.priceFormatted
                : Number(vData.price) > 0
                ? `$${Number(vData.price).toLocaleString('es-CO')} COP`
                : 'Precio a Convenir';
          }
          if (!author && vData.storeName) author = String(vData.storeName).trim();
        }
      }
    } catch {}
  }

  let title = known ? known.title : '';
  let desc = known ? known.desc : '';
  let thumb = known ? known.thumb : '';

  if (isVitrinaProduct) {
    const cleanProd = product || 'Producto en Spot Vitrina';
    const pricePart = price ? ` (${price})` : '';
    const storePart = author ? ` - ${author}` : ' · Spot Vitrina';
    title = `🛍️ ${cleanProd}${pricePart}${storePart}`;
    desc =
      customDesc ||
      `Mira las fotos reales de ${cleanProd} en Spot Vitrina y haz tu pedido directo por WhatsApp sin intermediarios.`;
  } else if (!title) {
    title = author ? `🎬 Mira el video de @${author} en Spot Play` : '🎬 Mira este video en Spot Play';
  }

  if (customDesc && !isVitrinaProduct && !known) {
    desc = customDesc;
  }
  if (!desc) {
    desc = 'Mira este contenido exclusivo en Spot Play.';
  }

  // Filtrar estrictamente la miniatura: NUNCA permitir base64 o blob
  if (customThumb && (customThumb.startsWith('http://') || customThumb.startsWith('https://'))) {
    thumb = customThumb;
  }

  if (!thumb) {
    if (isVitrinaProduct && videoId) {
      // Imagen real del producto servida en JPEG desde el mismo dominio confiable de Spot Play
      thumb = `${origin}/api/v-img?id=${encodeURIComponent(videoId)}`;
    } else if (known && known.thumb) {
      thumb = known.thumb;
    } else {
      thumb = `${origin}/spotplay-vitrina-banner.jpg`;
    }
  }

  if (thumb && !thumb.startsWith('http://') && !thumb.startsWith('https://')) {
    thumb = `${origin}${thumb.startsWith('/') ? '' : '/'}${thumb}`;
  }

  const canonicalUrl = `${origin}/v/${encodeURIComponent(videoId)}`;
  const targetUrl = isVitrinaProduct
    ? `/?vitrina_spot=${encodeURIComponent(videoId)}`
    : videoId
    ? `/?v=${encodeURIComponent(videoId)}`
    : '/';

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(title)}</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="description" content="${escapeHtml(desc)}">
  
  <!-- Open Graph oficial para WhatsApp, Telegram y Facebook -->
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${isVitrinaProduct ? 'Spot Vitrina' : 'Spot Play'}">
  <meta property="og:url" content="${canonicalUrl}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(desc)}">
  <meta property="og:image" content="${escapeHtml(thumb)}">
  <meta property="og:image:secure_url" content="${escapeHtml(thumb)}">
  <meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="${isVitrinaProduct ? '800' : '540'}">
  <meta property="og:image:height" content="${isVitrinaProduct ? '800' : '960'}">

  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(desc)}">
  <meta name="twitter:image" content="${escapeHtml(thumb)}">

  <!-- Redirección instantánea a la aplicación Spot Play para usuarios -->
  <meta http-equiv="refresh" content="0;url=${targetUrl}">
  <script>
    if (typeof window !== 'undefined') {
      window.location.replace("${targetUrl}");
    }
  </script>
</head>
<body style="background:#0c0f14;color:#ffffff;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;text-align:center;padding:24px;box-sizing:border-box;">
  <div style="max-width:380px;background:#181a24;padding:28px 24px;border-radius:24px;border:1px solid rgba(255,255,255,0.1);box-shadow:0 12px 32px rgba(0,0,0,0.6);">
    <div style="font-size:40px;margin-bottom:12px;">${isVitrinaProduct ? '🛍️' : '✨'}</div>
    <h1 style="color:#ffb800;font-size:20px;margin:0 0 6px 0;font-weight:800;">${isVitrinaProduct ? 'Spot Vitrina' : 'Spot Play'}</h1>
    <p style="color:#ffffff;font-size:14px;margin:0 0 8px 0;font-weight:700;">${escapeHtml(title)}</p>
    <p style="color:#a1a1aa;font-size:13px;margin:0 0 20px 0;line-height:1.4;">${escapeHtml(desc)}</p>
    <a href="${targetUrl}" style="display:inline-block;background:linear-gradient(to right, #ffb800, #ffa000);color:#000000;font-weight:800;padding:12px 28px;border-radius:99px;text-decoration:none;font-size:14px;box-shadow:0 4px 16px rgba(255,184,0,0.35);">
      ${isVitrinaProduct ? '🛍️ Ver producto en Vitrina' : '▶ Abrir en Spot Play'}
    </a>
  </div>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800');
  return res.status(200).send(html);
}

function decodeSafe(val) {
  try {
    return decodeURIComponent(String(val).replace(/\+/g, ' '));
  } catch {
    return String(val || '');
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
