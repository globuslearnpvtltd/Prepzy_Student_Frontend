/**
 * Prepzy Advantage Socrates pieces used by the workbook's Solve with AI chat (Figma M · 07.2): a photo is stored and
 * read; a PDF's pages are drawn as pictures and uploaded the same way; the day's Socrates counter (LRN-14). Ask Socrates
 * itself is the doubt solver (features/doubt-solver).
 */
export { fileSize, MAX_PDF_PAGES, MAX_PHOTO_BYTES, socratesApi, type Attachment } from './api';
export { PdfError, pdfToImages } from './pdf';
export { SocratesUsageNote, socratesUsageKey } from './components/usage-note';
