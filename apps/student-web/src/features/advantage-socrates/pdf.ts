import { MAX_PDF_PAGES, MAX_PHOTO_BYTES } from './api';

// Socrates reads pictures, not PDFs: the browser draws each page (up to MAX_PDF_PAGES) to a JPEG with pdf.js, and the
// pages are uploaded like photos. pdf.js is loaded only when a PDF is attached.

/** Page width in pixels: sharp enough to read printed text, small enough to stay well under the upload limit. */
const PAGE_WIDTH = 1400;

export interface PdfPages {
  /** Pages in the file (only the first MAX_PDF_PAGES are drawn). */
  pageCount: number;
  pages: Blob[];
}

export class PdfError extends Error {}

const toJpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new PdfError("Couldn't read this PDF."))),
      'image/jpeg',
      quality,
    ),
  );

export async function pdfToImages(file: File, maxPages = MAX_PDF_PAGES): Promise<PdfPages> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

  let doc: Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  } catch (error) {
    const locked = error instanceof Error && error.name === 'PasswordException';
    throw new PdfError(locked ? 'This PDF is locked with a password.' : "Couldn't open this PDF. Try another file.");
  }
  try {
    const pages: Blob[] = [];
    for (let number = 1; number <= Math.min(doc.numPages, maxPages); number += 1) {
      const page = await doc.getPage(number);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: PAGE_WIDTH / base.width });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext('2d');
      if (!context) throw new PdfError("Couldn't read this PDF.");
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: context, viewport }).promise;
      let blob = await toJpeg(canvas, 0.85);
      if (blob.size > MAX_PHOTO_BYTES) blob = await toJpeg(canvas, 0.6);
      pages.push(blob);
      page.cleanup();
    }
    return { pageCount: doc.numPages, pages };
  } finally {
    void doc.destroy();
  }
}
