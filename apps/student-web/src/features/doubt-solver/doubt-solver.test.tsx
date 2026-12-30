import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { resetHistory, simulateHistory } from '@/test/history';
import { navigation } from '@/test/setup';
import { toLibrary } from '@/features/my-books';
import {
  booksFromLibrary,
  buildSolvePayload,
  formatSubject,
  htmlToText,
  parseStoredImages,
  removeLatexTables,
  shortSubject,
  stripDiagrams,
  toBankQuestions,
  toBooks,
  toChapters,
  toConceptCards,
  toDoubtHistory,
  toSolverMessages,
  toTutorReply,
} from './api';
import { doubtsApiBase as doubts } from './api';
import { DoubtSolverScreen, fromStep, resolveStep } from './components/doubt-solver-screen';
import { matchesSearch } from './components/question-bank';
import { bookTransform, wrapOffset } from './components/subject-picker';
import { useSolverClassName } from './hooks';
import { useSolver } from './store';
import { testExam } from '@/test/exams';
import { examDesignFor, learnApiBase, type ExamConfig } from '@/shared/config/exams';

const cbse = testExam('cbse');
const neet = testExam('neet');

const plan = (classId = 12) =>
  http.get(`${API}/api/v4/student/plans/active`, () =>
    HttpResponse.json({
      success: true,
      data: {
        plans: [
          {
            plan_id: 1,
            class_id: classId,
            class_name: 'CLASS 12',
            stream_name: 'PCB',
            duration_months: 12,
            expiry_date: '2099-01-01',
            status: 'active',
          },
        ],
      },
    }),
  );

const textbooks = {
  subject_courses: [
    {
      subject_id: 1,
      subject_name: 'PHYSICS',
      textbooks: [{ id: 11, class_name: 'CLASS 12', textbook_name: 'Physics Part 1', textbook_image: null }],
    },
    {
      subject_id: 2,
      subject_name: 'SANSKRIT',
      textbooks: [{ id: 21, class_name: 'CLASS 12', textbook_name: 'Shemushi', textbook_image: null }],
    },
    {
      subject_id: 3,
      subject_name: 'MATHEMATICS',
      textbooks: [{ id: 31, class_name: 'CLASS 12', textbook_name: 'Maths Part 1', textbook_image: null }],
    },
  ],
};

const physicsBook = {
  bookId: 11,
  title: 'Physics Part 1',
  image: null,
  subjectId: 1,
  subjectName: 'PHYSICS',
  className: 'CLASS 12',
};

beforeEach(() => {
  useSolver.setState({ subject: null, book: null, problem: null, chatId: null, className: null });
  navigation.searchParams = new URLSearchParams();
  navigation.pathname = '/cbse/doubt-solver';
  simulateHistory();
});
afterEach(resetHistory);

