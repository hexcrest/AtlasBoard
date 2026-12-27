export interface LinkPreviewMetadata {
  url: string;
  domain: string;
  title: string;
  siteName: string;
  description: string;
  faviconUrl: string;
  images: string[];
}

export function extractPasteUrl(rawText: string): string | null {
  const trimmed = rawText.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  let normalized = trimmed;
  if (/^www\./i.test(normalized)) {
    normalized = `https://${normalized}`;
  } else if (!/^https?:\/\//i.test(normalized) && /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[^\s]*)?$/i.test(normalized)) {
    normalized = `https://${normalized}`;
  }
  try {
    const parsed = new URL(normalized);
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname.includes('.')) {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function buildFallbackLinkPreview(rawUrl: string): LinkPreviewMetadata {
  try {
    const u = new URL(rawUrl);
    const domain = u.hostname.replace(/^www\./i, '');
    const fav = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
    return {
      url: u.href,
      domain,
      title: domain,
      siteName: domain,
      description: '',
      faviconUrl: fav,
      images: [fav],
    };
  } catch {
    return {
      url: rawUrl,
      domain: rawUrl,
      title: rawUrl,
      siteName: rawUrl,
      description: '',
      faviconUrl: '',
      images: [],
    };
  }
}

export async function fetchLinkPreview(rawUrl: string): Promise<LinkPreviewMetadata> {
  const fallback = buildFallbackLinkPreview(rawUrl);
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`/api/link-preview?url=${encodeURIComponent(fallback.url)}`, {
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) return fallback;
    const data = (await res.json()) as Partial<LinkPreviewMetadata>;
    return {
      url: data.url || fallback.url,
      domain: data.domain || fallback.domain,
      title: data.title || fallback.title,
      siteName: data.siteName || fallback.siteName,
      description: data.description || '',
      faviconUrl: data.faviconUrl || fallback.faviconUrl,
      images: Array.isArray(data.images) && data.images.length > 0 ? data.images : fallback.images,
    };
  } catch {
    return fallback;
  }
}
