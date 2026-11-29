export default function handler(req, res) {
  const { id = '', t = '', a = '', d = '', p = '', pr = '' } = req.query || {};
  const origin = 'https://spotplay-lime.vercel.app';
  
  const videoId = String(id || '').trim();
  let author = a ? decodeSafe(a) : 'Spot Play';
  let desc = d ? decodeSafe(d) : 'Mira este video viral en Spot Play.';
  let thumb = t ? decodeSafe(t) : '';
  let product = p ? decodeSafe(p) : '';
  let price = pr ? decodeSafe(pr) : '';

  // Asegurar protocolo HTTPS completo para Open Graph de WhatsApp y Telegram
  if (thumb && !thumb.startsWith('http')) {
    thumb = `${origin}${thumb.startsWith('/') ? '' : '/'}${thumb}`;
  }

  // Fallbacks inteligentes si no se proveyó miniatura en la URL
  if (!thumb) {
    if (videoId) {
      thumb = `${origin}/uploads/thumbnails/${videoId}.jpg`;
    } else {
      thumb = `${origin}/spotplay-vitrina-banner.jpg`;
    }
  }

  let title = '';
  if (product) {
    title = `🛍️ Pedido: ${product}${price ? ' (' + price + ')' : ''} - Spot Play`;
    desc = `¡Hola! Me interesa ${product} visto con @${author} en Spot Play. Toca aquí para ver el video y confirmar tu pedido directo.`;
  } else if (author && author !== 'Spot Play') {
    title = `🎬 Mira el video de @${author} en Spot Play`;
  } else {
    title = `🎬 Mira este video en Spot Play`;
  }

  const canonicalUrl = `${origin}/v/${encodeURIComponent(videoId)}`;
  const targetUrl = videoId ? `/?v=${encodeURIComponent(videoId)}` : '/';

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(title)}</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="description" content="${escapeHtml(desc)}">
  
  <!-- Open Graph / WhatsApp / Facebook / Telegram -->
  <meta property="og:type" content="video.other">
  <meta property="og:site_name" content="Spot Play">
  <meta property="og:url" content="${canonicalUrl}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(desc)}">
  <meta property="og:image" content="${escapeHtml(thumb)}">
  <meta property="og:image:secure_url" content="${escapeHtml(thumb)}">
  <meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="600">
  <meta property="og:image:height" content="800">

  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(desc)}">
  <meta name="twitter:image" content="${escapeHtml(thumb)}">

  <!-- Redirección instantánea a la aplicación Spot Play -->
  <meta http-equiv="refresh" content="0;url=${targetUrl}">
  <script>
    if (typeof window !== 'undefined') {
      window.location.replace("${targetUrl}");
    }
  </script>
</head>
<body style="background:#0c0f14;color:#ffffff;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;text-align:center;padding:24px;box-sizing:border-box;">
  <div style="max-width:380px;background:#181a24;padding:28px 24px;border-radius:24px;border:1px solid rgba(255,255,255,0.1);box-shadow:0 12px 32px rgba(0,0,0,0.6);">
    <div style="font-size:40px;margin-bottom:12px;">✨</div>
    <h1 style="color:#ffb800;font-size:20px;margin:0 0 6px 0;font-weight:800;">Spot Play</h1>
    <p style="color:#ffffff;font-size:14px;margin:0 0 8px 0;font-weight:700;">@${escapeHtml(author)}</p>
    <p style="color:#a1a1aa;font-size:13px;margin:0 0 20px 0;line-height:1.4;">${escapeHtml(desc)}</p>
    <a href="${targetUrl}" style="display:inline-block;background:linear-gradient(to right, #ffb800, #ffa000);color:#000000;font-weight:800;padding:12px 28px;border-radius:99px;text-decoration:none;font-size:14px;box-shadow:0 4px 16px rgba(255,184,0,0.35);">
      ▶ Abrir Video en Spot Play
    </a>
  </div>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=3600');
  return res.status(200).send(html);
}

function decodeSafe(val) {
  try {
    return decodeURIComponent(String(val).replace(/\+/g, ' '));
  } catch (e) {
    return String(val);
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