describe('doubt solver api', () => {
  it('lists solvable board textbooks (all for NEET) and formats subject names', () => {
    expect(toBooks(textbooks, false).map((b) => b.title)).toEqual(['Physics Part 1', 'Maths Part 1']);
    expect(toBooks(textbooks, true)).toHaveLength(3);
    expect(toBooks({}, false)).toEqual([]);
    expect(formatSubject('NEET-PHYSICS')).toBe('NEET Physics');
    expect(formatSubject('SOCIAL SCIENCE')).toBe('Social Science');
    expect(shortSubject('NEET-BIOLOGY')).toBe('Biology');
  });

  it('normalises chapters, bank questions, concept cards and tutor replies', () => {
    expect(
      toChapters({
        data: {
          finalList: [
            { category: 'module', id: 2, title: 'B', module_order: 2 },
            { category: 'test', id: 9 },
            { category: 'module', id: 1, title: 'A', module_order: 1 },
          ],
        },
      }),
    ).toEqual([
      { id: 1, title: 'A', order: 1 },
      { id: 2, title: 'B', order: 2 },
    ]);
    const [end, pyq] = toBankQuestions({
      data: {
        questions: [
          { id: 1, type: 'short', question_text: '<p>Q</p>', question_level: 2, marks: '3' },
          {
            id: 2,
            type: 'mcq',
            question_text: '<p>R</p>',
            difficulty_level: 'hard',
            set_name: 'Set A',
            year: 2024,
            options: [{ option_text: 'x' }],
          },
        ],
      },
    });
    expect(end).toMatchObject({ level: 'Medium', marks: 3, label: null });
    expect(pyq).toMatchObject({ level: 'Hard', label: 'Set A · 2024', options: ['x'] });
    // A difficulty stored as the word "null" shows no chip.
    const [unknown] = toBankQuestions({
      data: { questions: [{ id: 3, question_text: 'S', difficulty_level: 'Null', year: 2025 }] },
    });
    expect(unknown!.level).toBeNull();
    expect(
      toConceptCards({
        concept_cards: [{ card_no: 2, title: 'B' }, { card_no: 1, title: 'A', explanation: 'e' }, { card_no: 3 }],
        sources: { Book: 'NCERT' },
      }),
    ).toMatchObject({ cards: [{ cardNo: 1 }, { cardNo: 2 }], sources: { book: 'NCERT', chapter: null } });
    expect(toConceptCards({ sources: {} }).sources).toBeNull();
    expect(toTutorReply({ text: 'Hi', chat_id: 4, is_first_query: true, current_card_no: 1 })).toMatchObject({
      chatId: 4,
      isFirst: true,
      cardNo: 1,
    });
    expect(() => toTutorReply({ text: '' })).toThrow(/couldn't reply/);
  });

  it('restores messages and history, hiding the diagram notes the tutor got', () => {
    expect(stripDiagrams('Find x\n\nDiagrams:\nDiagram 1: a triangle')).toBe('Find x');
    expect(parseStoredImages('["a.png","b.png"]')).toEqual(['a.png', 'b.png']);
    expect(parseStoredImages('a.png')).toEqual(['a.png']);
    expect(parseStoredImages('[bad')).toEqual([]);
    expect(
      toSolverMessages({
        conversations: [
          { message_id: 1, is_student: 1, text: 'Q\n\nDiagrams:\nDiagram 1: d', image: '["u"]' },
          { message_id: 2, is_student: 0, text: 'A' },
        ],
      }),
    ).toEqual([
      { id: '1', fromStudent: true, text: 'Q', images: ['u'] },
      { id: '2', fromStudent: false, text: 'A', images: [] },
    ]);
    expect(
      toDoubtHistory({
        data: { chats: [{ chat_id: 5, title: 'T', subject_id: 1, subject_name: 'PHYSICS', first_message: 'F' }] },
      }),
    ).toEqual([
      {
        chatId: 5,
        title: 'T',
        lastMessageAt: null,
        subjectId: 1,
        subjectName: 'PHYSICS',
        firstMessage: 'F',
        replyCount: 0,
      },
    ]);
  });

  it('builds what Socrates is asked from a question', () => {
    expect(htmlToText('<p>Find $x^2$ &amp; y</p><p>Next</p>')).toBe('Find $x^2$ & y\nNext');
    expect(
      buildSolvePayload({
        html: '<p>Pick one</p>',
        options: ['<p>1</p>', '2'],
        image: 'd.png',
        imageDescription: 'A circle',
      }),
    ).toEqual({
      problem: 'Pick one\n(A) 1\n(B) 2\n\nDiagrams:\nDiagram 1: A circle',
      display: 'Pick one\n(A) 1\n(B) 2',
      images: ['d.png'],
      imagesRead: true,
    });
    expect(buildSolvePayload({ html: 'Case', subQuestions: ['a', 'b'] }).display).toBe('Case\n(1) a\n(2) b');
    expect(
      removeLatexTables('Before \\begin{tabular}{cc} a \\begin{tabular}{c} b \\end{tabular} \\end{tabular} after'),
    ).toBe('Before  after');
  });

  it('decides the step from the URL and the stored selection', () => {
    const none = { hasSubject: false, hasBook: false, hasProblem: false };
    expect(resolveStep('ask', none)).toBe('subject');
    expect(resolveStep('ask', { ...none, hasSubject: true })).toBe('ask');
    expect(resolveStep('start', { ...none, hasSubject: true })).toBe('start');
    expect(resolveStep('question-bank', { hasSubject: true, hasBook: true, hasProblem: true })).toBe('question-bank');
    // The URL decides: a stored problem shows only on the chat step (so the back gesture leaves it).
    expect(resolveStep('chat', { ...none, hasProblem: true })).toBe('chat');
    expect(resolveStep(null, { ...none, hasProblem: true })).toBe('subject');
    expect(resolveStep('ask', { hasSubject: true, hasBook: false, hasProblem: true })).toBe('ask');
    expect(resolveStep('chat', { ...none, hasSubject: true })).toBe('ask');
    expect(fromStep('question-bank')).toBe('question-bank');
    expect(fromStep('elsewhere')).toBeNull();
    expect(fromStep(null)).toBeNull();
  });

  it('places carousel books around the centre, wrapping the list', () => {
    expect(wrapOffset(0, 4, 5)).toBe(1);
    expect(wrapOffset(3, 0, 5)).toBe(-2);
    expect(bookTransform(0, false)).toBe('translateX(calc(-50% + 0px)) rotate(0deg) scale(1)');
    expect(bookTransform(-1, true)).toBe('translateX(calc(-50% + -95px)) rotate(-4deg) scale(0.7)');
  });
});

describe('Ask Socrates flow', () => {
  it('picks a subject, then goes to the start options', async () => {
    server.use(
      plan(),
      http.get(`${API}${learnApiBase(cbse)}/textbooks`, ({ request }) => {
        expect(new URL(request.url).searchParams.get('class_id')).toBe('12');
        return HttpResponse.json({ success: true, data: textbooks });
      }),
    );
    renderWithProviders(<DoubtSolverScreen />, { exam: cbse });
    const next = screen.getByRole('button', { name: 'Next' });
    // The centre book is selected automatically once the list loads.
    expect(await screen.findByRole('button', { name: 'Physics, Physics Part 1', pressed: true })).toBeInTheDocument();
    expect(next).toBeEnabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next subject' }));
    expect(screen.getByText('Maths Part 1')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Previous subject' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Physics, Physics Part 1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(useSolver.getState().subject).toEqual({ id: 1, title: 'PHYSICS' });
    expect(navigation.push).toHaveBeenCalledWith('/cbse/doubt-solver?step=start&from=subject');
    expect(await screen.findByRole('heading', { name: 'How do you want to start?' })).toBeInTheDocument();
  });

  it('uses the NEET subject list', async () => {
    server.use(
      plan(20),
      http.get(`${API}${learnApiBase(neet)}/textbooks`, ({ request }) => {
        expect(new URL(request.url).searchParams.has('class_id')).toBe(false);
        return HttpResponse.json({ success: true, data: textbooks });
      }),
    );
    renderWithProviders(<DoubtSolverScreen />, { exam: neet });
    expect(await screen.findByRole('button', { name: 'Sanskrit, Shemushi' })).toBeInTheDocument();
  });

  it('start options lead to asking or the question bank', async () => {
    server.use(plan());
    useSolver.getState().chooseBook(physicsBook);
    navigation.searchParams = new URLSearchParams('step=start');
    const { queryClient } = renderWithProviders(<DoubtSolverScreen />, { exam: cbse });
    expect(screen.getByRole('heading', { name: 'How do you want to start?' })).toBeInTheDocument();
    // Let the plan and access queries settle first: a late re-render would re-read the mocked URL mid-test.
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    await userEvent.click(screen.getByRole('button', { name: /Ask your own doubt/ }));
    expect(navigation.push).toHaveBeenCalledWith('/cbse/doubt-solver?step=ask&from=start');
    navigation.searchParams = new URLSearchParams('step=start');
    await userEvent.click(screen.getByRole('button', { name: /Solve from Question Bank/ }));
    expect(navigation.push).toHaveBeenCalledWith('/cbse/doubt-solver?step=question-bank&from=start');
    navigation.searchParams = new URLSearchParams('step=start');
    await userEvent.click(screen.getByRole('button', { name: 'Change subject' }));
    expect(navigation.replace).toHaveBeenCalledWith('/cbse/doubt-solver');
  });

  it('asks a typed question: checks it, then solves step by step with concept cards', async () => {
    let created: unknown = null;
    let tutorText: FormDataEntryValue | null = null;
    let asks = 0;
    server.use(
      plan(),
      http.post(`${API}${doubts(cbse)}/check`, async ({ request }) => {
        const body = (await request.json()) as { query: string; sub_name: string };
        expect(body.sub_name).toBe('PHYSICS');
        return HttpResponse.json({ success: true, data: { valid: body.query.includes('force') } });
      }),
      http.post(`${API}${doubts(cbse)}/chats`, async ({ request }) => {
        created = await request.json();
        return HttpResponse.json({ success: true, data: { chat_id: 90 } });
      }),
      http.post(`${API}${doubts(cbse)}/chats/90/concept-cards`, () =>
        HttpResponse.json({
          success: true,
          data: {
            concept_cards: [
              { card_no: 1, title: 'Second law', explanation: '$F=ma$' },
              { card_no: 2, title: 'Units' },
            ],
            sources: { Chapter: 'Laws of Motion' },
          },
        }),
      ),
      http.post(`${API}${doubts(cbse)}/chats/90/ask`, async ({ request }) => {
        asks += 1;
        // jsdom's File can't be read back from a request body: the picture-only turn is just counted.
        if (asks > 2)
          return HttpResponse.json({ success: true, data: { chat_id: 90, text: 'Nice working.', current_card_no: 2 } });
        const form = await request.formData();
        tutorText = form.get('text');
        expect(form.get('sub_name')).toBe('PHYSICS');
        return HttpResponse.json({
          success: true,
          data: {
            chat_id: 90,
            text: 'What is the mass?',
            image: null,
            is_first_query: form.get('text') !== '2 kg',
            current_card_no: form.get('text') === '2 kg' ? 2 : 1,
            reached_final_solution: false,
          },
        });
      }),
    );
    useSolver.getState().chooseBook(physicsBook);
    navigation.searchParams = new URLSearchParams('step=ask');
    renderWithProviders(<DoubtSolverScreen />, { exam: cbse });
    expect(screen.getByRole('heading', { name: "What's your Physics doubt?" })).toBeInTheDocument();

    await userEvent.type(screen.getByRole('textbox'), 'What is love{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent("This doesn't look like a valid Physics problem");

    await userEvent.clear(screen.getByRole('textbox'));
    await userEvent.type(screen.getByRole('textbox'), 'A force of 10 N acts on 2 kg{Enter}');
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/cbse/doubt-solver?step=chat&from=ask'));
    expect(useSolver.getState().problem?.display).toBe('A force of 10 N acts on 2 kg');

    // With a question in the store the screen switches to the chat.
    const conversation = await screen.findByRole('list', { name: 'Conversation' });
    expect(await within(conversation).findByText('What is the mass?')).toBeInTheDocument();
    expect(created).toEqual({ subject_id: 1, class_id: 12 });
    expect(tutorText).toBe('A force of 10 N acts on 2 kg');
    expect(useSolver.getState().chatId).toBe(90);
    const decks = await screen.findAllByRole('region', { name: 'Concept cards' });
    expect(within(decks[1]!).getByRole('button', { name: 'Concept 1: Second law' })).toBeInTheDocument();
    expect(within(decks[1]!).getByRole('button', { name: 'Concept 2 (locked)' })).toBeInTheDocument();

    await userEvent.type(screen.getByRole('textbox', { name: 'Type your answer' }), '2 kg{Enter}');
    await waitFor(() =>
      expect(within(decks[1]!).getByRole('button', { name: 'Concept 2: Units' })).toBeInTheDocument(),
    );
    await userEvent.click(within(decks[1]!).getByRole('button', { name: 'Hint' }));

    // A photo or a handwritten step can go on its own (no text), shown whole in the bubble.
    URL.createObjectURL = vi.fn(() => 'blob:work');
    URL.revokeObjectURL = vi.fn();
    expect(screen.getByRole('button', { name: 'Write by hand' })).toBeInTheDocument();
    await userEvent.upload(screen.getByTestId('composer-file'), new File(['img'], 'work.png', { type: 'image/png' }));
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await within(conversation).findByRole('img', { name: 'Your picture' })).toHaveAttribute('src', 'blob:work');
    expect(await within(conversation).findByText('Nice working.')).toBeInTheDocument();
    expect(asks).toBe(3);

    await userEvent.click(screen.getAllByRole('button', { name: 'Go back' })[0]!);
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Leave' }));
    expect(useSolver.getState().problem).toBeNull();
    // Back to the step the chat was opened from.
    expect(navigation.back).toHaveBeenCalled();
    expect(navigation.searchParams.get('step')).toBe('ask');
  });

  it('reads a photo of the question (maths checker) before solving', async () => {
    let checked = '';
    server.use(
      plan(),
      http.post(`${API}${doubts(cbse)}/extract-question`, () =>
        HttpResponse.json({
          success: true,
          data: {
            text: 'Solve $x^2=4$',
            diagrams: [{ description: 'A parabola', base64: 'AAA', image_url: null }],
            image_url: null,
          },
        }),
      ),
      http.post(`${API}${doubts(cbse)}/check`, async ({ request }) => {
        const body = (await request.json()) as { query: string; sub_name: string };
        expect(body.sub_name).toBe('MATHEMATICS');
        checked = body.query;
        return HttpResponse.json({ success: true, data: { valid: true } });
      }),
    );
    URL.createObjectURL = vi.fn(() => 'blob:q');
    URL.revokeObjectURL = vi.fn();
    useSolver.getState().chooseBook({ ...physicsBook, subjectId: 3, subjectName: 'MATHEMATICS' });
    navigation.searchParams = new URLSearchParams('step=ask');
    renderWithProviders(<DoubtSolverScreen />, { exam: cbse });
    await userEvent.upload(screen.getByTestId('composer-file'), new File(['img'], 'q.png', { type: 'image/png' }));
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(useSolver.getState().problem).not.toBeNull());
    expect(checked).toBe('Solve $x^2=4$\n\nDiagrams:\nDiagram 1: A parabola');
    expect(useSolver.getState().problem).toMatchObject({
      display: 'Solve $x^2=4$',
      images: ['data:image/png;base64,AAA'],
    });
  });

  it('shows a retry card when Socrates fails, and retries', async () => {
    let calls = 0;
    server.use(
      plan(),
      http.post(`${API}${doubts(cbse)}/chats`, () => HttpResponse.json({ success: true, data: { chat_id: 5 } })),
      http.post(`${API}${doubts(cbse)}/chats/5/concept-cards`, () =>
        HttpResponse.json({ success: true, data: { concept_cards: [], sources: null } }),
      ),
      http.post(`${API}${doubts(cbse)}/chats/5/ask`, () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { success: false, code: 'TUTOR_UNAVAILABLE', message: 'down', data: null },
              { status: 502 },
            )
          : HttpResponse.json({ success: true, data: { chat_id: 5, text: 'Back now.' } });
      }),
    );
    useSolver.setState({ subject: { id: 1, title: 'PHYSICS' }, problem: { problem: 'Q', display: 'Q', images: [] } });
    navigation.searchParams = new URLSearchParams('step=chat');
    renderWithProviders(<DoubtSolverScreen />, { exam: cbse });
    expect(await screen.findByText("Couldn't reply")).toBeInTheDocument();
    expect((await screen.findAllByText("Concept cards can't be generated")).length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Back now.')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Ask Atlas instead' })[0]!);
    expect(navigation.push).toHaveBeenCalledWith('/cbse/dashboard?atlas=1');
  });

  it('goes back to asking when the plan’s doubt limit is reached', async () => {
    let asked = false;
    server.use(
      plan(),
      http.post(`${API}${doubts(cbse)}/chats`, () =>
        HttpResponse.json(
          { success: false, code: 'FEATURE_LIMIT_REACHED', message: 'Limit reached', data: null },
          { status: 429 },
        ),
      ),
      http.post(`${API}${doubts(cbse)}/chats/:chatId/ask`, () => {
        asked = true;
        return HttpResponse.json({ success: true, data: { text: 'x' } });
      }),
    );
    useSolver.setState({ subject: { id: 1, title: 'PHYSICS' }, problem: { problem: 'Q', display: 'Q', images: [] } });
    navigation.searchParams = new URLSearchParams('step=chat');
    renderWithProviders(<DoubtSolverScreen />, { exam: cbse });
    await waitFor(() => expect(useSolver.getState().problem).toBeNull());
    expect(asked).toBe(false);
  });

  it('reopens a previous doubt from history', async () => {
    server.use(
      plan(),
      http.get(`${API}${doubts(cbse)}/chats`, () =>
        HttpResponse.json({
          success: true,
          data: {
            chats: [
              {
                chat_id: 33,
                title: 'Old doubt',
                subject_id: 3,
                subject_name: 'MATHEMATICS',
                first_message: 'Integrate x',
              },
            ],
          },
        }),
      ),
      http.get(`${API}${doubts(cbse)}/chats/33/messages`, () =>
        HttpResponse.json({
          success: true,
          data: {
            conversations: [
              { message_id: 1, is_student: 1, text: 'Integrate x' },
              { message_id: 2, is_student: 0, text: 'Recall the power rule.' },
            ],
          },
        }),
      ),
      http.post(`${API}${doubts(cbse)}/chats/33/concept-cards`, () =>
        HttpResponse.json({
          success: true,
          data: { concept_cards: [{ card_no: 1, title: 'Power rule' }], sources: null },
        }),
      ),
    );
    useSolver.getState().chooseBook(physicsBook);
    navigation.searchParams = new URLSearchParams('step=ask');
    const view = renderWithProviders(<DoubtSolverScreen />, { exam: cbse });
    await userEvent.click(screen.getByRole('button', { name: 'Previous doubts' }));
    await userEvent.click(await screen.findByRole('button', { name: /Old doubt/ }));
    expect(useSolver.getState()).toMatchObject({ chatId: 33, subject: { id: 3, title: 'MATHEMATICS' }, book: null });
    expect(navigation.push).toHaveBeenCalledWith('/cbse/doubt-solver?step=chat&from=ask');
    view.unmount();
    renderWithProviders(<DoubtSolverScreen />, { exam: cbse });
    expect(await screen.findByText('Recall the power rule.')).toBeInTheDocument();
  });

  it('question bank: choose a chapter, switch tabs, search and solve a question', async () => {
    server.use(
      plan(),
      http.get(`${API}/api/v4/learn/courses/11/outline`, () =>
        HttpResponse.json({
          success: true,
          data: { finalList: [{ category: 'module', id: 401, title: 'ELECTRIC CHARGES', module_order: 1 }] },
        }),
      ),
      http.get(`${API}/api/v4/learn/modules/401/ncert-questions`, () =>
        HttpResponse.json({
          success: true,
          data: {
            questions: [
              { id: 1, question_text: '<p>State Coulomb law</p>', difficulty: 'easy' },
              { id: 2, question_text: '<p>Define $\\epsilon_0$</p>' },
            ],
          },
        }),
      ),
      http.get(`${API}/api/v4/learn/modules/401/pyqs`, () =>
        HttpResponse.json({ success: true, data: { questions: [] } }),
      ),
    );
    useSolver.getState().chooseBook(physicsBook);
    navigation.searchParams = new URLSearchParams('step=question-bank');
    renderWithProviders(<DoubtSolverScreen />, { exam: cbse });
    await userEvent.click(await screen.findByRole('button', { name: /Electric Charges/ }));
    const list = await screen.findByRole('list', { name: 'Questions' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    await userEvent.type(screen.getByRole('textbox', { name: 'Search questions' }), 'coulomb');
    expect(within(screen.getByRole('list', { name: 'Questions' })).getAllByRole('listitem')).toHaveLength(1);
    await userEvent.click(screen.getByRole('tab', { name: "PYQ's" }));
    expect(await screen.findByText(/No questions match/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'End of chapter' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Solve' }));
    expect(useSolver.getState().problem).toMatchObject({ display: 'State Coulomb law' });
    expect(navigation.push).toHaveBeenCalledWith('/cbse/doubt-solver?step=chat&from=question-bank');
    expect(matchesSearch({ html: 'Find $x$', options: [], subQuestions: [] } as never, '')).toBe(true);
  });

  it("question bank (NEET): end of chapter is the exam's sample of the chapter's questions", async () => {
    server.use(
      plan(20),
      http.get(`${API}/api/v4/learn/courses/71/outline`, () =>
        HttpResponse.json({
          success: true,
          data: { finalList: [{ category: 'module', id: 341, title: 'LAWS OF MOTION', module_order: 1 }] },
        }),
      ),
      http.get(`${API}${learnApiBase(neet)}/chapters/341/questions`, () =>
        HttpResponse.json({
          success: true,
          data: {
            questions: [
              {
                id: 9,
                type: 'mcq',
                question_text: '<p>A block slides</p>',
                difficulty: 'hard',
                options: [{ option_text: '1' }],
              },
            ],
            total: 1,
          },
        }),
      ),
    );
    useSolver.getState().chooseBook({ ...physicsBook, bookId: 71 });
    navigation.pathname = '/neet/doubt-solver';
    navigation.searchParams = new URLSearchParams('step=question-bank');
    renderWithProviders(<DoubtSolverScreen />, { exam: neet });
    await userEvent.click(await screen.findByRole('button', { name: /Laws Of Motion/ }));
    const list = await screen.findByRole('list', { name: 'Questions' });
    expect(within(list).getByText('A block slides')).toBeInTheDocument();
    expect(within(list).getByText('Hard')).toBeInTheDocument();
  });
});

describe('Ask Socrates on Prepzy Advantage (the CBSE solver)', () => {
  const advantage: ExamConfig = {
    ...examDesignFor({ name: 'Prepzy Advantage', examSlice: 'prepzy-advantage', category: 'prepzy-advantage' })!,
    examId: 11,
  };
  const LIBRARY = {
    class_name: 'CLASS 10',
    subjects: [
      {
        subject_id: 3,
        subject_name: 'MATHEMATICS',
        books: [{ course_id: 203, title: 'R D Sharma Class 10', image: null }],
      },
      // Not a board "solvable" subject: Advantage keeps every subject of its books.
      {
        subject_id: 9,
        subject_name: 'ZOOLOGY',
        books: [{ course_id: 205, title: 'Trueman Zoology', image: 'https://cdn.test/z.png' }],
      },
    ],
  };
  const library = http.get(`${API}/api/v4/dashboard/prepzy-advantage/11/library`, () =>
    HttpResponse.json({ success: true, data: LIBRARY }),
  );
  const rdSharma = {
    bookId: 203,
    title: 'Based on R D Sharma Class 10',
    image: null,
    subjectId: 3,
    subjectName: 'Mathematics',
    className: 'Class 10',
  };

  beforeEach(() => {
    navigation.pathname = '/prepzy-advantage/doubt-solver';
  });

  it("lists the plan's books (My Books' library) as the subjects, every subject, titled Based on", () => {
    expect(booksFromLibrary(toLibrary(LIBRARY))).toEqual([
      rdSharma,
      {
        ...rdSharma,
        bookId: 205,
        title: 'Based on Trueman Zoology',
        image: 'https://cdn.test/z.png',
        subjectId: 9,
        subjectName: 'Zoology',
      },
    ]);
  });

  it('picks a book from the library; a book without a cover shows the default book image', async () => {
    server.use(plan(4), library);
    renderWithProviders(<DoubtSolverScreen />, { exam: advantage });
    const covers = await screen.findAllByRole('img', { name: 'Based on R D Sharma Class 10' });
    expect(covers[0]).toHaveAttribute('src', '/illustrations/subjects/bookImage.webp');
    expect(
      await screen.findByRole('button', { name: 'Mathematics, Based on R D Sharma Class 10', pressed: true }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(useSolver.getState().subject).toEqual({ id: 3, title: 'MATHEMATICS' });
    expect(navigation.push).toHaveBeenCalledWith('/prepzy-advantage/doubt-solver?step=start&from=subject');
  });

  it('question bank: end-of-chapter questions only (reference books have no PYQs)', async () => {
    server.use(
      plan(4),
      http.get(`${API}/api/v4/learn/courses/203/outline`, () =>
        HttpResponse.json({
          success: true,
          data: { finalList: [{ category: 'module', id: 1586, title: 'REAL NUMBERS', module_order: 1 }] },
        }),
      ),
      http.get(`${API}/api/v4/learn/modules/1586/ncert-questions`, () =>
        HttpResponse.json({
          success: true,
          data: { questions: [{ id: 1, question_text: '<p>Prove √2 is irrational</p>' }] },
        }),
      ),
    );
    useSolver.getState().chooseBook(rdSharma);
    navigation.searchParams = new URLSearchParams('step=question-bank');
    renderWithProviders(<DoubtSolverScreen />, { exam: advantage });
    expect(
      await screen.findByText('Pick one from the list. Its end-of-chapter questions will show up here.'),
    ).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: /Real Numbers/ }));
    expect(await screen.findByRole('list', { name: 'Questions' })).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['End of chapter']);
  });

  it("solves on the Advantage doubt routes, without 'Ask Atlas instead' (no Atlas here)", async () => {
    let created: unknown = null;
    server.use(
      plan(4),
      http.post(`${API}/api/v4/chat/prepzy-advantage/11/doubts/chats`, async ({ request }) => {
        created = await request.json();
        return HttpResponse.json({ success: true, data: { chat_id: 61 } });
      }),
      http.post(`${API}/api/v4/chat/prepzy-advantage/11/doubts/chats/61/concept-cards`, () =>
        HttpResponse.json({ success: true, data: { concept_cards: [], sources: null } }),
      ),
      http.post(`${API}/api/v4/chat/prepzy-advantage/11/doubts/chats/61/ask`, () =>
        HttpResponse.json({ success: true, data: { chat_id: 61, text: 'What do you know about primes?' } }),
      ),
    );
    useSolver.setState({
      subject: { id: 3, title: 'MATHEMATICS' },
      problem: { problem: 'Q', display: 'Q', images: [] },
    });
    navigation.searchParams = new URLSearchParams('step=chat');
    renderWithProviders(<DoubtSolverScreen />, { exam: advantage });
    expect(await screen.findByText('What do you know about primes?')).toBeInTheDocument();
    expect(created).toEqual({ subject_id: 3, class_id: 4 });
    expect((await screen.findAllByText("Concept cards can't be generated")).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Ask Atlas instead' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Ask a new question' }).length).toBeGreaterThan(0);
  });
});

describe('the class Socrates answers for', () => {
  function ClassName({ exam }: { exam: ExamConfig }) {
    return <output>{useSolverClassName(exam) ?? 'none'}</output>;
  }

  it('NEET keeps the plan class; CUET sends "CUET-UG"', async () => {
    server.use(plan(20));
    const first = renderWithProviders(<ClassName exam={neet} />, { exam: neet });
    expect(await screen.findByText('CLASS 12')).toBeInTheDocument();
    first.unmount();
    const cuet = { ...examDesignFor({ name: 'CUET-UG', examSlice: 'cuet-ug', category: 'competitive' })!, examId: 13 };
    renderWithProviders(<ClassName exam={cuet} />, { exam: cuet });
    expect(screen.getByText('CUET-UG')).toBeInTheDocument();
  });
});
