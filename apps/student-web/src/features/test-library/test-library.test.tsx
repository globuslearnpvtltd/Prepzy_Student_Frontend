import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { catalogExams } from '@/shared/config/exams';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { navigation } from '@/test/setup';
import { BoardPaperSets } from './board';
import { CuetDailyPractice } from './cuet-daily-practice';
import { CustomTestCreate, CustomTests } from './custom-tests';
import { DailyPractice } from './daily-practice';
import { TestLibrary } from './library';
import { testExam } from '@/test/exams';

const neet = testExam('neet');
const cbse = testExam('cbse');
const cuet = catalogExams([{ examId: 13, name: 'CUET-UG', examSlice: 'cuet-ug', category: 'competitive' }])[0]!;

const plan = (classId: number) =>
  http.get(`${API}/api/v4/student/plans/active`, () =>
    HttpResponse.json({
      success: true,
      data: { plans: [{ plan_id: 1, class_id: classId, class_name: 'X', duration_months: 12, status: 'active' }] },
    }),
  );

const mockSet = (id: number, extra: Record<string, unknown>) => ({
  set_id: id,
  name: `NEET Full Mock ${id}`,
  duration: 180,
  question_count: 180,
  attempt_count: 0,
  status: 'pending',
  ongoing_session: null,
  ...extra,
});

