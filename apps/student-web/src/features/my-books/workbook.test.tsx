import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { examDesignFor, type ExamConfig } from '@/shared/config/exams';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { navigation } from '@/test/setup';
import { isEquationLine, solutionHtml, solutionLayout } from './components/workbook/parts';
import { WorkbookScreen } from './components/workbook/workbook-screen';
import { toWorkbookResult, toWorkbookSession } from './workbook-api';

const advantage: ExamConfig = {
  ...examDesignFor({ name: 'Prepzy Advantage', examSlice: 'prepzy-advantage', category: 'prepzy-advantage' })!,
  examId: 11,
};
const BASE = `${API}/api/v4/dashboard/prepzy-advantage/11/books/204/chapters/45/workbook`;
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
  assessment_id: 900,
  question_count: 3,
  multiple_correct_count: 1,
  marks_per_question: 4,
  has_timer: false,
  in_progress: false,
  last_attempt: null,
  ...extra,
});
const notesPage = {
  book: { course_id: 204, title: 'Concepts of Physics, Vol. 1', subject_id: 5, subject_name: 'PHYSICS' },
  chapter: {
    ...chapter,
    topic_count: 2,
    status: 'in_progress',
    steps: { notes: 'completed', workbook: 'not_started', practice_test: 'not_started' },
  },
  chapters: [{ ...chapter }],
  topics: [],
  notes_html: null,
};
const question = (id: number, multiple: boolean, extra: Record<string, unknown> = {}) => ({
  question_id: id,
  number: id,
  html: `<p>Question text ${id}</p>`,
  image: null,
  multiple,
  options: [
    { option_id: id * 10 + 1, html: `Option ${id}A`, image: null },
    { option_id: id * 10 + 2, html: `Option ${id}B`, image: null },
    { option_id: id * 10 + 3, html: `Option ${id}C`, image: null },
  ],
  mode: null,
  selected_option_ids: [],
  marked: false,
  visited: false,
  solution: null,
  ...extra,
});
const session = {
  subject_name: 'PHYSICS',
  book_title: 'Concepts of Physics, Vol. 1',
  chapter,
  questions: [question(1, false), question(2, true), question(3, false)],
};

beforeEach(() => {
  navigation.searchParams = new URLSearchParams();
  server.use(
    PLANS,
    http.get(NOTES_URL, () => HttpResponse.json({ success: true, data: notesPage })),
  );
});

describe('workbook API mapping', () => {
  it('keeps questions with options, their modes and an AI solution', () => {
    const mapped = toWorkbookSession({
      questions: [
        question(1, false, {
          mode: 'ai',
          solution: { correct_option_ids: [11], explanation_html: '<p>Why</p>', explanation_image: null },
        }),
        { question_id: 2, options: [] },
        // Mix was removed: a session saved in Mix reads as no mode.
        question(3, true, { mode: 'mix', selected_option_ids: ['31', 0] }),
      ],
    });
    expect(mapped.questions.map((q) => q.id)).toEqual([1, 3]);
    expect(mapped.questions[0]!.solution).toEqual({ correctOptionIds: [11], html: '<p>Why</p>', image: null });
    expect(mapped.questions[1]).toMatchObject({ mode: null, selected: [31], multiple: true });
  });

  it('keeps written questions without options, with their answer text', () => {
    const mapped = toWorkbookSession({
      questions: [
        {
          question_id: 4,
          kind: 'written',
          html: '<p>Explain inertia.</p>',
          options: [{ option_id: 1, html: 'stray' }],
          answer_text: '  my answer ',
          selected_option_ids: [1],
        },
      ],
    });
    expect(mapped.questions[0]).toMatchObject({
      id: 4,
      kind: 'written',
      options: [],
      selected: [],
      answerText: '  my answer ',
      multiple: false,
    });
  });

  it('maps a written result row (answered verdict, answer text)', () => {
    const result = toWorkbookResult({
      answered: 1,
      questions: [
        { verdict: 'answered', options: [], answer_text: 'Mine' },
        { verdict: 'correct', options: [{ option_id: 1, html: 'A', is_correct: true }] },
      ],
    });
    expect(result.answered).toBe(1);
    expect(result.questions[0]).toMatchObject({ kind: 'written', verdict: 'answered', answerText: 'Mine' });
    expect(result.questions[1]!.kind).toBe('mcq');
  });

  it('maps a result with unknown verdicts as not attempted', () => {
    const result = toWorkbookResult({
      obtained: '8',
      total: 12,
      questions: [{ verdict: 'odd', options: [{ option_id: 1, html: 'A', is_correct: true }] }],
    });
    expect(result).toMatchObject({ obtained: 8, total: 12 });
    expect(result.questions[0]).toMatchObject({ verdict: 'not_attempted', options: [{ id: 1, correct: true }] });
  });
});

