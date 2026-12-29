/** Board study notes and chapter summary videos. Screens live in ./ui. */
export { notesApi, toChapterNotes, toNotesPage, toVideoUrl } from './api';
export { FIRST_SECTIONS, useNoteChapters, useNoteSections } from './hooks';
export type { NoteSections } from './hooks';
export { notesPdfFileName, saveBlob, useNotesPdfDownload } from './pdf-download';
export type { PdfDownloadState } from './pdf-download';
export type { ChapterNotes, NotesPage, SummaryVideo } from './api';
export { prepareNotes } from './document';
export type { NoteSection, NotesDocument } from './document';