describe('NEET mock tests', () => {
  it('shows stats, the ongoing test, paper cards and previous submissions', async () => {
    server.use(
      plan(20),
      http.get(`${API}/api/v4/assessments/competitive/2/mock/sets`, ({ request }) => {
        const query = new URL(request.url).searchParams;
        expect([query.get('class_id'), query.get('variant')]).toEqual(['20', 'full']);
        return HttpResponse.json({
          success: true,
          data: {
            sets: [
              mockSet(4, { attempt_count: 1, status: 'completed' }),
              mockSet(5, { status: 'in_progress', ongoing_session: { remaining_seconds: 5400 } }),
              mockSet(6, {}),
            ],
          },
        });
      }),
      http.get(`${API}/api/v4/assessments/competitive/2/mock/best-score`, () =>
        HttpResponse.json({ success: true, data: { obtained: 486, total: 720 } }),
      ),
      http.get(`${API}/api/v4/assessments/competitive/2/mock/attempts`, () =>
        HttpResponse.json({
          success: true,
          data: [
            {
              attempt_id: 1,
              set_id: 4,
              name: 'NEET Full Mock 4',
              total_marks: 720,
              total_marks_obtained: 486,
              attempt_date: '2026-11-10T09:30:00Z',
            },
          ],
        }),
      ),
      http.get(`${API}/api/v4/assessments/competitive/2/mock/sets/4/attempts`, () =>
        HttpResponse.json({
          success: true,
          data: {
            name: 'NEET Full Mock 4',
            attempts: [
              {
                attempt_id: 9,
                attempt_number: 1,
                total_marks: 720,
                total_marks_obtained: 400,
                attempt_date: '2026-11-01T00:00:00Z',
              },
            ],
          },
        }),
      ),
    );
    renderWithProviders(<TestLibrary kind="mock" />, { exam: neet });

    expect(await screen.findByText('1H 30M LEFT')).toBeInTheDocument();
    expect(screen.getByText('486/720')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Resume Test' })).toHaveAttribute('href', '/neet/tests/mock/5');
    expect(screen.getByRole('link', { name: 'Start Test' })).toHaveAttribute('href', '/neet/tests/mock/6');
    expect(screen.getByRole('link', { name: 'Attempt Again' })).toHaveAttribute('href', '/neet/tests/mock/4');
    expect(await screen.findByRole('link', { name: 'Review' })).toHaveAttribute('href', '/neet/tests/mock/result/1');

    await userEvent.selectOptions(screen.getByRole('combobox'), 'completed');
    expect(screen.queryByText('NEET Full Mock 6')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'View Attempts' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('link', { name: 'Review' })).toHaveAttribute(
      'href',
      '/neet/tests/mock/result/9',
    );
  });

  it('filters subject mock tests by subject, first subject picked, and keeps the status filter', async () => {
    server.use(
      plan(20),
      http.get(`${API}/api/v4/assessments/competitive/2/mock/sets`, ({ request }) => {
        const subjectWise = new URL(request.url).searchParams.get('variant') === 'subject';
        const sub = (id: number, subjectId: number, subject: string, name: string, extra = {}) =>
          mockSet(id, { subject_id: subjectId, subject_name: subject, name, ...extra });
        return HttpResponse.json({
          success: true,
          data: {
            sets: subjectWise
              ? [
                  sub(11, 3, 'NEET-Botany', 'Botany Mock 1'),
                  sub(12, 3, 'NEET-Botany', 'Botany Mock 2', { status: 'completed', attempt_count: 1 }),
                  sub(13, 5, 'NEET-Physics', 'Physics Mock 1'),
                ]
              : [mockSet(4, {})],
          },
        });
      }),
      http.get(`${API}/api/v4/assessments/competitive/2/mock/best-score`, () =>
        HttpResponse.json({ success: true, data: null }),
      ),
      http.get(`${API}/api/v4/assessments/competitive/2/mock/attempts`, () =>
        HttpResponse.json({ success: true, data: [] }),
      ),
    );
    renderWithProviders(<TestLibrary kind="mock" />, { exam: neet });

    expect(await screen.findByText('NEET Full Mock 4')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Subject' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: 'Subject Mock Tests' }));
    const tabs = await screen.findByRole('group', { name: 'Subject' });
    expect(
      within(tabs)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Botany', 'Physics']);
    expect(within(tabs).getByRole('button', { name: 'Botany' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Botany Mock 1')).toBeInTheDocument();
    expect(screen.getByText('Botany Mock 2')).toBeInTheDocument();
    expect(screen.queryByText('Physics Mock 1')).not.toBeInTheDocument();
    // The summary counts every subject.
    expect(screen.getByText('3')).toBeInTheDocument();

    await userEvent.click(within(tabs).getByRole('button', { name: 'Physics' }));
    expect(screen.getByText('Physics Mock 1')).toBeInTheDocument();
    expect(screen.queryByText('Botany Mock 1')).not.toBeInTheDocument();

    await userEvent.click(within(tabs).getByRole('button', { name: 'Botany' }));
    await userEvent.selectOptions(screen.getByRole('combobox'), 'completed');
    expect(screen.getByText('Botany Mock 2')).toBeInTheDocument();
    expect(screen.queryByText('Botany Mock 1')).not.toBeInTheDocument();

    await userEvent.click(within(tabs).getByRole('button', { name: 'Physics' }));
    expect(screen.getByText('No tests match this filter.')).toBeInTheDocument();
  });

  it('shows an empty state and an error', async () => {
    server.use(
      plan(20),
      http.get(`${API}/api/v4/assessments/competitive/2/pyq/sets`, () =>
        HttpResponse.json({ success: true, data: { sets: [] } }),
      ),
    );
    const { unmount } = renderWithProviders(<TestLibrary kind="pyq" />, { exam: neet });
    expect(await screen.findByText('No tests yet')).toBeInTheDocument();
    unmount();

    server.use(
      http.get(`${API}/api/v4/assessments/competitive/2/pyq/sets`, () =>
        HttpResponse.json({ success: false, message: 'Server down' }, { status: 500 }),
      ),
    );
    renderWithProviders(<TestLibrary kind="pyq" />, { exam: neet });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('board paper sets', () => {
  it('lists papers with stats and the right actions per status', async () => {
    server.use(
      plan(12),
      http.get(`${API}/api/v4/assessments/board/1/pyq/sets`, ({ request }) => {
        expect(new URL(request.url).searchParams.get('subject_id')).toBe('3');
        return HttpResponse.json({
          success: true,
          data: {
            papers: [
              {
                set_id: 18,
                set_number: 1,
                year: 2024,
                subject_name: 'Physics',
                total_questions: 33,
                status: 'pending',
                total_marks: 70,
              },
              {
                set_id: 19,
                set_number: 1,
                year: 2023,
                subject_name: 'Physics',
                total_questions: 33,
                status: 'completed',
                total_marks: 70,
                latest_marks: 61,
                latest_attempt_id: 301,
                attempt_count: 2,
              },
            ],
            stats: { total: 2, completed: 1, in_progress: 0, pending: 1 },
          },
        });
      }),
    );
    renderWithProviders(<BoardPaperSets kind="pyq" subjectId="3" />, { exam: cbse });
    expect(await screen.findByText('61/70')).toBeInTheDocument();
    expect(screen.getByText('87%')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start Now' })).toHaveAttribute('href', '/cbse/tests/pyq/18');
    expect(screen.getByRole('link', { name: 'Review' })).toHaveAttribute('href', '/cbse/tests/pyq/result/301');
    expect(screen.getByRole('link', { name: 'Retake' })).toHaveAttribute('href', '/cbse/tests/pyq/19');
    expect(screen.getByText('Total Papers').nextSibling).toHaveTextContent('02');
  });

  it('explains when nothing matches', async () => {
    server.use(
      plan(12),
      http.get(`${API}/api/v4/assessments/board/1/mock/sets`, () =>
        HttpResponse.json({ success: true, data: { papers: [] } }),
      ),
    );
    renderWithProviders(<BoardPaperSets kind="mock" subjectId="1" />, { exam: cbse });
    expect(await screen.findByText('No papers found')).toBeInTheDocument();
  });
});

describe('custom tests', () => {
  it('lists saved tests and past attempts', async () => {
    server.use(
      http.get(`${API}/api/v4/assessments/competitive/2/custom/sets`, () =>
        HttpResponse.json({
          success: true,
          data: {
            sets: [
              {
                set_id: 2,
                set_number: 2,
                subject_name: 'NEET-Botany',
                module_name: 'Plant kingdom',
                topics: [{ title: 'Algae' }],
                total_questions: 10,
                attempt_count: 0,
              },
            ],
          },
        }),
      ),
      http.get(`${API}/api/v4/assessments/competitive/2/custom/attempts`, () =>
        HttpResponse.json({
          success: true,
          data: [
            {
              attempt_id: 64,
              set_id: 1,
              attempt_number: 1,
              subject_name: 'NEET-Biology',
              module_name: 'Cell',
              total_marks: 80,
              total_marks_obtained: 56,
            },
          ],
        }),
      ),
    );
    renderWithProviders(<CustomTests />, { exam: neet });
    expect(await screen.findByText('Plant kingdom')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start' })).toHaveAttribute('href', '/neet/tests/custom/2');
    await userEvent.click(screen.getByRole('tab', { name: /Past exams/ }));
    expect(await screen.findByRole('link', { name: 'Review' })).toHaveAttribute('href', '/neet/tests/custom/result/64');
  });

  it('builds a test: subject → chapter → topics → generate asks "Take Test Now" (player) or "Save for Later"', async () => {
    let generated: unknown;
    server.use(
      http.get(`${API}/api/v4/dashboard/competitive/2/subject-progress`, () =>
        HttpResponse.json({
          success: true,
          data: [{ subject_id: 3, subject_name: 'NEET-Botany', total_chapters: 18, course_ids: '1' }],
        }),
      ),
      http.get(`${API}/api/v4/assessments/competitive/2/custom/chapters/3`, () =>
        HttpResponse.json({ success: true, data: [{ module_id: 14, module_name: 'Cell', topic_count: 3 }] }),
      ),
      http.get(`${API}/api/v4/assessments/competitive/2/custom/chapters/14/topics`, () =>
        HttpResponse.json({
          success: true,
          data: [
            { lecture_id: 1, title: 'Cell theory' },
            { lecture_id: 2, title: 'Organelles' },
          ],
        }),
      ),
      http.post(`${API}/api/v4/assessments/competitive/2/custom/sets`, async ({ request }) => {
        generated = await request.json();
        return HttpResponse.json({ success: true, message: 'Custom test created', data: { set_id: 77 } });
      }),
    );
    renderWithProviders(<CustomTestCreate />, { exam: neet });
    await userEvent.click(await screen.findByRole('button', { name: /Botany/ }));
    await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
    await userEvent.click(await screen.findByRole('button', { name: /3 topics/ }));
    await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
    await userEvent.click(await screen.findByRole('button', { name: /Organelles/ }));
    await userEvent.click(screen.getByRole('button', { name: 'hard' }));
    await userEvent.click(screen.getByRole('button', { name: /Create test/ }));
    const done = await screen.findByRole('dialog', { name: 'Test Generated Successfully!' });
    expect(navigation.push).not.toHaveBeenCalled();
    expect(within(done).getByText('Chapter')).toBeInTheDocument();
    expect(within(done).getByText('Cell')).toBeInTheDocument();
    expect(within(done).getByText('Hard')).toBeInTheDocument();
    expect(within(done).getByText('Find it under Custom Test')).toBeInTheDocument();
    await userEvent.click(within(done).getByRole('button', { name: /Take Test Now/ }));
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/neet/tests/custom/77'));
    expect(generated).toEqual({ module_id: 14, topic_ids: [2], difficulty_level: 'hard' });
  });

  it('"Save for Later" after creating goes back to the Custom Test page', async () => {
    server.use(
      http.get(`${API}/api/v4/dashboard/competitive/2/subject-progress`, () =>
        HttpResponse.json({
          success: true,
          data: [{ subject_id: 3, subject_name: 'NEET-Botany', total_chapters: 18, course_ids: '1' }],
        }),
      ),
      http.get(`${API}/api/v4/assessments/competitive/2/custom/chapters/3`, () =>
        HttpResponse.json({ success: true, data: [{ module_id: 14, module_name: 'Cell', topic_count: 3 }] }),
      ),
      http.get(`${API}/api/v4/assessments/competitive/2/custom/chapters/14/topics`, () =>
        HttpResponse.json({ success: true, data: [{ lecture_id: 1, title: 'Cell theory' }] }),
      ),
      http.post(`${API}/api/v4/assessments/competitive/2/custom/sets`, () =>
        HttpResponse.json({ success: true, message: 'Custom test created', data: { set_id: 78 } }),
      ),
    );
    renderWithProviders(<CustomTestCreate />, { exam: neet });
    await userEvent.click(await screen.findByRole('button', { name: /Botany/ }));
    await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
    await userEvent.click(await screen.findByRole('button', { name: /3 topics/ }));
    await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
    await userEvent.click(await screen.findByRole('button', { name: /Cell theory/ }));
    await userEvent.click(screen.getByRole('button', { name: /Create test/ }));
    const done = await screen.findByRole('dialog', { name: 'Test Generated Successfully!' });
    await userEvent.click(within(done).getByRole('button', { name: /Save for Later/ }));
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/neet/custom-test'));
    expect(navigation.push).not.toHaveBeenCalledWith('/neet/tests/custom/78');
  });
});

describe('daily practice', () => {
  it("shows today's paper and the month's papers", async () => {
    server.use(
      http.get(`${API}/api/v4/assessments/competitive/2/dpp/live`, () =>
        HttpResponse.json({
          success: true,
          data: { dpp: { dpp_id: 9, dpp_name: 'DPP 14 Nov' }, question_count: 15, attempt: null },
        }),
      ),
      http.get(`${API}/api/v4/assessments/competitive/2/dpp/months`, () =>
        HttpResponse.json({ success: true, data: [{ year: 2026, month: 11, first_dpp_id: 7 }] }),
      ),
      http.get(`${API}/api/v4/assessments/competitive/2/dpp/sets`, ({ request }) => {
        const query = new URL(request.url).searchParams;
        expect([query.get('month'), query.get('year')]).toEqual(['11', '2026']);
        return HttpResponse.json({
          success: true,
          data: [
            { dpp_id: 7, dpp_name: 'DPP 12 Nov', dpp_date: '2026-11-12', attempted: true, attempt_id: 55 },
            { dpp_id: 8, dpp_name: 'DPP 13 Nov', dpp_date: '2026-11-13', attempted: false, attempt_id: null },
          ],
        });
      }),
    );
    renderWithProviders(<DailyPractice />, { exam: neet });
    expect(await screen.findByRole('link', { name: 'Start Now' })).toHaveAttribute('href', '/neet/tests/dpp/9');
    expect(await screen.findByRole('link', { name: 'Result' })).toHaveAttribute('href', '/neet/tests/dpp/result/55');
    expect(screen.getByRole('link', { name: 'Start' })).toHaveAttribute('href', '/neet/tests/dpp/8');
  });

  it('says when there are no papers yet', async () => {
    server.use(
      http.get(`${API}/api/v4/assessments/competitive/2/dpp/live`, () =>
        HttpResponse.json({ success: true, data: null }),
      ),
      http.get(`${API}/api/v4/assessments/competitive/2/dpp/months`, () =>
        HttpResponse.json({ success: true, data: [] }),
      ),
    );
    renderWithProviders(<DailyPractice />, { exam: neet });
    expect(await screen.findByText('No practice papers yet')).toBeInTheDocument();
  });
});

describe('CUET mock tests', () => {
  it('lists subject mocks only: no full-length tab', async () => {
    const variants: (string | null)[] = [];
    server.use(
      plan(30),
      http.get(`${API}/api/v4/assessments/competitive/13/mock/sets`, ({ request }) => {
        variants.push(new URL(request.url).searchParams.get('variant'));
        return HttpResponse.json({
          success: true,
          data: { sets: [mockSet(829, { subject_id: 12, subject_name: 'PHYSICS', name: 'Physics Mock 1' })] },
        });
      }),
      http.get(`${API}/api/v4/assessments/competitive/13/mock/best-score`, () =>
        HttpResponse.json({ success: true, data: null }),
      ),
      http.get(`${API}/api/v4/assessments/competitive/13/mock/attempts`, () =>
        HttpResponse.json({ success: true, data: [] }),
      ),
    );
    renderWithProviders(<TestLibrary kind="mock" />, { exam: cuet });

    expect(await screen.findByText('Physics Mock 1')).toBeInTheDocument();
    expect(variants).toEqual(['subject']);
    expect(screen.queryByRole('tab', { name: 'Full Mock Tests' })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Subject' })).toBeInTheDocument();
    expect(screen.getByText('Attempt subject mock tests designed to simulate the CUET-UG exam.')).toBeInTheDocument();
  });

  it("lists the class's PYQs by subject, one tab each", async () => {
    const classIds: (string | null)[] = [];
    server.use(
      plan(30),
      http.get(`${API}/api/v4/assessments/competitive/13/pyq/sets`, ({ request }) => {
        classIds.push(new URL(request.url).searchParams.get('class_id'));
        return HttpResponse.json({
          success: true,
          data: {
            sets: [
              mockSet(701, { subject_id: 35, subject_name: 'GENERAL APTITUDE', name: 'CUET GAT 2025' }),
              mockSet(702, { subject_id: 12, subject_name: 'PHYSICS', name: 'CUET Physics 2025' }),
            ],
          },
        });
      }),
      http.get(`${API}/api/v4/assessments/competitive/13/pyq/best-score`, () => HttpResponse.json({ success: true, data: null })),
      http.get(`${API}/api/v4/assessments/competitive/13/pyq/attempts`, () => HttpResponse.json({ success: true, data: [] })),
    );
    renderWithProviders(<TestLibrary kind="pyq" />, { exam: cuet });

    expect(await screen.findByText('CUET GAT 2025')).toBeInTheDocument();
    expect(classIds).toEqual(['30']);
    expect(screen.getByText('Solve actual CUET-UG papers from previous years under real exam conditions.')).toBeInTheDocument();
    expect(screen.queryByText('CUET Physics 2025')).not.toBeInTheDocument();

    await userEvent.click(within(screen.getByRole('group', { name: 'Subject' })).getAllByRole('button')[1]!);
    expect(screen.getByText('CUET Physics 2025')).toBeInTheDocument();
    expect(screen.queryByText('CUET GAT 2025')).not.toBeInTheDocument();
  });
});

describe('CUET daily DPPs', () => {
  const CUET_V4 = `${API}/api/v4/assessments/competitive/13`;
  const paper = (dppId: number, subjectId: number, subject: string, extra: Record<string, unknown> = {}) => ({
    dpp_id: dppId,
    subject_id: subjectId,
    subject_name: subject,
    chapter_title: `${subject} chapter`,
    question_count: 8,
    attempt: null,
    attempted_questions: 0,
    correct_answers: null,
    ...extra,
  });
  const done = (attemptId: number, correct: number) => ({
    attempt: { status: 'submitted', attempt_id: attemptId },
    attempted_questions: 8,
    correct_answers: correct,
  });
  // Today is Sunday 20 Dec: English done, Physics paused. Friday 18 Dec: English done, GAT never opened.
  const papers: Record<string, unknown[]> = {
    today: [
      paper(20, 1, 'English', done(70, 7)),
      paper(21, 2, 'Hindi'),
      paper(22, 3, 'General Aptitude'),
      paper(23, 4, 'Physics', { attempt: { status: 'in_progress', attempt_id: 71 }, attempted_questions: 4 }),
    ],
    '2026-12-18': [paper(10, 1, 'English', done(60, 8)), paper(12, 3, 'General Aptitude')],
  };
  let calendars: string[] = [];
  const handlers = [
    plan(30),
    http.get(`${CUET_V4}/dpp/day`, ({ request }) => {
      const query = new URL(request.url).searchParams;
      expect(query.get('class_id')).toBe('30');
      return HttpResponse.json({ success: true, data: papers[query.get('date') ?? 'today'] ?? [] });
    }),
    http.get(`${CUET_V4}/dpp/calendar`, ({ request }) => {
      const query = new URL(request.url).searchParams;
      calendars.push(`${query.get('from')}..${query.get('to')}`);
      return HttpResponse.json({
        success: true,
        data: [
          { date: '2026-12-18', subject_id: 1, dpp_id: 10, status: 'submitted' },
          { date: '2026-12-18', subject_id: 3, dpp_id: 12, status: null },
        ],
      });
    }),
  ];
  const realMatchMedia = window.matchMedia;
  beforeEach(() => {
    calendars = [];
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-20T10:00:00'));
  });
  afterEach(() => {
    vi.useRealTimers();
    window.matchMedia = realMatchMedia;
  });

  it('phones: today’s summary, a week of days and the picked day’s papers (a past day’s unopened one missed, still open)', async () => {
    server.use(...handlers);
    renderWithProviders(<CuetDailyPractice />, { exam: cuet });
    expect(await screen.findByRole('heading', { name: 'Today’s DPPs' })).toBeInTheDocument();
    expect(screen.getByText('4 subjects · 8 questions each · no timer')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Resume Physics' })).toHaveAttribute('href', '/cuet-ug/tests/dpp/23');
    expect(screen.getByRole('heading', { name: 'Today, Sun 20 Dec' })).toBeInTheDocument();
    expect(screen.getAllByText('1 of 4 done')).toHaveLength(2);
    expect(screen.getByRole('link', { name: /English.*Done · 7\/8/ })).toHaveAttribute(
      'href',
      '/cuet-ug/tests/dpp/result/70',
    );
    expect(screen.getByRole('link', { name: /Physics.*4 of 8 done/ })).toHaveAttribute('href', '/cuet-ug/tests/dpp/23');
    expect(screen.getByRole('link', { name: /GAT.*8 questions/ })).toHaveAttribute('href', '/cuet-ug/tests/dpp/22');

    expect(screen.getByText('14 to 20 Dec')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next week' })).toBeDisabled();
    await waitFor(() => expect(calendars).toEqual(['2026-12-14..2026-12-20']));
    await userEvent.click(screen.getByRole('button', { name: 'Friday 18 December' }));
    expect(screen.getByRole('heading', { name: 'Friday, 18 Dec' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /GAT.*Missed · still open/ })).toHaveAttribute(
      'href',
      '/cuet-ug/tests/dpp/12',
    );
    expect(screen.getByText('1 of 2 done')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    expect(screen.getByText('7 to 13 Dec')).toBeInTheDocument();
    await waitFor(() => expect(calendars).toContain('2026-12-07..2026-12-13'));
  });

  it('desktop: subject tabs, the picked paper to resume, start or see, and a month of its past days', async () => {
    window.matchMedia = ((query: string) => ({
      matches: true,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    server.use(...handlers);
    renderWithProviders(<CuetDailyPractice />, { exam: cuet });

    // The paused paper first.
    expect(await screen.findByRole('heading', { name: 'Physics DPP' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Physics/, pressed: true })).toBeInTheDocument();
    expect(screen.getByText('4 of 8 answered')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Resume' })).toHaveAttribute('href', '/cuet-ug/tests/dpp/23');
    expect(screen.getByRole('link', { name: 'Ask' })).toHaveAttribute('href', '/cuet-ug/doubt-solver');

    await userEvent.click(screen.getByRole('button', { name: /Hindi/ }));
    expect(screen.getByText('Ready when you are')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start' })).toHaveAttribute('href', '/cuet-ug/tests/dpp/21');

    await userEvent.click(screen.getByRole('button', { name: /English/ }));
    expect(screen.getByText('Done · 7/8 right')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See result' })).toHaveAttribute('href', '/cuet-ug/tests/dpp/result/70');

    // The month: no next month or days still to come; a past day opens the picked subject's paper of that day.
    expect(screen.getByText('Pick a day to open its English DPP')).toBeInTheDocument();
    expect(screen.getByText('December 2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Monday 21 December' })).toBeDisabled();
    await waitFor(() => expect(calendars).toEqual(['2026-12-01..2026-12-31']));
    await userEvent.click(screen.getByRole('button', { name: 'Friday 18 December' }));
    expect(await screen.findByText('Fri 18 Dec')).toBeInTheDocument();
    expect(await screen.findByText('Done · 8/8 right')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /GAT.*Missed · still open/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByText('November 2026')).toBeInTheDocument();
    await waitFor(() => expect(calendars).toContain('2026-11-01..2026-11-30'));
  });
});