describe('WorkbookScreen', () => {
  it('06.1 start: size, no timer, the chapter column; Cancel goes back to the notes; the class is sent', async () => {
    let classId: string | null = null;
    server.use(
      http.get(BASE, ({ request }) => {
        classId = new URL(request.url).searchParams.get('class_id');
        return HttpResponse.json({ success: true, data: intro() });
      }),
    );
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });

    expect(await screen.findByRole('heading', { name: 'Ready to Start Your Workbook?' })).toBeInTheDocument();
    expect(screen.getByText('3 MCQs')).toBeInTheDocument();
    expect(screen.getByText('No timer')).toBeInTheDocument();
    // No question-mix notes on the start card (user decision 2026-12-02).
    expect(screen.queryByText(/more than one correct option/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/notes',
    );
    expect(await screen.findByRole('region', { name: 'Your learning journey' })).toBeInTheDocument();
    expect(classId).toBe('2');
  });

  it('Your Workbook attempts (?view=attempts): newest first with LATEST; picking one opens its solutions', async () => {
    server.use(
      http.get(`${BASE}/attempts`, () =>
        HttpResponse.json({
          success: true,
          data: {
            chapter,
            attempts: [
              { attempt_id: 6, attempt_number: 3, attempted_at: '2026-11-24T10:00:00.000Z', obtained: 31, total: 40 },
              { attempt_id: 4, attempt_number: 2, attempted_at: '2026-11-20T10:00:00.000Z', obtained: 22, total: 40 },
            ],
          },
        }),
      ),
    );
    navigation.searchParams = new URLSearchParams('view=attempts');
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });

    expect(await screen.findByRole('heading', { name: 'Your Workbook attempts' })).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Attempts' });
    const [latest, older] = within(list).getAllByRole('link');
    expect(latest).toHaveTextContent('#3Attempt 3LATEST24 Nov 202631/40');
    expect(latest).toHaveAttribute('aria-current', 'true');
    expect(latest).toHaveAttribute('href', '/prepzy-advantage/my-books/204/45/workbook?attempt=6&review=1');
    expect(older).toHaveAttribute('href', '/prepzy-advantage/my-books/204/45/workbook?attempt=4&review=1');
    expect(older).not.toHaveTextContent('LATEST');
    expect(screen.getByRole('link', { name: /View Solutions/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/workbook?attempt=6&review=1',
    );
    // Pointing at an attempt selects it for View Solutions.
    await userEvent.hover(older!);
    expect(screen.getByRole('link', { name: /View Solutions/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/workbook?attempt=4&review=1',
    );
    expect(screen.getByRole('link', { name: 'Close' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/workbook',
    );
    expect(screen.getByRole('link', { name: 'Go Back' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/workbook',
    );
    expect(screen.queryByRole('link', { name: 'Continue Learning' })).toBeNull();
    // The chapter column stays, with the workbook as the current step.
    const journey = await screen.findByRole('region', { name: 'Your learning journey' });
    expect(within(journey).getByRole('link', { name: /Workbook/ })).toHaveAttribute('aria-current', 'page');
  });

  it('06.1 after an attempt: Try Again starts a new one, View Attempts lists them', async () => {
    let started = false;
    server.use(
      http.get(BASE, () =>
        HttpResponse.json({ success: true, data: intro({ last_attempt: { attempt_id: 77, obtained: 8, total: 12 } }) }),
      ),
      http.post(`${BASE}/start`, () => {
        started = true;
        return HttpResponse.json({ success: true, data: session });
      }),
    );
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect(await screen.findByRole('link', { name: 'View Attempts' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/workbook?view=attempts',
    );
    expect(screen.queryByRole('link', { name: 'Cancel' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Try Again/ }));
    expect(await screen.findByRole('heading', { name: 'Question 1' })).toBeInTheDocument();
    expect(started).toBe(true);
  });

  it('06.1 with a workbook in progress: Continue and Cancel even after an earlier attempt', async () => {
    server.use(
      http.get(BASE, () =>
        HttpResponse.json({
          success: true,
          data: intro({ in_progress: true, last_attempt: { attempt_id: 77, obtained: 8, total: 12 } }),
        }),
      ),
    );
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect(await screen.findByRole('button', { name: /Continue Workbook/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cancel' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'View Attempts' })).toBeNull();
  });

  it('06.1 failing to load: the reason and Try again, which loads the start screen', async () => {
    let calls = 0;
    server.use(
      http.get(BASE, () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ success: false, code: 'INTERNAL', message: 'Something broke' }, { status: 500 })
          : HttpResponse.json({ success: true, data: intro() });
      }),
    );
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect(await screen.findByText('Something went wrong', {}, { timeout: 5000 })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Ready to Start Your Workbook?' })).toBeInTheDocument();
  });

  it('06.1 without a workbook: nothing to start', async () => {
    server.use(
      http.get(BASE, () =>
        HttpResponse.json({ success: true, data: intro({ assessment_id: null, question_count: 0 }) }),
      ),
    );
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect(await screen.findByText("This chapter's workbook isn't ready yet. Check back soon.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start Workbook/ })).toBeDisabled();
  });

  it('06.1 start with written questions: the count and the mix', async () => {
    server.use(
      http.get(BASE, () =>
        HttpResponse.json({
          success: true,
          data: intro({ question_count: 5, mcq_count: 2, written_count: 3, multiple_correct_count: 0 }),
        }),
      ),
    );
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect((await screen.findByText('Questions')).parentElement).toHaveTextContent(/^Questions5$/);
    expect(screen.queryByText(/written questions/)).toBeNull();
  });

  it('written questions: typing is Self solve and is saved; Solve with AI shows the sample answer and the box stays open', async () => {
    const saves: unknown[] = [];
    let submitted: unknown = null;
    const writtenQ = (id: number) => ({
      ...question(id, false),
      kind: 'written',
      question_type: 'long_answer',
      marks: 5,
      word_limit: 300,
      options: [],
      answer_text: '',
    });
    server.use(
      http.get(BASE, () =>
        HttpResponse.json({ success: true, data: intro({ question_count: 2, mcq_count: 0, written_count: 2 }) }),
      ),
      http.post(`${BASE}/start`, () =>
        HttpResponse.json({ success: true, data: { ...session, questions: [writtenQ(1), writtenQ(2)] } }),
      ),
      http.put(`${BASE}/session`, async ({ request }) => {
        saves.push(await request.json());
        return HttpResponse.json({ success: true, data: { saved: true } });
      }),
      http.post(`${BASE}/questions/2/solve-with-ai`, () =>
        HttpResponse.json({
          success: true,
          data: { correct_option_ids: [], explanation_html: '<p>Model answer for two.</p>', explanation_image: null },
        }),
      ),
      http.post(`${BASE}/submit`, async ({ request }) => {
        submitted = await request.json();
        return HttpResponse.json({ success: true, data: { attempt_id: 78 } });
      }),
    );
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });
    await userEvent.click(await screen.findByRole('button', { name: /Start Workbook/ }));

    expect(await screen.findByRole('heading', { name: 'Question 1' })).toBeInTheDocument();
    // Figma 16.1: the marks chip, the rich answer box with its word count and the photo upload.
    expect(screen.getByText('5 Marks')).toBeInTheDocument();
    expect(screen.queryByRole('radio')).toBeNull();
    // Self solve is selected by default (Figma 06.2).
    expect(screen.getByRole('button', { name: 'Self solve' })).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByText('Self solve is selected by default. Choose Solve with AI to switch mode.'),
    ).toBeInTheDocument();
    // The editor is loaded lazily; a cold start can take a while.
    await screen.findByRole('textbox', { name: 'Your answer' }, { timeout: 5000 });
    expect(screen.getByText('0 / 300 words')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Or upload a photo of your handwritten answer' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Square root' }));
    // Writing doesn't lock anything: Self solve stays on and Solve with AI can still be chosen.
    expect(
      await screen.findByText('Self solve is selected by default. Choose Solve with AI to switch mode.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Solve with AI' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Save & Next' }));
    await waitFor(() =>
      expect(saves).toContainEqual({
        answers: [{ question_id: 1, mode: 'self', answer_text: '<p>√()</p>', marked: false, visited: true }],
      }),
    );

    expect(await screen.findByRole('heading', { name: 'Question 2' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Solve with AI' }));
    expect(await screen.findByText('Model answer for two.')).toBeInTheDocument();
    // The student still writes their own answer with Socrates' help.
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Your answer' })).toHaveAttribute('contenteditable', 'true'),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Save & Submit' }));
    const dialog = await screen.findByRole('dialog');
    // Solve with AI answers are scored too: Q2, solved with AI but left blank, isn't answered.
    expect(dialog).toHaveTextContent("You've answered 1 of 2 questions. Unanswered questions get no marks.");
    expect(dialog).not.toHaveTextContent("aren't scored");
    expect(dialog).toHaveTextContent('Written answers are marked by AI when you submit.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(submitted).not.toBeNull());
    expect(submitted).toEqual({
      answers: [
        { question_id: 1, mode: 'self', answer_text: '<p>√()</p>', marked: false, visited: true },
        { question_id: 2, answer_text: '', marked: false, visited: true },
      ],
    });
  }, 20_000);

  it('solves: self solve locks the mode, multi-select, Solve with AI shows the answer; then submits and shows the result', async () => {
    const saves: unknown[] = [];
    let submitted: unknown = null;
    server.use(
      http.get(BASE, () => HttpResponse.json({ success: true, data: intro({ in_progress: true }) })),
      http.post(`${BASE}/start`, () => HttpResponse.json({ success: true, data: session })),
      http.put(`${BASE}/session`, async ({ request }) => {
        saves.push(await request.json());
        return HttpResponse.json({ success: true, data: { saved: true } });
      }),
      http.post(`${BASE}/questions/2/solve-with-ai`, () =>
        HttpResponse.json({
          success: true,
          data: {
            correct_option_ids: [21, 23],
            explanation_html: '<p>Force and velocity are vectors.</p>',
            explanation_image: null,
          },
        }),
      ),
      http.post(`${BASE}/submit`, async ({ request }) => {
        submitted = await request.json();
        return HttpResponse.json({ success: true, data: { attempt_id: 77 } });
      }),
    );
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });

    await userEvent.click(await screen.findByRole('button', { name: /Continue Workbook/ }));

    // Q1 (single answer): Self solve is on by default; picking an option keeps it, and Solve with AI stays open.
    expect(await screen.findByRole('heading', { name: 'Question 1' })).toBeInTheDocument();
    const modes = screen.getByRole('group', { name: 'Solving modes' });
    // Two modes: Mix is not offered.
    expect(
      within(modes)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Self solve', 'Solve with AI']);
    await userEvent.click(screen.getByRole('radio', { name: /Option 1B/ }));
    expect(screen.getByRole('radio', { name: /Option 1B/ })).toHaveAttribute('aria-checked', 'true');
    expect(within(modes).getByRole('button', { name: 'Self solve' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(modes).getByRole('button', { name: 'Solve with AI' })).toBeEnabled();
    expect(
      screen.getByText('Self solve is selected by default. Choose Solve with AI to switch mode.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save & Next' }));
    await waitFor(() =>
      expect(saves).toContainEqual({
        answers: [{ question_id: 1, mode: 'self', selected_option_ids: [12], marked: false, visited: true }],
      }),
    );

    // Q2 (several correct): checkboxes; then Solve with AI shows the solution, not the right options.
    expect(await screen.findByRole('heading', { name: 'Question 2' })).toBeInTheDocument();
    expect(screen.getByText(/More than one option can be correct/)).toBeInTheDocument();
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    await userEvent.click(screen.getByRole('button', { name: 'Solve with AI' }));
    expect(await screen.findByRole('heading', { name: 'Detailed Solution & Explanation' })).toBeInTheDocument();
    expect(screen.getByText('Force and velocity are vectors.')).toBeInTheDocument();
    // "View detailed solution" takes the student to it.
    await userEvent.click(screen.getByRole('button', { name: 'View detailed solution' }));
    expect(screen.getByRole('heading', { name: 'Detailed Solution & Explanation' })).toHaveFocus();
    // No option is picked or shown as right for the student: they choose their own answer (scored at submit).
    for (const option of screen.getAllByRole('checkbox')) {
      expect(option).toHaveAttribute('aria-checked', 'false');
      expect(option).not.toHaveAttribute('aria-disabled');
      expect(option.className).not.toMatch(/border-success-400|border-spotlight-wrong/);
    }
    await userEvent.click(screen.getByRole('checkbox', { name: /Option 2A/ }));
    expect(screen.getByRole('checkbox', { name: /Option 2A/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('checkbox', { name: /Option 2A/ }).className).toMatch(/border-brand-700/);
    expect(screen.getByRole('checkbox', { name: /Option 2B/ })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('You can no longer change your selected solving mode.')).toBeInTheDocument();
    // The palette marks the question solved with AI.
    expect(screen.getByRole('button', { name: 'Question 1, answered' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save & Next' }));

    // Q3: Self solve is already on; clicking it keeps it, then answer.
    expect(await screen.findByRole('heading', { name: 'Question 3' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Self solve' }));
    expect(screen.getByRole('button', { name: 'Self solve' })).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByText('Self solve is selected by default. Choose Solve with AI to switch mode.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: /Option 3C/ }));

    // Submit from the last question.
    await userEvent.click(screen.getByRole('button', { name: 'Save & Submit' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent("You've answered 3 of 3 questions.");
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit' }));

    expect(await screen.findByRole('heading', { name: 'Evaluating your test' })).toBeInTheDocument();
    expect(screen.getByText("CH 5 · Newton's Laws of Motion")).toBeInTheDocument();
    await waitFor(
      () => expect(navigation.replace).toHaveBeenCalledWith('/prepzy-advantage/my-books/204/45/workbook?attempt=77'),
      { timeout: 5000 },
    );
    expect(submitted).toEqual({
      answers: [
        { question_id: 1, mode: 'self', selected_option_ids: [12], marked: false, visited: true },
        { question_id: 2, selected_option_ids: [21], marked: false, visited: true },
        { question_id: 3, mode: 'self', selected_option_ids: [33], marked: false, visited: true },
      ],
    });
  }, 20_000);

  it('07.2 Solve with AI: ask Socrates for a hint; the conversation stays with the question', async () => {
    let asked: unknown = null;
    server.use(
      http.get(BASE, () => HttpResponse.json({ success: true, data: intro({ in_progress: true }) })),
      http.post(`${BASE}/start`, () =>
        HttpResponse.json({
          success: true,
          data: {
            ...session,
            questions: [
              question(1, false, {
                mode: 'ai',
                solution: { correct_option_ids: [11], explanation_html: '<p>Why</p>', explanation_image: null },
                ai_chat: [
                  { from: 'student', text: 'Earlier question' },
                  { from: 'socrates', text: 'Earlier answer' },
                ],
              }),
              question(2, false),
            ],
          },
        }),
      ),
      http.put(`${BASE}/session`, () => HttpResponse.json({ success: true, data: { saved: true } })),
      http.post(`${BASE}/questions/1/ask`, async ({ request }) => {
        asked = await request.json();
        return HttpResponse.json({
          success: true,
          data: {
            reply: '<p>Both blocks move together.</p>',
            ai_chat: [
              { from: 'student', text: 'Earlier question' },
              { from: 'socrates', text: 'Earlier answer' },
              { from: 'student', text: 'Why 4N?' },
              { from: 'socrates', text: '<p>Both blocks move together.</p>' },
            ],
          },
        });
      }),
    );
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });
    await userEvent.click(await screen.findByRole('button', { name: /Continue Workbook/ }));

    const thread = await screen.findByRole('list', { name: 'Your chat with Socrates about question 1' });
    expect(within(thread).getByText('Earlier answer')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: 'Ask Socrates for a hint or a concept' }), 'Why 4N?');
    await userEvent.click(screen.getByRole('button', { name: 'Send to Socrates' }));
    expect(await within(thread).findByText('Both blocks move together.')).toBeInTheDocument();
    expect(asked).toEqual({ message: 'Why 4N?', attachments: [] });
    expect(screen.getByRole('textbox', { name: 'Ask Socrates for a hint or a concept' })).toHaveValue('');

    // Not offered before Solve with AI is chosen.
    await userEvent.click(screen.getByRole('button', { name: 'Save & Next' }));
    expect(await screen.findByRole('heading', { name: 'Question 2' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Ask Socrates for a hint or a concept' })).toBeNull();
  }, 20_000);

  it("07.2 the day's Socrates limit used up: the message stays with the reason and no Try again", async () => {
    server.use(
      http.get(BASE, () => HttpResponse.json({ success: true, data: intro({ in_progress: true }) })),
      http.post(`${BASE}/start`, () =>
        HttpResponse.json({
          success: true,
          data: {
            ...session,
            questions: [
              question(1, false, {
                mode: 'ai',
                solution: { correct_option_ids: [11], explanation_html: '<p>Why</p>', explanation_image: null },
              }),
            ],
          },
        }),
      ),
      http.put(`${BASE}/session`, () => HttpResponse.json({ success: true, data: { saved: true } })),
      http.post(`${BASE}/questions/1/ask`, () =>
        HttpResponse.json(
          { success: false, code: 'FEATURE_LIMIT_REACHED', message: "You've used all 25 step by step doubt solver" },
          { status: 429 },
        ),
      ),
    );
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });
    await userEvent.click(await screen.findByRole('button', { name: /Continue Workbook/ }));
    await userEvent.type(await screen.findByRole('textbox', { name: 'Ask Socrates for a hint or a concept' }), 'Why?');
    await userEvent.click(screen.getByRole('button', { name: 'Send to Socrates' }));

    expect(
      await screen.findByText(/You've used today's Socrates help on your plan\. It resets at 5 AM/),
    ).toBeInTheDocument();
    expect(screen.getByText('Why?')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('07.2 the ask box: fx adds symbols, attach offers photo / camera / PDF; a photo goes with the question; a failed reply has Try again', async () => {
    const user = userEvent.setup();
    const UPLOADS = `${API}/api/v4/dashboard/prepzy-advantage/11/socrates/uploads`;
    const PICTURE = 'https://res.cloudinary.com/demo/image/upload/working.jpg';
    const cors = (request: Request) => ({
      'Access-Control-Allow-Origin': request.headers.get('origin') ?? '*',
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': '*',
    });
    URL.createObjectURL ??= () => 'blob:preview';
    const asked: unknown[] = [];
    let failNext = true;
    server.use(
      http.get(BASE, () => HttpResponse.json({ success: true, data: intro({ in_progress: true }) })),
      http.post(`${BASE}/start`, () =>
        HttpResponse.json({
          success: true,
          data: {
            ...session,
            questions: [
              question(1, false, {
                mode: 'ai',
                solution: { correct_option_ids: [11], explanation_html: '<p>Why</p>', explanation_image: null },
              }),
            ],
          },
        }),
      ),
      http.put(`${BASE}/session`, () => HttpResponse.json({ success: true, data: { saved: true } })),
      http.options(UPLOADS, ({ request }) => new HttpResponse(null, { status: 204, headers: cors(request) })),
      http.post(UPLOADS, ({ request }) =>
        HttpResponse.json({ success: true, data: { url: PICTURE, text: 'a = 12/6' } }, { headers: cors(request) }),
      ),
      http.post(`${BASE}/questions/1/ask`, async ({ request }) => {
        asked.push(await request.json());
        if (failNext) {
          failNext = false;
          return HttpResponse.json({ success: false, code: 'TUTOR_UNAVAILABLE', message: 'Down' }, { status: 502 });
        }
        return HttpResponse.json({
          success: true,
          data: {
            reply: 'Right.',
            ai_chat: [
              { from: 'student', text: 'Is my working right? π', images: [PICTURE] },
              { from: 'socrates', text: 'Right.' },
            ],
          },
        });
      }),
    );
    const { container } = renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });
    await user.click(await screen.findByRole('button', { name: /Continue Workbook/ }));
    const box = await screen.findByRole('textbox', { name: 'Ask Socrates for a hint or a concept' });

    // fx: Maths / Physics / Chemistry symbols, added where the cursor is.
    await user.type(box, 'Is my working right? ');
    await user.click(screen.getByRole('button', { name: 'Symbols' }));
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Maths', 'Physics', 'Chemistry']);
    await user.click(screen.getByRole('button', { name: 'Add π' }));
    expect(box).toHaveValue('Is my working right? π');
    // Picking a symbol closes the panel.
    expect(screen.queryByRole('tab', { name: 'Maths' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Symbols' }));
    await user.click(screen.getByRole('tab', { name: 'Chemistry' }));
    expect(screen.getByRole('button', { name: 'Add ⇌' })).toBeInTheDocument();
    // Scrolling its symbols keeps the panel; scrolling the page closes it.
    fireEvent.scroll(screen.getByRole('tabpanel', { name: 'Chemistry symbols' }));
    expect(screen.getByRole('tab', { name: 'Chemistry' })).toBeInTheDocument();
    fireEvent.scroll(document);
    expect(screen.queryByRole('tab', { name: 'Chemistry' })).toBeNull();
    // A click outside closes it too; the fx button toggles it.
    await user.click(screen.getByRole('button', { name: 'Symbols' }));
    await user.click(screen.getByRole('tab', { name: 'Physics' }));
    expect(screen.getByRole('tab', { name: 'Physics' })).toHaveAttribute('aria-selected', 'true');
    await user.click(document.body);
    expect(screen.queryByRole('tab', { name: 'Physics' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Symbols' }));
    await user.click(screen.getByRole('button', { name: 'Symbols' }));
    expect(screen.queryByRole('tab', { name: 'Maths' })).toBeNull();

    // Attach: the three sources.
    await user.click(screen.getByRole('button', { name: 'Attach a photo or PDF' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Upload a PhotoFrom gallery · JPG, PNG',
      'Take a photoSnap your notebook page',
      'Upload a PDFUp to 10 MB',
    ]);
    expect(container.querySelector('input[type="file"][capture="environment"]')).not.toBeNull();
    expect(container.querySelector('input[type="file"][accept="application/pdf"]')).not.toBeNull();

    // Too big: the reason, nothing uploaded.
    const photoInput = container.querySelector<HTMLInputElement>(
      'input[type="file"]:not([capture]):not([accept="application/pdf"])',
    )!;
    await user.upload(photoInput, new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'big.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByText("It's over 10 MB. Try a smaller photo or crop it.")).toBeInTheDocument();

    await user.upload(photoInput, new File(['png'], 'my-working.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByText('Photo added · Socrates will read it', {}, { timeout: 5000 })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Send to Socrates' }));

    // The reply didn't come: the message stays in the chat with Try again.
    expect(await screen.findByText("Couldn't load a reply. Check your connection and try again.")).toBeInTheDocument();
    expect(box).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Right.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Your picture' })).toHaveAttribute('src', PICTURE);
    expect(asked).toEqual([
      { message: 'Is my working right? π', attachments: [{ url: PICTURE, text: 'a = 12/6' }] },
      { message: 'Is my working right? π', attachments: [{ url: PICTURE, text: 'a = 12/6' }] },
    ]);
  }, 30_000);

  it('06.9 result and 06.10 solutions from ?attempt=', async () => {
    const result = {
      attempt_id: 77,
      subject_name: 'PHYSICS',
      book_title: 'Concepts of Physics, Vol. 1',
      chapter,
      obtained: 4,
      total: 8,
      correct: 1,
      incorrect: 1,
      not_attempted: 0,
      solved_with_ai: 1,
      questions: [
        {
          number: 1,
          html: '<p>Question text 1</p>',
          multiple: false,
          options: [
            { option_id: 11, html: '4N', is_correct: true },
            { option_id: 12, html: '8N', is_correct: false },
          ],
          selected_option_ids: [12],
          mode: 'self',
          verdict: 'incorrect',
          explanation_html: '<p>a = 2 m/s²</p>',
        },
        {
          number: 2,
          html: '<p>Question text 2</p>',
          multiple: true,
          options: [{ option_id: 21, html: 'Force', is_correct: true }],
          selected_option_ids: [],
          mode: 'ai',
          verdict: 'solved_with_ai',
          explanation_html: null,
        },
      ],
    };
    server.use(http.get(`${BASE}/attempts/77`, () => HttpResponse.json({ success: true, data: result })));
    navigation.searchParams = new URLSearchParams('attempt=77');
    const { unmount } = renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });

    expect(await screen.findByRole('heading', { name: 'Test Completed!' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '4 out of 8 marks' })).toBeInTheDocument();
    // Solve with AI answers are scored now: no "not scored" note on the result.
    expect(screen.queryByText(/not scored/)).toBeNull();
    expect(screen.getByRole('link', { name: /Review Solutions/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/workbook?attempt=77&review=1',
    );
    // Cancel goes back to the start screen (Try Again / View Attempts).
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/workbook',
    );
    expect(screen.queryByRole('link', { name: 'Continue Learning' })).toBeNull();
    unmount();

    navigation.searchParams = new URLSearchParams('attempt=77&review=1');
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect(await screen.findByRole('heading', { name: 'Question 1' })).toBeInTheDocument();
    expect(screen.getByText('Incorrect')).toBeInTheDocument();
    expect(screen.getByText('a = 2 m/s²')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Question 1, incorrect' })).toHaveAttribute('aria-current', 'step');
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('heading', { name: 'Question 2' })).toBeInTheDocument();
    expect(screen.getByText('Solved with AI')).toBeInTheDocument();
    expect(screen.getByText('No written solution for this question yet.')).toBeInTheDocument();
  });

  it('06.9 / 06.10 with a written answer: the note, the answer next to the model solution', async () => {
    const result = {
      attempt_id: 79,
      subject_name: 'PHYSICS',
      book_title: 'Concepts of Physics, Vol. 1',
      chapter,
      obtained: 0,
      total: 0,
      correct: 0,
      incorrect: 0,
      answered: 1,
      not_attempted: 0,
      solved_with_ai: 0,
      questions: [
        {
          number: 1,
          kind: 'written',
          html: '<p>Explain inertia.</p>',
          options: [],
          selected_option_ids: [],
          answer_text: '<p>Objects <strong>resist</strong> change.</p>',
          mode: 'self',
          verdict: 'answered',
          explanation_html: '<p>Model inertia answer.</p>',
        },
      ],
    };
    server.use(http.get(`${BASE}/attempts/79`, () => HttpResponse.json({ success: true, data: result })));
    navigation.searchParams = new URLSearchParams('attempt=79');
    const { unmount } = renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect(await screen.findByText(/1 written answer couldn’t be marked/)).toBeInTheDocument();
    unmount();

    navigation.searchParams = new URLSearchParams('attempt=79&review=1');
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect(await screen.findByRole('heading', { name: 'Question 1' })).toBeInTheDocument();
    expect(screen.getByText('Answered')).toBeInTheDocument();
    const answer = screen.getByRole('region', { name: 'Your written answer' });
    await waitFor(() => expect(answer).toHaveTextContent('Objects resist change.'));
    expect(answer.querySelector('strong')).toHaveTextContent('resist');
    expect(screen.getByText('Model inertia answer.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Question 1, answered' })).toBeInTheDocument();
  });
});

describe('solutionHtml', () => {
  it('turns a plain-text solution into paragraphs and line breaks', () => {
    expect(solutionHtml(' (i) commandingly \r\n\r\n(ii) a < b \r\n● next line ')).toBe(
      '<p>(i) commandingly</p><p>(ii) a &lt; b<br>● next line</p>',
    );
  });

  it('leaves an HTML solution as it is', () => {
    expect(solutionHtml('<p>v = u + at</p>\n<p>So a = 2</p>')).toBe('<p>v = u + at</p>\n<p>So a = 2</p>');
  });
});

describe('solution layout (Figma 06.10)', () => {
  it('tells a line of maths from a sentence', () => {
    expect(isEquationLine('a = F / (m₁ + m₂)')).toBe(true);
    expect(isEquationLine('or, ΔA = 2L(ΔL) + (ΔL)2')).toBe(true);
    expect(isEquationLine('Thus, dA/dL = lim ΔA/ΔL = 2L.')).toBe(true);
    expect(isEquationLine('a · b = axbx + ayby + azbz = 25.')).toBe(true);
    expect(isEquationLine('The blocks move as one body of mass 4 + 2 = 6 kg.')).toBe(false);
    expect(isEquationLine('Work is force times distance.')).toBe(false);
  });

  it('puts equation lines, one after another, in one formula box; sentences stay as they are', () => {
    expect(
      solutionLayout(
        '<p>Suppose the formula is this. Then,</p><p>a = 1</p><p>-a + b + c = 1</p><p>So a, b and c are 1.</p>',
      ),
    ).toBe(
      '<p>Suppose the formula is this. Then,</p><div class="wb-eq"><p>a = 1</p><p>-a + b + c = 1</p></div><p>So a, b and c are 1.</p>',
    );
  });
});

describe('WorkbookScreen · written answers marked by AI (LRN-07)', () => {
  it('the solutions show "Partly correct", the marks and the AI feedback under the answer', async () => {
    server.use(
      http.get(`${BASE}/attempts/80`, () =>
        HttpResponse.json({
          success: true,
          data: {
            attempt_id: 80,
            subject_name: 'PHYSICS',
            book_title: 'Concepts of Physics, Vol. 1',
            chapter,
            obtained: 2,
            total: 3,
            correct: 0,
            partly_correct: 1,
            incorrect: 0,
            answered: 0,
            not_attempted: 0,
            solved_with_ai: 0,
            questions: [
              {
                number: 1,
                kind: 'written',
                html: '<p>Explain inertia.</p>',
                options: [],
                selected_option_ids: [],
                answer_text: '<p>Objects resist change.</p>',
                mode: 'self',
                verdict: 'partly_correct',
                marks: 3,
                marks_obtained: 2,
                answer_feedback_html: '<p>Good. Also name the first law.</p>',
                explanation_html: '<p>Model inertia answer.</p>',
              },
            ],
          },
        }),
      ),
    );
    navigation.searchParams = new URLSearchParams('attempt=80&review=1');
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });

    expect(await screen.findByRole('heading', { name: 'Question 1' })).toBeInTheDocument();
    expect(screen.getByText('Partly correct')).toBeInTheDocument();
    const marking = screen.getByRole('region', { name: 'AI marking' });
    expect(marking).toHaveTextContent('Marked by AI · 2 / 3 marks');
    expect(within(marking).getByText('Good. Also name the first law.')).toBeInTheDocument();
    expect(screen.getByText(/Your answer was marked by AI against the model answer/)).toBeInTheDocument();
  });
});

describe('WorkbookScreen · Back while solving', () => {
  it('asks "Leave the Workbook?"; Keep solving stays, Yes, leave goes back to "Continue Your Workbook?"', async () => {
    server.use(
      http.get(BASE, () => HttpResponse.json({ success: true, data: intro({ in_progress: true }) })),
      http.post(`${BASE}/start`, () => HttpResponse.json({ success: true, data: session })),
      http.put(`${BASE}/session`, () => HttpResponse.json({ success: true, data: { saved: true } })),
    );
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });
    await userEvent.click(await screen.findByRole('button', { name: /Continue Workbook/ }));
    expect(await screen.findByRole('heading', { name: 'Question 1' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    let leave = within(await screen.findByRole('dialog', { name: 'Leave the Workbook?' }));
    await userEvent.click(leave.getByRole('button', { name: 'Keep solving' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(navigation.back).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    leave = within(await screen.findByRole('dialog', { name: 'Leave the Workbook?' }));
    await userEvent.click(leave.getByRole('button', { name: 'Yes, leave' }));
    expect(await screen.findByRole('heading', { name: 'Continue Your Workbook?' })).toBeInTheDocument();
  });
});

describe('WorkbookScreen on phones (Figma Web + Responsive M · 06–08)', () => {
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

  it('06.1 → 06.2: the start screen as a full page; the player with progress, modes, Skip / Review / Save & Next', async () => {
    server.use(
      http.get(BASE, () => HttpResponse.json({ success: true, data: intro() })),
      http.post(`${BASE}/start`, () => HttpResponse.json({ success: true, data: session })),
      http.put(`${BASE}/session`, () => HttpResponse.json({ success: true, data: { saved: true } })),
    );
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });

    expect(await screen.findByRole('heading', { name: 'Ready to Start Your Workbook?' })).toBeInTheDocument();
    // A page, not a sheet over the chapter card; back goes to the notes, like Cancel.
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Learning journey' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(navigation.push).toHaveBeenCalledWith('/prepzy-advantage/my-books/204/45/notes');
    await userEvent.click(screen.getByRole('button', { name: /Start Workbook/ }));

    expect(await screen.findByText('0 of 3 answered')).toBeInTheDocument();
    expect(screen.getByText('Workbook')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Solving modes' })).toBeInTheDocument();
    for (const name of ['Skip', 'Review', 'Save & Next']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    // No desktop breadcrumbs or side column on phones.
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();

    // Picking an option keeps Self solve on (the default); the switch stays, so Solve with AI can still be chosen.
    await userEvent.click(screen.getByRole('radio', { name: /Option 1B/ }));
    const phoneModes = within(screen.getByRole('group', { name: 'Solving modes' }));
    expect(phoneModes.getByRole('button', { name: 'Self solve' })).toHaveAttribute('aria-pressed', 'true');
    expect(phoneModes.getByRole('button', { name: 'Solve with AI' })).toBeEnabled();
    expect(screen.getByText('1 of 3 answered')).toBeInTheDocument();

    // 06.4a: every question, with the counts.
    await userEvent.click(screen.getByRole('button', { name: 'Question 1 of 3. All questions' }));
    const all = within(await screen.findByRole('dialog', { name: 'All questions' }));
    expect(all.getByText('Answered').previousSibling).toHaveTextContent('1');
    await userEvent.click(all.getByRole('button', { name: /Question 3,/ }));
    expect(await screen.findByRole('heading', { name: 'Question 3' })).toBeInTheDocument();
  });

  it('06.2a: back asks to leave; leaving saves the answer and goes back to "Continue Your Workbook?"', async () => {
    const saves: unknown[] = [];
    server.use(
      http.get(BASE, () => HttpResponse.json({ success: true, data: intro({ in_progress: true }) })),
      http.post(`${BASE}/start`, () => HttpResponse.json({ success: true, data: session })),
      http.put(`${BASE}/session`, async ({ request }) => {
        saves.push(await request.json());
        return HttpResponse.json({ success: true, data: { saved: true } });
      }),
    );
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });
    await userEvent.click(await screen.findByRole('button', { name: /Continue Workbook/ }));
    await userEvent.click(await screen.findByRole('radio', { name: /Option 1A/ }));

    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    const leave = within(await screen.findByRole('dialog', { name: 'Leave the Workbook?' }));
    expect(leave.getByText(/You can continue where you left off/)).toBeInTheDocument();
    await userEvent.click(leave.getByRole('button', { name: 'Yes, leave' }));

    expect(await screen.findByRole('heading', { name: 'Continue Your Workbook?' })).toBeInTheDocument();
    expect(JSON.stringify(saves.at(-1))).toContain('[11]');
  });

  it('07.2 Solve with AI: the options stay open to answer, and Socrates is a tap away', async () => {
    server.use(
      http.get(BASE, () => HttpResponse.json({ success: true, data: intro({ in_progress: true }) })),
      http.post(`${BASE}/start`, () => HttpResponse.json({ success: true, data: session })),
      http.put(`${BASE}/session`, () => HttpResponse.json({ success: true, data: { saved: true } })),
      http.post(`${BASE}/questions/1/solve-with-ai`, () =>
        HttpResponse.json({
          success: true,
          data: { correct_option_ids: [11], explanation_html: '<p>Why</p>', explanation_image: null },
        }),
      ),
    );
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });
    await userEvent.click(await screen.findByRole('button', { name: /Continue Workbook/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Solve with AI' }));

    expect(await screen.findByRole('button', { name: /Ask Socrates about Question 1/ })).toBeInTheDocument();
    const pick = screen.getByRole('radio', { name: /Option 1B/ });
    expect(pick).not.toHaveAttribute('aria-disabled');
    await userEvent.click(pick);
    expect(pick).toHaveAttribute('aria-checked', 'true');
    // Still Solve with AI.
    expect(screen.getByText('Solve with AI')).toBeInTheDocument();
  });

  it('08.1 already attempted: Start Practice or Review Attempts', async () => {
    server.use(
      http.get(BASE, () =>
        HttpResponse.json({ success: true, data: intro({ last_attempt: { attempt_id: 77, obtained: 8, total: 12 } }) }),
      ),
    );
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect(await screen.findByRole('heading', { name: 'How would you like to proceed?' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    const sheet = screen;
    expect(sheet.getByRole('button', { name: /Start Practice/ })).toBeEnabled();
    expect(sheet.getByRole('link', { name: 'Review Attempts' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/workbook?view=attempts',
    );
  });

  it('06.9: the result opens "Workbook complete" over the solutions; Next goes to the practice test', async () => {
    server.use(
      http.get(`${BASE}/attempts/77`, () =>
        HttpResponse.json({
          success: true,
          data: {
            attempt_id: 77,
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
                html: '<p>Question text 1</p>',
                multiple: false,
                options: [{ option_id: 11, html: '4N', is_correct: true }],
                selected_option_ids: [11],
                mode: 'self',
                verdict: 'correct',
                explanation_html: null,
              },
            ],
          },
        }),
      ),
    );
    navigation.searchParams = new URLSearchParams('attempt=77');
    renderWithProviders(<WorkbookScreen courseId={204} moduleId={45} />, { exam: advantage });

    const sheet = within(
      await screen.findByRole('dialog', { name: "You've completed the Workbook for this chapter!" }),
    );
    expect(sheet.getByRole('link', { name: 'Next' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/practice',
    );
    expect(sheet.getByRole('link', { name: 'View solutions' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/workbook?attempt=77&review=1',
    );
  });
});
