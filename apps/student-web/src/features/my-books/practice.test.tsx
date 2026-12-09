import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { examDesignFor, type ExamConfig } from '@/shared/config/exams';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { navigation } from '@/test/setup';
import { PracticeScreen } from './components/workbook/practice-screen';
import { toPracticeIntro, toPracticeSession } from './practice-api';

// Prepzy Advantage · Practice test (Figma 09.1–09.5).

const advantage: ExamConfig = {
  ...examDesignFor({ name: 'Prepzy Advantage', examSlice: 'prepzy-advantage', category: 'prepzy-advantage' })!,
  examId: 11,
};
const BASE = `${API}/api/v4/dashboard/prepzy-advantage/11/books/204/chapters/45/practice-test`;
const NOTES_URL = `${API}/api/v4/dashboard/prepzy-advantage/11/books/204/chapters/45/notes`;
const PLANS = http.get(`${API}/api/v4/student/plans/active`, () =>
  HttpResponse.json({
    success: true,
    data: {
      plans: [
        {
          plan_id: 24,
          class_id: 2,
          class_name: 'CLASS 10',
          duration_months: 12,
          expiry_date: '2099-01-01',
          status: 'active',
        },
      ],
    },
  }),
);

const chapter = { module_id: 45, number: 5, title: "Newton's Laws of Motion" };
const intro = (extra: Record<string, unknown> = {}) => ({
  subject_name: 'PHYSICS',
  book_title: 'Concepts of Physics, Vol. 1',
  chapter,
  assessment_id: 901,
  question_count: 10,
  mcq_only: true,
  time_limit_seconds: 600,
  in_progress: false,
  remaining_seconds: null,
  last_attempt: null,
  ...extra,
});
const notesPage = {
  book: { course_id: 204, title: 'Concepts of Physics, Vol. 1', subject_id: 5, subject_name: 'PHYSICS' },
  chapter: {
    ...chapter,
    topic_count: 2,
    status: 'in_progress',
    steps: { notes: 'completed', workbook: 'completed', practice_test: 'not_started' },
  },
  chapters: [{ ...chapter }],
  topics: [],
  notes_html: null,
};
const mcq = (id: number) => ({
  question_id: id,
  number: id,
  kind: 'mcq',
  html: `<p>Question text ${id}</p>`,
  image: null,
  multiple: false,
  options: [
    { option_id: id * 10 + 1, html: `Option ${id}A`, image: null },
    { option_id: id * 10 + 2, html: `Option ${id}B`, image: null },
  ],
  mode: null,
  selected_option_ids: [],
  marked: false,
  visited: false,
  solution: null,
});
const session = (remaining: number, count = 3) => ({
  subject_name: 'PHYSICS',
  book_title: 'Concepts of Physics, Vol. 1',
  chapter,
  time_limit_seconds: 600,
  remaining_seconds: remaining,
  questions: Array.from({ length: count }, (_, i) => mcq(i + 1)),
});

beforeEach(() => {
  navigation.searchParams = new URLSearchParams();
  server.use(
    PLANS,
    http.get(NOTES_URL, () => HttpResponse.json({ success: true, data: notesPage })),
  );
});

describe('practice API mapping', () => {
  it('maps the intro and a session (questions like the workbook, plus the clock)', () => {
    expect(toPracticeIntro(intro({ in_progress: true, remaining_seconds: '125' }))).toMatchObject({
      questionCount: 10,
      mcqOnly: true,
      timeLimitSeconds: 600,
      inProgress: true,
      remainingSeconds: 125,
    });
    const mapped = toPracticeSession(session(90, 2));
    expect(mapped).toMatchObject({ remainingSeconds: 90, timeLimitSeconds: 600 });
    expect(mapped.questions.map((q) => q.id)).toEqual([1, 2]);
  });
});

