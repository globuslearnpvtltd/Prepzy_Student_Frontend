import { http, HttpResponse } from 'msw';
import { API } from './server';

type Raw = Record<string, unknown>;

/** One page of a chapter's notes as the backend sends it (GET /api/v4/notes/:noteId/sections). */
export function rawNotesPage(noteId: number, sections: string[], { offset = 0, limit = 3, ...extra }: Raw = {}) {
  const from = Number(offset);
  const next = from + Number(limit);
  const index = sections.flatMap((html, section) =>
    Array.from(html.matchAll(/<h[1-4] id="([^"]+)">([^<]*)</g), (m) => ({ id: m[1], title: m[2], section })),
  );
  return {
    note_id: noteId,
    content_version: `${noteId}-1`,
    version_changed: false,
    document: from === 0 ? { head: '', wrapper_class: null } : null,
    index: from === 0 ? index : null,
    sections: sections.slice(from, next).map((html, i) => ({ index: from + i, anchor_id: null, title: null, html })),
    total_sections: sections.length,
    has_more: next < sections.length,
    next_offset: next < sections.length ? next : null,
    ...extra,
  };
}

/** Answers a chapter's sections request by request; `seen` collects the requested offsets. */
export const noteSectionsHandler = (noteId: number, sections: string[], extra: Raw = {}, seen: string[] = []) =>
  http.get(`${API}/api/v4/notes/${noteId}/sections`, ({ request }) => {
    const query = new URL(request.url).searchParams;
    seen.push(query.get('offset') ?? '');
    const data = rawNotesPage(noteId, sections, { offset: query.get('offset'), limit: query.get('limit'), ...extra });
    return HttpResponse.json({ success: true, data });
  });

/** A book's chapter list (GET /api/v4/notes/courses/:courseId/chapters). */
export const noteChaptersHandler = (courseId: number | string, chapters: Raw[]) =>
  http.get(`${API}/api/v4/notes/courses/${courseId}/chapters`, () =>
    HttpResponse.json({ success: true, data: { chapters } }),
  );
