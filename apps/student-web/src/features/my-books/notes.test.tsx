import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { examDesignFor, type ExamConfig } from '@/shared/config/exams';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { notify } from '@/shared/ui/toast';
import { navigation } from '@/test/setup';
import { toNotesPage } from './api';
import { NotesScreen } from './components/notes-screen';

const advantage: ExamConfig = {
  ...examDesignFor({ name: 'Prepzy Advantage', examSlice: 'prepzy-advantage', category: 'prepzy-advantage' })!,
  examId: 11,
};
const NOTES_URL = `${API}/api/v4/dashboard/prepzy-advantage/11/books/204/chapters/45/notes`;

const steps = (notes: string, workbook = 'not_started', practice_test = 'not_started') => ({
  notes,
  workbook,
  practice_test,
});
const page = (
  read: [boolean, boolean],
  html:
    | string
    | null = '<!doctype html><html><head><style>.notes-body{color:red}</style></head><body><section id="lecture-1"><h2>First law</h2><p>Every body continues…</p></section></body></html>',
) => ({
  book: { course_id: 204, title: 'Concepts of Physics, Vol. 1', subject_id: 5, subject_name: 'PHYSICS' },
  chapter: {
    module_id: 45,
    number: 5,
    title: "Newton's Laws of Motion",
    topic_count: 2,
    status: read.some(Boolean) ? 'in_progress' : 'not_started',
    steps: steps(read.every(Boolean) ? 'completed' : read.some(Boolean) ? 'in_progress' : 'not_started'),
  },
  chapters: [
    { module_id: 41, number: 1, title: 'Introduction to Physics' },
    { module_id: 45, number: 5, title: "Newton's Laws of Motion" },
  ],
  topics: [
    { lecture_id: 901, title: '5.2 First law', completed: read[0] },
    { lecture_id: 902, title: '5.3 Second law', completed: read[1] },
  ],
  notes_html: html,
});

describe('toNotesPage', () => {
  it('maps the page and drops an empty document', () => {
    const parsed = toNotesPage(page([true, false], '  '), 204, 45);
    expect(parsed.subjectName).toBe('Physics');
    expect(parsed.chapter).toMatchObject({
      moduleId: 45,
      number: 5,
      steps: { notes: 'in_progress', workbook: 'not_started', practiceTest: 'not_started' },
    });
    expect(parsed.topics).toEqual([
      { lectureId: 901, title: '5.2 First law', read: true },
      { lectureId: 902, title: '5.3 Second law', read: false },
    ]);
    expect(parsed.html).toBeNull();
  });
});

