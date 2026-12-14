import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

export const API = 'http://api.test';

/** The exam catalog every exam page loads (GET /api/v4/exams). Tests can override it with server.use(...). */
export const EXAM_CATALOG = [
  { exam_id: 1, exam_name: 'CBSE', exam_slice: 'cbse', category: 'board' },
  { exam_id: 2, exam_name: 'NEET-UG', exam_slice: 'neet-ug', category: 'competitive' },
];

/** Mock backend for tests. Each test adds the handlers it needs with server.use(...). */
export const server = setupServer(
  http.get(`${API}/api/v4/exams`, () => HttpResponse.json({ success: true, message: 'Exams fetched', data: EXAM_CATALOG })),
  // My Account's "Your devices": just this browser unless a test lists more.
  http.get(`${API}/api/v4/student/account/sessions`, () =>
    HttpResponse.json({
      success: true,
      message: 'Sessions fetched',
      data: { sessions: [{ id: 'current', browser: 'Chrome on macOS', created_at: '2026-12-01T10:00:00.000Z', current: true }] },
    }),
  ),
  // Board dashboards ask for the "New on Prepzy" Prepzy Advantage popup: none unless a test offers one.
  http.get(`${API}/api/v4/dashboard/board/:examId/classes/:classId/advantage-offer`, () =>
    HttpResponse.json({ success: true, message: 'Advantage offer fetched', data: null }),
  ),
);
