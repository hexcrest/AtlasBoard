function isBlockedHost(hostname) {
  const h = String(hostname || '').toLowerCase().trim();
  if (!h || h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === '::1' || h === '[::1]') return true;
  if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.)/.test(h)) return true;
  const m172 = h.match(/^172\.(\d+)\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
  return false;
}

function decodeHtmlEntities(s) {
  return String(s || '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .trim();
}

function resolveAbsUrl(candidate, base) {
  if (!candidate) return null;
  try {
    const u = new URL(decodeHtmlEntities(candidate), base);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.href;
    return null;
  } catch {
    return null;
  }
}

function extractAttr(tag, attr) {
  const re = new RegExp(`${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tag.match(re);
  return m?.[1] ?? m?.[2] ?? m?.[3];
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');

  let rawUrl = '';
  if (req.query?.url) {
    rawUrl = Array.isArray(req.query.url) ? req.query.url[0] : req.query.url;
  } else if (req.url) {
    try {
      const parsed = new URL(req.url, 'https://atlasboard-black.vercel.app');
      rawUrl = parsed.searchParams.get('url') || '';
    } catch {
      rawUrl = '';
    }
  }

  let targetUrl;
  try {
    targetUrl = new URL(String(rawUrl || '').trim());
    if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
      throw new Error('Unsupported protocol');
    }
  } catch {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Invalid URL' }));
    return;
  }

  if (isBlockedHost(targetUrl.hostname)) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Host not permitted' }));
    return;
  }

  const domain = targetUrl.hostname.replace(/^www\./i, '');
  const fallbackFavicon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;

  const fallbackPayload = {
    url: targetUrl.href,
    domain,
    title: domain,
    siteName: domain,
    description: '',
    faviconUrl: fallbackFavicon,
    images: [fallbackFavicon],
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const resp = await fetch(targetUrl.href, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; AtlasBoardBot/1.0; +https://atlasboard-black.vercel.app)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
      },
    });
    clearTimeout(timer);

    if (!resp.ok) {
      res.statusCode = 200;
      res.end(JSON.stringify(fallbackPayload));
      return;
    }

    const finalUrl = resp.url || targetUrl.href;
    const html = (await resp.text()).slice(0, 350000);
    const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
    const linkTags = html.match(/<link\b[^>]*>/gi) || [];

    const metaMap = new Map();
    const imageCandidates = [];
    for (const tag of metaTags) {
      const key = (extractAttr(tag, 'property') || extractAttr(tag, 'name') || '').toLowerCase().trim();
      const content = extractAttr(tag, 'content');
      if (!key || !content) continue;
      if (!metaMap.has(key)) metaMap.set(key, decodeHtmlEntities(content));
      if (key === 'og:image' || key === 'og:image:secure_url' || key === 'twitter:image' || key === 'twitter:image:src') {
        const abs = resolveAbsUrl(content, finalUrl);
        if (abs && !imageCandidates.includes(abs)) imageCandidates.push(abs);
      }
    }

    let faviconUrl = null;
    for (const tag of linkTags) {
      const rel = (extractAttr(tag, 'rel') || '').toLowerCase();
      const href = extractAttr(tag, 'href');
      if (!href) continue;
      if (rel.includes('apple-touch-icon') || rel.includes('icon')) {
        const abs = resolveAbsUrl(href, finalUrl);
        if (abs) {
          if (!faviconUrl || rel.includes('apple-touch-icon')) faviconUrl = abs;
          if (!imageCandidates.includes(abs)) imageCandidates.push(abs);
        }
      }
    }

    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const rawTitle =
      metaMap.get('og:title') ||
      metaMap.get('twitter:title') ||
      (titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/\s+/g, ' ')) : '') ||
      domain;

    const description =
      metaMap.get('og:description') ||
      metaMap.get('twitter:description') ||
      metaMap.get('description') ||
      '';

    const siteName = metaMap.get('og:site_name') || domain;
    const resolvedFavicon = faviconUrl || fallbackFavicon;
    if (!imageCandidates.includes(resolvedFavicon)) imageCandidates.push(resolvedFavicon);
    if (!imageCandidates.includes(fallbackFavicon)) imageCandidates.push(fallbackFavicon);

    res.statusCode = 200;
    res.end(
      JSON.stringify({
        url: finalUrl,
        domain,
        title: rawTitle.slice(0, 140),
        siteName: siteName.slice(0, 64),
        description: description.slice(0, 220),
        faviconUrl: resolvedFavicon,
        images: imageCandidates.slice(0, 5),
      }),
    );
  } catch {
    res.statusCode = 200;
    res.end(JSON.stringify(fallbackPayload));
  }
}