describe('NotesScreen', () => {
  it('05.2: the notes, "Notes · You are here", and the end of notes (Figma 722:7196)', async () => {
    server.use(http.get(NOTES_URL, () => HttpResponse.json({ success: true, data: page([false, false]) })));
    renderWithProviders(<NotesScreen courseId={204} moduleId={45} />, { exam: advantage });

    expect(await screen.findByRole('heading', { name: "Newton's Laws of Motion", level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Physics · Chapter 5')).toBeInTheDocument();
    expect(await screen.findByText('Every body continues…')).toBeInTheDocument();

    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('link', { name: 'Chapters' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204?chapter=45',
    );

    const journey = screen.getByRole('region', { name: 'Your learning journey' });
    const steps = within(journey).getAllByRole('listitem');
    expect(steps[0]).toHaveTextContent('NotesYou are hereNOW');
    expect(steps[1]).toHaveTextContent('WorkbookUp next');
    expect(steps[2]).toHaveTextContent('Practice testUpcoming');

    const end = screen.getByRole('region', { name: 'Finished reading all the notes?' });
    expect(end).toHaveTextContent("you've reached the end of notes");
    expect(end).toHaveTextContent("Great! Let's start step 2 and practise with the Workbook.");
    expect(within(end).getByRole('button', { name: 'Start Now' })).toBeEnabled();
    expect(within(end).queryByRole('checkbox')).toBeNull();
  });

  it('Start Now marks the notes as read, then opens the workbook', async () => {
    const bodies: unknown[] = [];
    let state: [boolean, boolean] = [false, false];
    server.use(
      http.get(NOTES_URL, () => HttpResponse.json({ success: true, data: page(state) })),
      http.post(`${NOTES_URL}/read`, async ({ request }) => {
        bodies.push(await request.json());
        state = [true, true];
        return HttpResponse.json({ success: true, data: page(state) });
      }),
    );
    renderWithProviders(<NotesScreen courseId={204} moduleId={45} />, { exam: advantage });
    const end = await screen.findByRole('region', { name: 'Finished reading all the notes?' });
    await userEvent.click(within(end).getByRole('button', { name: 'Start Now' }));
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/prepzy-advantage/my-books/204/45/workbook'));
    expect(bodies).toEqual([{ lecture_ids: [] }]);
  });

  it('Start Now shows why when saving fails, and stays', async () => {
    server.use(
      http.get(NOTES_URL, () => HttpResponse.json({ success: true, data: page([false, false]) })),
      http.post(`${NOTES_URL}/read`, () => HttpResponse.json({ success: false, message: 'Nope' }, { status: 500 })),
    );
    renderWithProviders(<NotesScreen courseId={204} moduleId={45} />, { exam: advantage });
    const end = await screen.findByRole('region', { name: 'Finished reading all the notes?' });
    await userEvent.click(within(end).getByRole('button', { name: 'Start Now' }));
    expect(await within(end).findByRole('alert')).toBeInTheDocument();
    expect(navigation.push).not.toHaveBeenCalledWith('/prepzy-advantage/my-books/204/45/workbook');
  });

  it("the top bar's Mark as read saves every topic, turns into Read, and Start Now links to the workbook (05.3)", async () => {
    const bodies: unknown[] = [];
    let state: [boolean, boolean] = [false, false];
    server.use(
      http.get(NOTES_URL, () => HttpResponse.json({ success: true, data: page(state) })),
      http.post(`${NOTES_URL}/read`, async ({ request }) => {
        const body = (await request.json()) as { lecture_ids: number[] };
        bodies.push(body);
        state = body.lecture_ids.length ? [true, state[1]] : [true, true];
        return HttpResponse.json({ success: true, data: page(state) });
      }),
    );
    renderWithProviders(<NotesScreen courseId={204} moduleId={45} />, { exam: advantage });

    await userEvent.click(await screen.findByRole('button', { name: 'Mark as read' }));
    // Notes done: the end of notes links straight on to the workbook (Figma 05.3 → 06.1).
    const end = screen.getByRole('region', { name: 'Finished reading all the notes?' });
    await waitFor(() =>
      expect(within(end).getByRole('link', { name: 'Start Now' })).toHaveAttribute(
        'href',
        '/prepzy-advantage/my-books/204/45/workbook',
      ),
    );
    expect(bodies).toEqual([{ lecture_ids: [] }]);
    // The top bar's "Mark as read" now reads "Read" (filled, nothing left to mark).
    const read = screen.getByRole('button', { name: 'Read' });
    expect(read).toBeDisabled();
    expect(read).toHaveClass('bg-brand-700');
    expect(screen.queryByRole('button', { name: 'Mark as read' })).toBeNull();

    // The journey marks the page being viewed (NOW) and every step opens its page.
    const journey = within(screen.getByRole('region', { name: 'Your learning journey' }));
    const steps = journey.getAllByRole('listitem');
    expect(steps[0]).toHaveTextContent('NotesCompletedNOW');
    expect(steps[1]).toHaveTextContent('WorkbookUp next');
    expect(steps[2]).toHaveTextContent('Practice testUpcoming');
    expect(journey.getByRole('link', { name: /Notes/ })).toHaveAttribute('aria-current', 'page');
    expect(journey.getByRole('link', { name: /Workbook/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/workbook',
    );
    expect(journey.getByRole('link', { name: /Practice test/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/practice',
    );
  });

  it("05.1: Change chapter lists the book's chapters, the current one marked", async () => {
    server.use(http.get(NOTES_URL, () => HttpResponse.json({ success: true, data: page([false, false]) })));
    renderWithProviders(<NotesScreen courseId={204} moduleId={45} />, { exam: advantage });

    await userEvent.click(await screen.findByRole('button', { name: 'Change chapter' }));
    const picker = screen.getByRole('navigation', { name: 'Chapters' });
    expect(within(picker).getByText('Physics · 2 chapters')).toBeInTheDocument();
    expect(within(picker).getByRole('link', { name: /Introduction to Physics/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/41/notes',
    );
    expect(within(picker).getByRole('link', { name: /Newton's Laws of Motion/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    // The picker takes the journey's place.
    expect(screen.queryByRole('region', { name: 'Your learning journey' })).toBeNull();
  });

  it("says when the chapter's notes aren't published yet", async () => {
    server.use(http.get(NOTES_URL, () => HttpResponse.json({ success: true, data: page([false, false], null) })));
    renderWithProviders(<NotesScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect(await screen.findByText(/notes aren.t published yet/)).toBeInTheDocument();
  });

  it('05.4: offline shows "Looks like we got unplugged"', async () => {
    server.use(http.get(NOTES_URL, () => HttpResponse.error()));
    renderWithProviders(<NotesScreen courseId={204} moduleId={45} />, { exam: advantage });
    expect(await screen.findByRole('heading', { name: 'Looks like we got unplugged' })).toBeInTheDocument();
    expect(screen.getByText(/Check your internet connection/)).toBeInTheDocument();
  });
});

describe('NotesScreen on phones (Figma Web + Responsive M · 05)', () => {
  const BOOK_URL = `${API}/api/v4/dashboard/prepzy-advantage/11/books/204`;
  const realMatchMedia = window.matchMedia;
  beforeEach(() => {
    // A phone-width screen.
    window.matchMedia = ((query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    server.use(
      http.get(BOOK_URL, () =>
        HttpResponse.json({
          success: true,
          data: {
            course_id: 204,
            title: 'Concepts of Physics, Vol. 1',
            author: 'H.C. Verma',
            subject_id: 5,
            subject_name: 'PHYSICS',
            chapters: [
              {
                module_id: 41,
                number: 1,
                title: 'Introduction to Physics',
                status: 'completed',
                steps: steps('completed'),
              },
              {
                module_id: 45,
                number: 5,
                title: "Newton's Laws of Motion",
                status: 'not_started',
                steps: steps('not_started'),
              },
            ],
          },
        }),
      ),
    );
  });
  afterEach(() => {
    window.matchMedia = realMatchMedia;
    vi.restoreAllMocks();
  });

  it('05.2: top bar, chapter card with every step a link, the notes and the end card', async () => {
    server.use(http.get(NOTES_URL, () => HttpResponse.json({ success: true, data: page([false, false]) })));
    renderWithProviders(<NotesScreen courseId={204} moduleId={45} />, { exam: advantage });

    expect(await screen.findByRole('heading', { name: "Newton's Laws of Motion", level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Based on Concepts of Physics, Vol. 1')).toBeInTheDocument();
    expect(await screen.findByText('Physics · H.C. Verma')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to chapters' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204?chapter=45',
    );
    // No desktop breadcrumbs or journey panel on phones.
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();

    const tabs = within(screen.getByRole('navigation', { name: 'Learning journey' }));
    expect(tabs.getByRole('link', { name: 'Notes' })).toHaveAttribute('aria-current', 'page');
    expect(tabs.getByRole('link', { name: 'Workbook' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/workbook',
    );
    expect(tabs.getByRole('link', { name: 'Practice test' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/practice',
    );

    expect(await screen.findByText('Every body continues…')).toBeInTheDocument();
    const end = screen.getByRole('region', { name: 'Finished reading all the notes?' });
    expect(within(end).getByRole('link', { name: 'Start Workbook' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/workbook',
    );
  });

  it('05.2d: Mark as read saves every topic, turns into "Read" and confirms with a toast', async () => {
    const success = vi.spyOn(notify, 'success').mockReturnValue('id');
    const bodies: unknown[] = [];
    server.use(
      http.get(NOTES_URL, () => HttpResponse.json({ success: true, data: page([false, false]) })),
      http.post(`${NOTES_URL}/read`, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ success: true, data: page([true, true]) });
      }),
    );
    renderWithProviders(<NotesScreen courseId={204} moduleId={45} />, { exam: advantage });

    await userEvent.click(await screen.findByRole('button', { name: 'Mark as read' }));
    expect(await screen.findByRole('button', { name: 'Read' })).toBeDisabled();
    expect(bodies).toEqual([{ lecture_ids: [] }]);
    expect(success).toHaveBeenCalledWith('Notes marked as read.');
  });

  it("05.1 / 05.2c: Change chapter lists every chapter; In this chapter lists the notes' sections", async () => {
    server.use(http.get(NOTES_URL, () => HttpResponse.json({ success: true, data: page([false, false]) })));
    renderWithProviders(<NotesScreen courseId={204} moduleId={45} />, { exam: advantage });

    await userEvent.click(await screen.findByRole('button', { name: 'Change chapter' }));
    let sheet = within(await screen.findByRole('dialog', { name: 'Change chapter' }));
    expect(sheet.getByText('Physics · 2 chapters')).toBeInTheDocument();
    expect(sheet.getByRole('link', { name: /Introduction to Physics/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/41/notes',
    );
    expect(sheet.getByRole('link', { name: /Newton's Laws of Motion/ })).toHaveAttribute('aria-current', 'page');
    expect(sheet.getByRole('link', { name: /Newton's Laws of Motion/ })).toHaveTextContent('Current');

    // Back goes to "In this chapter".
    await userEvent.click(sheet.getByRole('button', { name: 'Back' }));
    sheet = within(await screen.findByRole('dialog', { name: 'In this chapter' }));
    expect(sheet.getByText('You are here')).toBeInTheDocument();
    expect(sheet.getByRole('button', { name: 'First law' })).toBeInTheDocument();
    expect(sheet.getByRole('link', { name: /Workbook\s*Not started/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/workbook',
    );
    expect(sheet.getByRole('link', { name: /Practice test\s*Not started/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/45/practice',
    );
  });

  it('05.2b: once scrolled, the chapter bar has the chapter and a menu button that drops the full chapter card down', async () => {
    // The chapter card has scrolled away.
    const realObserver = window.IntersectionObserver;
    window.IntersectionObserver = class {
      constructor(private readonly onChange: IntersectionObserverCallback) {}
      observe() {
        this.onChange([{ isIntersecting: false } as IntersectionObserverEntry], this as never);
      }
      disconnect() {}
    } as unknown as typeof IntersectionObserver;
    try {
      server.use(http.get(NOTES_URL, () => HttpResponse.json({ success: true, data: page([false, false]) })));
      renderWithProviders(<NotesScreen courseId={204} moduleId={45} />, { exam: advantage });

      const show = await screen.findByRole('button', { name: 'Show chapter' });
      const bar = show.parentElement!;
      expect(bar).toHaveTextContent(/^CH 05Newton's Laws of Motion$/);
      await userEvent.click(show);

      // The full card: its step tabs and Change chapter; the bar's button folds it back.
      expect(screen.getAllByRole('navigation', { name: 'Learning journey' })).toHaveLength(2);
      await userEvent.click(screen.getByRole('button', { name: 'Hide chapter' }));
      expect(screen.getAllByRole('navigation', { name: 'Learning journey' })).toHaveLength(1);

      await userEvent.click(screen.getByRole('button', { name: 'Show chapter' }));
      const changes = screen.getAllByRole('button', { name: 'Change chapter' });
      await userEvent.click(changes[changes.length - 1]!);
      expect(await screen.findByRole('dialog', { name: 'Change chapter' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Hide chapter' })).toBeNull();
    } finally {
      window.IntersectionObserver = realObserver;
    }
  });

  it('05.4: offline shows "Looks like we got unplugged" under the top bar', async () => {
    server.use(http.get(NOTES_URL, () => HttpResponse.error()));
    renderWithProviders(<NotesScreen courseId={204} moduleId={45} />, { exam: advantage });
    // The class query settles meanwhile and refetches the notes, so wait for the settled screen.
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Looks like we got unplugged' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Back to chapters' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Mark as read' })).toBeNull();
  });
});
