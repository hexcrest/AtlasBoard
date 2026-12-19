import * as pdfjsLib from 'pdfjs-dist';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export async function getPdfPageCountFromBlob(blob: Blob): Promise<number> {
  const buf = await blob.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: buf }).promise;
  const count = doc.numPages;
  await doc.destroy();
  return count;
}

export async function renderPdfPageToDataUrl(
  blob: Blob,
  pageIndexZeroBased: number,
  scale = 1.6
): Promise<string> {
  const buf = await blob.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: buf }).promise;
  const pageNum = Math.min(Math.max(1, pageIndexZeroBased + 1), doc.numPages);
  const page = await doc.getPage(pageNum);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d')!;
  await page.render({ canvas, canvasContext: ctx, viewport }).promise;
  const url = canvas.toDataURL('image/png');
  await doc.destroy();
  return url;
}
