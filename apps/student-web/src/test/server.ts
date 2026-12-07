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
  // Institute feature restrictions (?class_id= optional): nothing restricted unless a test says otherwise
  // (features/feature-access; restrictFeatures / restrictFeatures.perClass in src/test/feature-access.ts).
  http.get(`${API}/api/v4/feature-access/:category/:examId`, () =>
    HttpResponse.json({ success: true, message: 'Feature access fetched', data: { restricted: [] } }),
),
  // Board dashboards ask for the "New on Prepzy" Prepzy Advantage popup: none unless a test offers one.
  http.get(`${API}/api/v4/dashboard/board/:examId/classes/:classId/advantage-offer`, () =>
    HttpResponse.json({ success: true, message: 'Advantage offer fetched', data: null }),
  ),
);
