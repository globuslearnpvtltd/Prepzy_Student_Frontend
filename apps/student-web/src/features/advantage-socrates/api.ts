import { dashboardApiBase, type ExamRef } from '@/shared/config/exams';
import { env } from '@/shared/config/env';
import { apiClient, buildUrl, toApiError } from '@/shared/lib/api-client';
import { ApiError } from '@/shared/lib/errors';
import { assertOk } from '@/shared/lib/unwrap';

// Prepzy Advantage Socrates pieces still used by the workbook's Solve with AI chat (Ask Socrates itself is now the doubt
// solver, features/doubt-solver):
//   POST {dashboardApiBase}/socrates/uploads (multipart `image`)  store + read a photo / PDF page → { url, text }
//   GET  …/socrates/usage?class_id=                               today's Socrates helps

type Raw = Record<string, unknown>;

/** A photo (or PDF page) may be at most this big (the backend's limit). */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
/** PDF pages sent (each becomes a picture). */
export const MAX_PDF_PAGES = 5;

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

/** "1.2 MB" / "640 KB". */
export function fileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1).replace(/\.0$/, '')} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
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

  upload: (exam: ExamRef, file: Blob, name: string, onProgress?: (percent: number) => void, signal?: AbortSignal) =>
    uploadPicture(`${dashboardApiBase(exam)}/socrates/uploads`, file, name, onProgress, signal),
};
