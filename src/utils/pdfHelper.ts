import * as pdfjsLib from 'pdfjs-dist';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export async function getPdfPageCountFromBlob(blob: Blob): Promise<number> {
  const buf = await blob.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: buf }).promise;
  try {
    return doc.numPages;
  } finally {
    await doc.destroy();
  }
}

export async function renderPdfPageToDataUrl(
  blob: Blob,
  pageIndexZeroBased: number,
  scale = 1.6
): Promise<string> {
  const buf = await blob.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: buf }).promise;
  try {
    const pageNum = Math.min(Math.max(1, pageIndexZeroBased + 1), doc.numPages);
    const page = await doc.getPage(pageNum);
    try {
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not initialize 2D canvas context for PDF render.');
      }
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      return canvas.toDataURL('image/png');
    } finally {
      page.cleanup();
    }
  } finally {
    await doc.destroy();
  }
}
