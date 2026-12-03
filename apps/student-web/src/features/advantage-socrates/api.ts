import { dashboardApiBase, type ExamRef } from '@/shared/config/exams';
import { env } from '@/shared/config/env';
import { apiClient, buildUrl, toApiError } from '@/shared/lib/api-client';
import { ApiError } from '@/shared/lib/errors';
import { assertOk } from '@/shared/lib/unwrap';

// Prepzy Advantage · Ask Socrates (Figma 13.1–13.10). The doubts are answered by the doubt solver's Socrates agent:
//   GET  {dashboardApiBase}/socrates?class_id=         home: doubt count, the books' subjects, the chapter chip
//   GET  …/socrates/doubts                             "Your doubts"
//   POST …/socrates/uploads   (multipart `image`)      store + read a photo / PDF page → { url, text }
//   POST …/socrates/doubts    { subject_id }           start a doubt (plan doubt limit) → { chat_id }
//   GET  …/socrates/doubts/:id                         a doubt's conversation
//   POST …/socrates/doubts/:id/ask?class_id=           { text, attachments, module_id } → Socrates' answer

type Raw = Record<string, unknown>;

/** A photo (or PDF page) may be at most this big (the backend's limit). */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
/** Pictures per message: a PDF's first 5 pages plus a photo. */
export const MAX_ATTACHMENTS = 6;
/** PDF pages sent (each becomes a picture). */
export const MAX_PDF_PAGES = 5;
/** Socrates can take a while on a long question. */
const ASK_TIMEOUT_MS = 120_000;

export interface SocratesChapter {
  courseId: number;
  moduleId: number;
  /** Position in the book: "Ch 5". */
  number: number;
  title: string;
  subjectId: number | null;
  subjectName: string | null;
}

export interface SocratesHome {
  doubtCount: number;
  subjects: { id: number; name: string }[];
  chapter: SocratesChapter | null;
}

export interface DoubtSummary {
  chatId: number;
  title: string;
  preview: string;
  subjectId: number | null;
  subjectName: string | null;
  lastMessageAt: string | null;
}

export interface DoubtMessage {
  id: string;
  from: 'student' | 'socrates';
  text: string;
  images: string[];
  createdAt: string | null;
}

export interface Doubt {
  chatId: number;
  title: string;
  subjectId: number | null;
  subjectName: string | null;
  messages: DoubtMessage[];
}

/** An uploaded picture: its stored URL and what Socrates read in it. */
export interface Attachment {
  url: string;
  text: string;
}

const num = (value: unknown): number | null => {
  const n = Number(value);
  return value === null || value === undefined || value === '' || !Number.isFinite(n) ? null : n;
};
const str = (value: unknown): string =>
  typeof value === 'string' ? value : value === null || value === undefined ? '' : String(value);
const strOrNull = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value : null);
const objects = (value: unknown): Raw[] =>
  Array.isArray(value) ? value.filter((v): v is Raw => !!v && typeof v === 'object') : [];

export function toChapter(raw: unknown): SocratesChapter | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Raw;
  const moduleId = num(row.module_id);
  if (!moduleId) return null;
  return {
    courseId: num(row.course_id) ?? 0,
    moduleId,
    number: Math.max(1, num(row.number) ?? 1),
    title: str(row.title),
    subjectId: num(row.subject_id),
    subjectName: strOrNull(row.subject_name),
  };
}

export function toHome(raw: unknown): SocratesHome {
  const row = (raw && typeof raw === 'object' ? raw : {}) as Raw;
  return {
    doubtCount: num(row.doubt_count) ?? 0,
    subjects: objects(row.subjects)
      .map((s) => ({ id: num(s.subject_id) ?? 0, name: str(s.subject_name) }))
      .filter((s) => s.id > 0 && s.name),
    chapter: toChapter(row.chapter),
  };
}

export const toDoubts = (raw: unknown): DoubtSummary[] =>
  objects((raw as Raw | null)?.doubts).map((row) => ({
    chatId: num(row.chat_id) ?? 0,
    title: str(row.title) || 'New doubt',
    preview: str(row.preview),
    subjectId: num(row.subject_id),
    subjectName: strOrNull(row.subject_name),
    lastMessageAt: strOrNull(row.last_message_at),
  }));

export function toDoubt(raw: unknown): Doubt {
  const row = (raw && typeof raw === 'object' ? raw : {}) as Raw;
  const chat = (row.chat && typeof row.chat === 'object' ? row.chat : {}) as Raw;
  return {
    chatId: num(chat.chat_id) ?? 0,
    title: str(chat.title) || 'New doubt',
    subjectId: num(chat.subject_id),
    subjectName: strOrNull(chat.subject_name),
    messages: objects(row.messages).map((m, i) => ({
      id: `m-${num(m.message_id) ?? i}`,
      from: m.from === 'student' ? 'student' : 'socrates',
      text: str(m.text),
      images: Array.isArray(m.images) ? m.images.filter((u): u is string => typeof u === 'string' && !!u) : [],
      createdAt: strOrNull(m.created_at),
    })),
  };
}