describe('PracticeScreen', () => {
  it('09.1 start: Step 3 of 3, 10 MCQs, 10 min, the learning journey; Cancel goes to the workbook', async () => {
    server.use(http.get(BASE, () => HttpResponse.json({ success: true, data: intro() })));
    renderWithProviders(<PracticeScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect(await screen.findByRole('heading', { name: 'Ready to Start Your Test?' })).toBeInTheDocument();
    expect(screen.getByText('Step 3 of 3 · Practice test')).toBeInTheDocument();
    expect(screen.getByText('10 MCQs')).toBeInTheDocument();
    expect(screen.getByText('10 min')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/workbook',
    );
    expect(await screen.findByRole('region', { name: 'Your learning journey' })).toBeInTheDocument();
  });

  it('09.1 with written questions in the bank and nothing to start without one', async () => {
    server.use(http.get(BASE, () => HttpResponse.json({ success: true, data: intro({ mcq_only: false }) })));
    const { unmount } = renderWithProviders(<PracticeScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect((await screen.findByText('Questions')).parentElement).toHaveTextContent(/^Questions10$/);
    // The "A new set of questions every time" note is switched off in practice-screen.tsx.
    expect(screen.queryByText(/A new set of questions every time/)).not.toBeInTheDocument();
    unmount();

    server.use(
      http.get(BASE, () =>
        HttpResponse.json({ success: true, data: intro({ assessment_id: null, question_count: 0 }) }),
      ),
    );
    renderWithProviders(<PracticeScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect(
      await screen.findByText("This chapter's practice test isn't ready yet. Check back soon."),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start Test/ })).toBeDisabled();
  });

  it('09.1 after a test: Try Again draws a new one, View Attempts lists them', async () => {
    let started = false;
    server.use(
      http.get(BASE, () =>
        HttpResponse.json({
          success: true,
          data: intro({ last_attempt: { attempt_id: 31, obtained: 24, total: 40 } }),
        }),
      ),
      http.post(`${BASE}/start`, () => {
        started = true;
        return HttpResponse.json({ success: true, data: session(600) });
      }),
    );
    renderWithProviders(<PracticeScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect(await screen.findByRole('link', { name: 'View Attempts' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/practice?view=attempts',
    );
    expect(screen.queryByRole('link', { name: 'Cancel' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Try Again/ }));
    expect(await screen.findByRole('heading', { name: 'Question 1' })).toBeInTheDocument();
    expect(started).toBe(true);
  });

  it('09.1 with a test in progress: Continue Test and Cancel', async () => {
    server.use(
      http.get(BASE, () =>
        HttpResponse.json({
          success: true,
          data: intro({
            in_progress: true,
            remaining_seconds: 300,
            last_attempt: { attempt_id: 31, obtained: 24, total: 40 },
          }),
        }),
      ),
    );
    renderWithProviders(<PracticeScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect(await screen.findByRole('button', { name: /Continue Test/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('Your Practice test attempts (?view=attempts): picking one opens its solutions', async () => {
    server.use(
      http.get(`${BASE}/attempts`, () =>
        HttpResponse.json({
          success: true,
          data: {
            chapter,
            attempts: [
              { attempt_id: 33, attempt_number: 2, attempted_at: '2026-11-28T10:00:00.000Z', obtained: 24, total: 40 },
              { attempt_id: 31, attempt_number: 1, attempted_at: '2026-11-25T10:00:00.000Z', obtained: 12, total: 36 },
            ],
          },
        }),
      ),
    );
    navigation.searchParams = new URLSearchParams('view=attempts');
    renderWithProviders(<PracticeScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect(await screen.findByRole('heading', { name: 'Your Practice test attempts' })).toBeInTheDocument();
    const [latest, older] = within(screen.getByRole('list', { name: 'Attempts' })).getAllByRole('link');
    expect(latest).toHaveTextContent('Attempt 2LATEST');
    expect(latest).toHaveAttribute('href', '/prepzy-advantage/my-books/204/45/practice?attempt=33&review=1');
    expect(older).toHaveAttribute('href', '/prepzy-advantage/my-books/204/45/practice?attempt=31&review=1');
    expect(screen.getByRole('link', { name: 'Close' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/practice',
    );
    expect(screen.getByRole('link', { name: 'Go Back' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/practice',
    );
    // The chapter column stays, with the practice test as the current step.
    const journey = await screen.findByRole('region', { name: 'Your learning journey' });
    expect(within(journey).getByRole('link', { name: /Practice test/ })).toHaveAttribute('aria-current', 'page');
    expect(within(journey).getByRole('link', { name: /Practice test/ })).toHaveTextContent('NOW');
  });

  it('09.2 solving: the clock and the status legend instead of the solving modes; submits', async () => {
    let submitted: unknown = null;
    server.use(
      http.get(BASE, () => HttpResponse.json({ success: true, data: intro() })),
      http.post(`${BASE}/start`, () => HttpResponse.json({ success: true, data: session(600) })),
      http.put(`${BASE}/session`, () => HttpResponse.json({ success: true, data: { saved: true } })),
      http.post(`${BASE}/submit`, async ({ request }) => {
        submitted = await request.json();
        return HttpResponse.json({ success: true, data: { attempt_id: 31 } });
      }),
    );
    renderWithProviders(<PracticeScreen courseId={204} moduleId={45} />, { exam: advantage });
    await userEvent.click(await screen.findByRole('button', { name: /Start Test/ }));

    expect(await screen.findByRole('heading', { name: 'Question 1' })).toBeInTheDocument();
    expect(screen.getByRole('timer', { name: 'Time left' })).toHaveTextContent('10:00');
    expect(screen.queryByRole('group', { name: 'Solving modes' })).toBeNull();
    const legend = screen.getByRole('region', { name: 'Question status' });
    expect(within(legend).getByText('Not visited').previousElementSibling).toHaveTextContent('03');

    await userEvent.click(screen.getByRole('radio', { name: /Option 1A/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save & Next' }));
    await userEvent.click(screen.getByRole('button', { name: 'Skip Question' }));
    // Q1 answered, Q2 seen but not answered (orange), Q3 current.
    expect(within(legend).getByText('Answered').previousElementSibling).toHaveTextContent('01');
    expect(within(legend).getByText('Not answered').previousElementSibling).toHaveTextContent('01');
    expect(screen.getByRole('button', { name: 'Question 2, not answered' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Submit Test/ }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Submit your test?');
    expect(dialog).not.toHaveTextContent('solved with AI');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit' }));
    await waitFor(
      () => expect(navigation.replace).toHaveBeenCalledWith('/prepzy-advantage/my-books/204/45/practice?attempt=31'),
      { timeout: 5000 },
    );
    expect((submitted as { answers: { question_id: number }[] }).answers.map((a) => a.question_id)).toEqual([1, 2, 3]);
  }, 20_000);

  it('submits on its own when the time is up', async () => {
    let submits = 0;
    server.use(
      http.get(BASE, () =>
        HttpResponse.json({ success: true, data: intro({ in_progress: true, remaining_seconds: 1 }) }),
      ),
      http.post(`${BASE}/start`, () => HttpResponse.json({ success: true, data: session(1) })),
      http.post(`${BASE}/submit`, () => {
        submits += 1;
        return HttpResponse.json({ success: true, data: { attempt_id: 32 } });
      }),
    );
    renderWithProviders(<PracticeScreen courseId={204} moduleId={45} />, { exam: advantage });
    await userEvent.click(await screen.findByRole('button', { name: /Continue Test/ }));
    expect(await screen.findByRole('heading', { name: 'Evaluating your test' }, { timeout: 4000 })).toBeInTheDocument();
    await waitFor(
      () => expect(navigation.replace).toHaveBeenCalledWith('/prepzy-advantage/my-books/204/45/practice?attempt=32'),
      { timeout: 6000 },
    );
    expect(submits).toBe(1);
  }, 20_000);

  it('a save after the time is up opens the attempt the server submitted', async () => {
    server.use(
      http.get(BASE, () => HttpResponse.json({ success: true, data: intro() })),
      http.post(`${BASE}/start`, () => HttpResponse.json({ success: true, data: session(600) })),
      http.put(`${BASE}/session`, () =>
        HttpResponse.json(
          { success: false, code: 'TIME_UP', message: 'Time is up.', details: { attempt_id: 33 } },
          { status: 409 },
        ),
      ),
    );
    renderWithProviders(<PracticeScreen courseId={204} moduleId={45} />, { exam: advantage });
    await userEvent.click(await screen.findByRole('button', { name: /Start Test/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Save & Next' }));
    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith('/prepzy-advantage/my-books/204/45/practice?attempt=33'),
    );
  });

  it('09.4 result: Review Solutions, and Cancel back to the start screen', async () => {
    const result = {
      attempt_id: 31,
      subject_name: 'PHYSICS',
      book_title: 'Concepts of Physics, Vol. 1',
      chapter,
      obtained: 0,
      total: 12,
      correct: 0,
      incorrect: 0,
      not_attempted: 10,
      solved_with_ai: 0,
      questions: [],
    };
    server.use(http.get(`${BASE}/attempts/31`, () => HttpResponse.json({ success: true, data: result })));
    navigation.searchParams = new URLSearchParams('attempt=31');
    renderWithProviders(<PracticeScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect(await screen.findByRole('heading', { name: 'Test Completed!' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Review Solutions/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/practice?attempt=31&review=1',
    );
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/practice',
    );
    expect(screen.queryByRole('link', { name: 'Continue Learning' })).toBeNull();
  });

  it('09.5 solutions: no solving-mode notes', async () => {
    const result = {
      attempt_id: 31,
      subject_name: 'PHYSICS',
      book_title: 'Concepts of Physics, Vol. 1',
      chapter,
      obtained: 4,
      total: 4,
      correct: 1,
      incorrect: 0,
      not_attempted: 0,
      solved_with_ai: 0,
      questions: [
        {
          number: 1,
          kind: 'mcq',
          html: '<p>Question text 1</p>',
          options: [{ option_id: 11, html: '4N', is_correct: true }],
          selected_option_ids: [11],
          mode: 'self',
          verdict: 'correct',
          explanation_html: '<p>Because</p>',
        },
      ],
    };
    server.use(http.get(`${BASE}/attempts/31`, () => HttpResponse.json({ success: true, data: result })));
    navigation.searchParams = new URLSearchParams('attempt=31&review=1');
    renderWithProviders(<PracticeScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect(await screen.findByRole('heading', { name: 'Question 1' })).toBeInTheDocument();
    expect(screen.getByText('Correct')).toBeInTheDocument();
    expect(screen.queryByText(/Solved in/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to result' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/practice?attempt=31',
    );
  });
});

describe('PracticeScreen on phones (Figma Web + Responsive M · 09–10)', () => {
  const realMatchMedia = window.matchMedia;
  const realScrollTo = window.scrollTo;
  beforeEach(() => {
    // A phone-width screen.
    window.matchMedia = ((query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    window.scrollTo = (() => undefined) as typeof window.scrollTo;
  });
  afterEach(() => {
    window.matchMedia = realMatchMedia;
    window.scrollTo = realScrollTo;
  });

  it('09.1 → 09.2: the start page; the test with its clock, no solving modes, and "Leave the test?"', async () => {
    let started = false;
    server.use(
      http.get(BASE, () => HttpResponse.json({ success: true, data: intro({ in_progress: started }) })),
      http.post(`${BASE}/start`, () => {
        started = true;
        return HttpResponse.json({ success: true, data: session(862) });
      }),
      http.put(`${BASE}/session`, () => HttpResponse.json({ success: true, data: { saved: true } })),
    );
    renderWithProviders(<PracticeScreen courseId={204} moduleId={45} />, { exam: advantage });

    expect(await screen.findByRole('heading', { name: 'Ready to Start Your Test?' })).toBeInTheDocument();
    expect(screen.getByText('10 min')).toBeInTheDocument();
    // A page, not a sheet over the chapter card; back goes to the workbook, like Cancel.
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(navigation.push).toHaveBeenCalledWith('/prepzy-advantage/my-books/204/45/workbook');
    await userEvent.click(screen.getByRole('button', { name: /Start Test/ }));

    expect(await screen.findByText('0 of 3 answered')).toBeInTheDocument();
    expect(screen.getByText('Practice test')).toBeInTheDocument();
    expect(screen.getByRole('timer', { name: 'Time left' })).toHaveTextContent('14:22');
    expect(screen.queryByRole('group', { name: 'Solving modes' })).toBeNull();
    for (const name of ['Skip', 'Review', 'Save & Next']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    await userEvent.click(screen.getByRole('radio', { name: /Option 1A/ }));
    // No solving modes: no mode tag on the question.
    expect(screen.queryByText('Self solve')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Question 1 of 3. All questions' }));
    const all = within(await screen.findByRole('dialog', { name: 'All questions' }));
    expect(all.getByText('Not answered')).toBeInTheDocument();
    await userEvent.click(all.getByRole('button', { name: 'Close' }));

    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    const leave = within(await screen.findByRole('dialog', { name: 'Leave the test?' }));
    await userEvent.click(leave.getByRole('button', { name: 'Yes, leave' }));
    // Back to the start page, now offering to continue.
    expect(await screen.findByRole('heading', { name: 'Continue Your Test?' })).toBeInTheDocument();
  });

  it('10.1 already attempted: Retake Test or Review Attempts', async () => {
    server.use(
      http.get(BASE, () =>
        HttpResponse.json({ success: true, data: intro({ last_attempt: { attempt_id: 31, obtained: 8, total: 12 } }) }),
      ),
    );
    renderWithProviders(<PracticeScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect(await screen.findByRole('heading', { name: 'How would you like to proceed?' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    const sheet = screen;
    expect(sheet.getByRole('button', { name: /Retake Test/ })).toBeEnabled();
    expect(sheet.getByRole('link', { name: 'Review Attempts' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/practice?view=attempts',
    );
  });

  it('09.4 the result opens "Test Completed!" over the solutions; Continue Learning goes to the chapters', async () => {
    server.use(
      http.get(`${BASE}/attempts/31`, () =>
        HttpResponse.json({
          success: true,
          data: {
            attempt_id: 31,
            subject_name: 'PHYSICS',
            book_title: 'Concepts of Physics, Vol. 1',
            chapter,
            obtained: 26,
            total: 40,
            correct: 6,
            incorrect: 2,
            not_attempted: 2,
            solved_with_ai: 0,
            questions: [
              {
                number: 1,
                html: '<p>Question text 1</p>',
                multiple: false,
                options: [{ option_id: 11, html: '4N', is_correct: true }],
                selected_option_ids: [11],
                mode: null,
                verdict: 'correct',
                explanation_html: null,
              },
            ],
          },
        }),
      ),
    );
    navigation.searchParams = new URLSearchParams('attempt=31');
    renderWithProviders(<PracticeScreen courseId={204} moduleId={45} />, { exam: advantage });

    const sheet = within(await screen.findByRole('dialog', { name: 'Test completed' }));
    expect(sheet.getByRole('img', { name: '26 out of 40 marks' })).toBeInTheDocument();
    expect(sheet.getByRole('link', { name: /Review Solutions/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/practice?attempt=31&review=1',
    );
    expect(sheet.getByRole('link', { name: 'Continue Learning' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204?chapter=45',
    );
  });
});
