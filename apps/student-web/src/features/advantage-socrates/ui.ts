/**
 * Ask Socrates' picture uploads, also used by the workbook's Solve with AI chat (Figma M · 07.2): a photo is stored and
 * read; a PDF's pages are drawn as pictures and uploaded the same way. Only api.ts and pdf.ts: no screens (My Books'
 * pieces are imported by those).
 */
export { fileSize, MAX_PDF_PAGES, MAX_PHOTO_BYTES, socratesApi, type Attachment } from './api';
export { PdfError, pdfToImages } from './pdf';
// The day's Socrates counter (LRN-14), shown under the chat boxes here and in the workbook.
export { SocratesUsageNote, socratesUsageKey } from './components/usage-note';