/** "Physics" from "PHYSICS". */
export const titleCase = (value: string): string => value.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase());

/** "1.2 MB" / "640 KB". */
export function fileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1).replace(/\.0$/, '')} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** "10:21 AM" (the viewer's time). */
export const timeLabel = (iso: string | null): string => {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).format(date).toUpperCase();
};

/** The list's day groups: Today, Yesterday, This week, Earlier. */
export function dayGroup(iso: string | null, now = new Date()): 'Today' | 'Yesterday' | 'This week' | 'Earlier' {
  if (!iso) return 'Earlier';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Earlier';
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(now) - start(date)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return days < 7 ? 'This week' : 'Earlier';
}

/**
 * Uploads one picture with progress (fetch can't report upload progress). Resolves to { url, text }; rejects with an
 * ApiError like the api client (status 0 offline / aborted).
 */
function uploadPicture(
  path: string,
  file: Blob,
  name: string,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<Attachment> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', buildUrl(env.apiUrl, path));
    xhr.withCredentials = true;
    xhr.responseType = 'text';
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress)
        onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
    };
    xhr.onload = () => {
      let body: unknown;
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : undefined;
      } catch {
        body = xhr.responseText;
      }
      if (xhr.status < 200 || xhr.status >= 300) return reject(toApiError(xhr.status, body));
      const data = (body as { data?: Raw } | undefined)?.data;
      if (!data || typeof data.url !== 'string') {
        return reject(
          new ApiError({ status: 500, code: 'UPLOAD_FAILED', message: "Couldn't add this photo. Please try again." }),
        );
      }
      onProgress?.(100);
      resolve({ url: data.url, text: str(data.text) });
    };
    xhr.onerror = () =>
      reject(
        new ApiError({
          status: 0,
          code: 'NETWORK',
          message: 'You seem to be offline. Check your connection and try again.',
        }),
      );
    xhr.onabort = () => reject(new ApiError({ status: 0, code: 'ABORTED', message: 'Upload cancelled' }));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    const form = new FormData();
    form.append('image', file, name);
    xhr.send(form);
  });
}

/** Today's Socrates helps (GET …/socrates/usage); limit null = unlimited. */
export interface SocratesUsage {
  limit: number | null;
  used: number;
}

export const socratesApi = {
  async usage(exam: ExamRef, classId: number | null): Promise<SocratesUsage> {
    const body = assertOk(
      await apiClient.get<{ success?: boolean; data?: Raw }>(`${dashboardApiBase(exam)}/socrates/usage`, {
        params: { class_id: classId },
      }),
    );
    const limit = body?.data?.limit;
    return { limit: limit === null || limit === undefined ? null : num(limit), used: num(body?.data?.used) ?? 0 };
  },

  async home(exam: ExamRef, classId: number | null): Promise<SocratesHome> {
    const body = assertOk(
      await apiClient.get<{ success?: boolean; data?: Raw }>(`${dashboardApiBase(exam)}/socrates`, {
        params: { class_id: classId },
      }),
    );
    return toHome(body?.data ?? null);
  },

  async doubts(exam: ExamRef): Promise<DoubtSummary[]> {
    const body = assertOk(
      await apiClient.get<{ success?: boolean; data?: Raw }>(`${dashboardApiBase(exam)}/socrates/doubts`),
    );
    return toDoubts(body?.data ?? null);
  },

  async doubt(exam: ExamRef, chatId: number): Promise<Doubt> {
    const body = assertOk(
      await apiClient.get<{ success?: boolean; data?: Raw }>(`${dashboardApiBase(exam)}/socrates/doubts/${chatId}`),
    );
    return toDoubt(body?.data ?? null);
  },

  async start(exam: ExamRef, classId: number | null, subjectId: number | null): Promise<number> {
    const body = assertOk(
      await apiClient.post<{ success?: boolean; data?: Raw }>(
        `${dashboardApiBase(exam)}/socrates/doubts`,
        { subject_id: subjectId },
        { params: { class_id: classId } },
      ),
    );
    const id = num(body?.data?.chat_id);
    if (!id)
      throw new ApiError({
        status: 500,
        code: 'EMPTY_RESPONSE',
        message: "Couldn't start your doubt. Please try again.",
      });
    return id;
  },

  upload: (exam: ExamRef, file: Blob, name: string, onProgress?: (percent: number) => void, signal?: AbortSignal) =>
    uploadPicture(`${dashboardApiBase(exam)}/socrates/uploads`, file, name, onProgress, signal),

  async ask(
    exam: ExamRef,
    classId: number | null,
    chatId: number,
    input: { text: string; attachments: Attachment[]; moduleId: number | null },
  ): Promise<{ text: string; image: string | null }> {
    const body = assertOk(
      await apiClient.post<{ success?: boolean; data?: Raw }>(
        `${dashboardApiBase(exam)}/socrates/doubts/${chatId}/ask`,
        { text: input.text, attachments: input.attachments, module_id: input.moduleId },
        { params: { class_id: classId }, timeout: ASK_TIMEOUT_MS },
      ),
    );
    return { text: str(body?.data?.text), image: strOrNull(body?.data?.image) };
  },
};
