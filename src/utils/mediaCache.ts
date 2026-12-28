import { dbStore } from '../storage/indexedDb';

const MAX_CACHE_ENTRIES = 160;
const urlCache = new Map<string, string>();
const inflightReads = new Map<string, Promise<string | null>>();

function touchLru(key: string, url: string): void {
  if (urlCache.has(key)) {
    urlCache.delete(key);
  }
  urlCache.set(key, url);
  while (urlCache.size > MAX_CACHE_ENTRIES) {
    const oldest = urlCache.keys().next().value;
    if (!oldest) break;
    const oldUrl = urlCache.get(oldest);
    urlCache.delete(oldest);
    if (oldUrl) {
      try {
        URL.revokeObjectURL(oldUrl);
      } catch {
        // ignore
      }
    }
  }
}

export function seedCachedMediaBlob(mediaId: string, blob: Blob): string {
  const existing = urlCache.get(mediaId);
  if (existing) return existing;
  const u = URL.createObjectURL(blob);
  touchLru(mediaId, u);
  return u;
}

export function getCachedMediaUrlSync(mediaId: string): string | null {
  const hit = urlCache.get(mediaId);
  if (!hit) return null;
  touchLru(mediaId, hit);
  return hit;
}

export async function getCachedMediaUrl(mediaId: string): Promise<string | null> {
  const sync = getCachedMediaUrlSync(mediaId);
  if (sync) return sync;

  const pending = inflightReads.get(mediaId);
  if (pending) return pending;

  const task = dbStore
    .getMedia(mediaId)
    .then((rec) => {
      if (!rec) return null;
      return seedCachedMediaBlob(mediaId, rec.blob);
    })
    .catch(() => null)
    .finally(() => {
      inflightReads.delete(mediaId);
    });

  inflightReads.set(mediaId, task);
  return task;
}

export function evictCachedMediaUrl(mediaId: string): void {
  const old = urlCache.get(mediaId);
  if (old) {
    urlCache.delete(mediaId);
    try {
      URL.revokeObjectURL(old);
    } catch {
      // ignore
    }
  }
}

/**
 * Downscales oversized screenshots/photos (> 1600px or > 450KB) into crisp WebP/PNG
 * so pasting many images stays fast in IndexedDB and smooth at 60fps on the GPU.
 */
export async function optimizeImageForCanvas(
  file: File,
): Promise<{ blob: Blob; width: number; height: number; mimeType: string }> {
  const maxCardSide = 540;
  const maxTexDim = 1600;
  const fallbackSize = { width: 400, height: 280 };

  try {
    let nw = 0;
    let nh = 0;
    let bitmap: ImageBitmap | null = null;
    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(file).catch(() => null);
      if (bitmap) {
        nw = bitmap.width;
        nh = bitmap.height;
      }
    }

    if (!bitmap) {
      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(url);
          resolve({ w: img.naturalWidth || 400, h: img.naturalHeight || 280 });
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          resolve({ w: 400, h: 280 });
        };
        img.src = url;
      });
      nw = dims.w;
      nh = dims.h;
    }

    const cardScale = Math.min(1, maxCardSide / Math.max(1, nw, nh));
    const width = Math.max(120, Math.round(nw * cardScale));
    const height = Math.max(90, Math.round(nh * cardScale));

    const needsResizeOrCompress =
      bitmap !== null &&
      file.type !== 'image/gif' &&
      file.type !== 'image/svg+xml' &&
      (Math.max(nw, nh) > maxTexDim || file.size > 450 * 1024);

    if (needsResizeOrCompress && bitmap) {
      const texScale = Math.min(1, maxTexDim / Math.max(1, nw, nh));
      const tw = Math.max(1, Math.round(nw * texScale));
      const th = Math.max(1, Math.round(nh * texScale));
      const canvas = document.createElement('canvas');
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bitmap, 0, 0, tw, th);
        bitmap.close();
        const encoded = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/webp', 0.86),
        );
        if (encoded && encoded.size > 0 && (encoded.size < file.size || Math.max(nw, nh) > maxTexDim)) {
          return { blob: encoded, width, height, mimeType: 'image/webp' };
        }
      } else {
        bitmap.close();
      }
    } else if (bitmap) {
      bitmap.close();
    }

    return {
      blob: file,
      width,
      height,
      mimeType: file.type || 'image/png',
    };
  } catch {
    return {
      blob: file,
      width: fallbackSize.width,
      height: fallbackSize.height,
      mimeType: file.type || 'image/png',
    };
  }
}
