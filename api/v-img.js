const VITRINA_ORIGIN = (
  process.env.VITRINA_PUBLIC_URL || 'https://reflects-wet-heated-likewise.trycloudflare.com'
).replace(/\/+$/, '');

export default async function handler(req, res) {
  const rawId = String(req.query?.id || '').trim();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  if (!safeId) {
    res.redirect(302, '/spotplay-vitrina-banner.jpg');
    return;
  }

  const upstreamUrl = `${VITRINA_ORIGIN}/api/videos/${encodeURIComponent(safeId)}/thumbnail.jpg`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const upstream = await fetch(upstreamUrl, {
      signal: controller.signal,
      headers: { Accept: 'image/jpeg,image/webp,image/*,*/*' },
    });
    clearTimeout(timeout);

    if (upstream.ok) {
      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      if (contentType.startsWith('image/')) {
        const arrayBuf = await upstream.arrayBuffer();
        const buf = Buffer.from(arrayBuf);
        if (buf.length > 512) {
          res.setHeader('Content-Type', contentType);
          res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800');
          return res.status(200).send(buf);
        }
      }
    }
  } catch (err) {
    console.warn('v-img proxy fallback for', safeId, err?.message);
  }

  return res.redirect(302, '/spotplay-vitrina-banner.jpg');
}
