import { apiClient } from '@/shared/lib/api-client';
import { assertOk } from '@/shared/lib/unwrap';

type Raw = Record<string, unknown>;

const toNumber = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() && !/^(null|undefined)$/.test(value.trim()) ? value.trim() : null;

const flag = (value: unknown) => value === true || toNumber(value) === 1;

function parseJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed.startsWith('[') && !trimmed.startsWith('{')) return value;
  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
}

/** An entry of `notes_index_ref`, for notes prepared in the browser (prepareNotes). */
export interface NoteTopic {
  anchorId: string;
  topic: string;
}

/** One chapter of a book's notes (and its summary video), without the notes themselves: see NotesPage. */
export interface ChapterNotes {
  noteId: string;
  moduleId: string;
  moduleName: string;
  moduleOrder: number;
  courseName: string;
  description: string | null;
  pdf: string | null;
  notesReady: boolean;
  videoReady: boolean;
  thumbnail: string | null;
  /** The book's cover: the summary video card's picture (else the video's own thumbnail). */
  courseImage: string | null;
}

/** An entry of a chapter's contents list: the element to scroll to and the section that holds it. */
export interface NoteIndexEntry {
  id: string;
  title: string;
  section: number;
}

/** A few sections of a chapter's notes. */
export interface NotesPage {
  noteId: string;
  /** Sent back with the next request, so a change of the notes in between is noticed. */
  version: string;
  /** The notes changed since the sections loaded before this page. */
  changed: boolean;
  /** With the first page only: the notes' <head> (stylesheet, fonts), the class around all sections, the contents list. */
  head: string;
  wrapperClass: string | null;
  index: NoteIndexEntry[];
  html: string[];
  total: number;
  /** Where the next page starts; null after the last one. */
  next: number | null;
}

export interface SummaryVideo {
  noteId: string;
  moduleName: string;
  moduleOrder: number;
  courseName: string;
  description: string | null;
  videoUrl: string | null;
  thumbnail: string | null;
  narrations: string[];
}

export function toChapterNotes(raw: Raw): ChapterNotes {
  return {
    noteId: String(raw.note_id ?? ''),
    moduleId: String(raw.module_id ?? ''),
    moduleName: text(raw.module_name) ?? '',
    moduleOrder: toNumber(raw.module_order),
    courseName: text(raw.course_name) ?? '',
    description: text(raw.description),
    pdf: text(raw.notes_pdf),
    notesReady: flag(raw.student_note_active),
    videoReady: flag(raw.student_video_active),
    thumbnail: text(raw.video_thumbnail),
    courseImage: text(raw.course_image),
  };
}

const rows = (value: unknown): Raw[] =>
  Array.isArray(value) ? value.filter((item): item is Raw => !!item && typeof item === 'object') : [];

export function toNotesPage(raw: Raw): NotesPage {
  const document = (raw.document ?? {}) as Raw;
  return {
    noteId: String(raw.note_id ?? ''),
    version: text(raw.content_version) ?? '',
    changed: raw.version_changed === true,
    head: typeof document.head === 'string' ? document.head : '',
    wrapperClass: text(document.wrapper_class),
    index: rows(raw.index).map((entry) => ({
      id: String(entry.id ?? ''),
      title: text(entry.title) ?? '',
      section: toNumber(entry.section),
    })),
    html: rows(raw.sections).map((section) => (typeof section.html === 'string' ? section.html : '')),
    total: toNumber(raw.total_sections),
    next: typeof raw.next_offset === 'number' ? raw.next_offset : null,
  };
}

/** The video link is a URL, or (v1 shape) a JSON list of `{ language, link }`. */
export function toVideoUrl(raw: unknown): string | null {
  const parsed = parseJson(raw);
  if (Array.isArray(parsed)) {
    const first = parsed.find((v): v is Raw => !!v && typeof v === 'object' && !!text((v as Raw).link));
    return first ? text(first.link) : null;
  }
  return text(parsed);
}

export interface NoteChapters {
  chapters: ChapterNotes[];
  first: NotesPage | null;
}

export interface SectionsRequest {
  offset: number;
  limit: number;
  version?: string;
}

export const notesApi = {
  /** The chapter's notes PDF as a file (GET /api/v4/notes/:noteId/pdf: the backend fetches it from the file host). */
  pdf(noteId: string): Promise<Blob> {
    return apiClient.download(`/api/v4/notes/${encodeURIComponent(noteId)}/pdf`);
  },

  /** A book's chapters without their notes, and the first sections of the one being opened (`moduleId`, else the first). */
  async chapters(
    courseId: string,
    { moduleId, sections }: { moduleId?: string | null; sections: number },
  ): Promise<NoteChapters> {
    const body = assertOk(
      await apiClient.get<{ data?: { chapters?: Raw[]; first?: Raw | null } }>(
        `/api/v4/notes/courses/${courseId}/chapters`,
        { params: { module_id: moduleId, sections } },
      ),
    );
    return {
      chapters: (body.data?.chapters ?? []).map(toChapterNotes),
      first: body.data?.first ? toNotesPage(body.data.first) : null,
    };
  },

  /** The sections of a chapter's notes from `offset` on; `version` is the one of the sections already loaded. */
  async sections(noteId: string, { offset, limit, version }: SectionsRequest): Promise<NotesPage> {
    const body = assertOk(
      await apiClient.get<{ data?: Raw }>(`/api/v4/notes/${encodeURIComponent(noteId)}/sections`, {
        params: { offset, limit, v: version },
      }),
    );
    return toNotesPage(body.data ?? {});
  },

  async summaryVideo(noteId: string): Promise<SummaryVideo> {
    // The backend re-signs expiring HeyGen links, so video_link is playable.
    const body = assertOk(await apiClient.get<{ data?: Raw }>(`/api/v4/notes/summary-video/${noteId}`));
    const notes = body.data ?? {};
    const narrations = parseJson(notes.narrations);
    return {
      noteId: String(notes.note_id ?? noteId),
      moduleName: text(notes.module_name) ?? '',
      moduleOrder: toNumber(notes.module_order),
      courseName: text(notes.course_name) ?? '',
      description: text(notes.description),
      videoUrl: toVideoUrl(notes.video_link),
      thumbnail: text(notes.video_thumbnail),
      narrations: Array.isArray(narrations)
        ? narrations.filter((n): n is string => typeof n === 'string' && !!n.trim())
        : [],
    };
  },
};
