'use client';

import { useCallback, useState } from 'react';
import { notesApi } from './api';

export type PdfDownloadState = 'idle' | 'busy' | 'failed';

/** "Science - Light.pdf": the book and chapter, without characters file systems refuse. */
export const notesPdfFileName = (courseName: string | null | undefined, moduleName: string | null | undefined) =>
  `${[courseName, moduleName].filter(Boolean).join(' - ') || 'Chapter notes'}.pdf`.replace(/[\\/:*?"<>|]+/g, ' ');

/** Saves a Blob as a file: the browser downloads it instead of opening it. */
export function saveBlob(blob: Blob, fileName: string) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

/**
 * Downloads a chapter's notes PDF as a file (board reader, NEET study notes, crash course notes). The PDF comes through
 * the backend (`GET /api/v4/notes/:noteId/pdf`), which sends it as an attachment: the file host doesn't let the page
 * read it, and a link to it only opens it in the browser. Offline or a failed request → `failed` (tap to retry).
 */
export function useNotesPdfDownload(noteId: string | null | undefined, fileName: string) {
  const [state, setState] = useState<PdfDownloadState>('idle');

  const download = useCallback(async () => {
    if (!noteId) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setState('failed');
      return;
    }
    setState('busy');
    try {
      saveBlob(await notesApi.pdf(noteId), fileName);
      setState('idle');
    } catch {
      setState('failed');
    }
  }, [noteId, fileName]);

  return { state, download };
}
