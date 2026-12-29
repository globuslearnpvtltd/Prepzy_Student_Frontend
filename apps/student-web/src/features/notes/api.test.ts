import { http, HttpResponse } from 'msw';
import { noteChaptersHandler, rawNotesPage } from '@/test/notes';
import { API, server } from '@/test/server';
import { notesApi, toChapterNotes, toNotesPage, toVideoUrl } from './api';
import { prepareNotes } from './document';

describe('notes mapping', () => {
  it('keeps malformed JSON as text and treats "null" strings as empty', () => {
    expect(toVideoUrl('{oops')).toBe('{oops');
    expect(toVideoUrl(' undefined ')).toBeNull();
    expect(toVideoUrl('[{"link":""},{"link":"https://v.test/2.mp4"}]')).toBe('https://v.test/2.mp4');
    expect(toChapterNotes({ student_note_active: true, student_video_active: '1' })).toMatchObject({
      noteId: '',
      notesReady: true,
      videoReady: true,
      moduleOrder: 0,
    });
  });
});

describe('notesApi requests', () => {
  it('maps a book’s chapters', async () => {
    server.use(
      noteChaptersHandler(5, [{ note_id: 1, module_id: 2, module_name: 'Light' }]),
      http.get(`${API}/api/v4/notes/courses/6/chapters`, () => HttpResponse.json({ success: true, data: {} })),
    );
    expect(await notesApi.chapters('5', { sections: 3 })).toEqual({
      chapters: [expect.objectContaining({ noteId: '1', moduleId: '2', moduleName: 'Light' })],
      first: null,
    });
    expect(await notesApi.chapters('6', { sections: 3 })).toEqual({ chapters: [], first: null });
  });

  it('maps sections and sends the version back', async () => {
    let asked = '';
    server.use(
      http.get(`${API}/api/v4/notes/40/sections`, ({ request }) => {
        asked = new URL(request.url).search;
        return HttpResponse.json({
          success: true,
          data: rawNotesPage(40, ['a', 'b', 'c', 'd'], { offset: 1, limit: 2 }),
        });
      }),
    );
    const page = await notesApi.sections('40', { offset: 1, limit: 2, version: '40-1' });
    expect(asked).toBe('?offset=1&limit=2&v=40-1');
    expect(page).toEqual({
      noteId: '40',
      version: '40-1',
      changed: false,
      head: '',
      wrapperClass: null,
      index: [],
      html: ['b', 'c'],
      total: 4,
      next: 3,
    });
    expect(toNotesPage({ sections: 'x', index: [null, {}] })).toMatchObject({
      html: [],
      index: [{ id: '', title: '', section: 0 }],
      total: 0,
      next: null,
    });
  });

  it('falls back to the requested note id and parses JSON narrations', async () => {
    server.use(
      http.get(`${API}/api/v4/notes/summary-video/9`, () =>
        HttpResponse.json({
          success: true,
          data: { narrations: '["One"," ",2]', video_link: '[{"language":"hi","link":"https://v.test/h.mp4"}]' },
        }),
      ),
      http.get(`${API}/api/v4/notes/summary-video/10`, () => HttpResponse.json({ success: true })),
    );
    expect(await notesApi.summaryVideo('9')).toMatchObject({
      noteId: '9',
      narrations: ['One'],
      videoUrl: 'https://v.test/h.mp4',
    });
    expect(await notesApi.summaryVideo('10')).toMatchObject({
      noteId: '10',
      narrations: [],
      videoUrl: null,
      moduleName: '',
    });
  });
});

describe('prepareNotes', () => {
  it('returns nothing for empty notes', () => {
    expect(prepareNotes('', [])).toEqual({ html: '', sections: [], css: '', fonts: [] });
  });

  it('matches index entries by title, ignoring numbering, and by title prefix', () => {
    const doc = prepareNotes('<h2>2.1 Electric Field</h2><h2>Coulomb’s law and its uses</h2><h3>Unrelated</h3>', [
      { anchorId: 'missing', topic: 'Electric field' },
      { anchorId: 'gone', topic: 'Coulomb’s law' },
      { anchorId: 'nowhere', topic: 'Not in the notes' },
      { anchorId: 'x', topic: '!!' },
    ]);
    expect(doc.sections).toEqual([
      { id: 'notes-missing', title: 'Electric field' },
      { id: 'notes-gone', title: 'Coulomb’s law' },
    ]);
    expect(doc.html).toContain('id="notes-missing"');
  });

  it('lists an element once and gives clashing ids a number', () => {
    const doc = prepareNotes('<p id="notes-a">taken</p><h2>A</h2>', [
      { anchorId: 'a', topic: 'A' },
      { anchorId: 'b', topic: 'A' },
    ]);
    expect(doc.sections).toEqual([{ id: 'notes-a-2', title: 'A' }]);
  });

  it('falls back to the notes’ own headings and wraps tables once', () => {
    const doc = prepareNotes('<h1>Only</h1><h3>One</h3><h3>Two</h3><table><tr><td>1</td></tr></table>', []);
    expect(doc.sections.map((s) => s.title)).toEqual(['One', 'Two']);
    expect(doc.html).toContain('<div class="table-scroll"><table>');
    expect(prepareNotes('<p>No headings</p>', []).sections).toEqual([]);
  });
});
