import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { examDesignFor, type ExamConfig } from '@/shared/config/exams';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { navigation } from '@/test/setup';
import { basedOn, displayName, toLibrary } from './api';
import { ContinueLearningRow } from './components/continue-swipe';
import { MyBooksScreen } from './components/my-books-screen';

const advantage: ExamConfig = {
  ...examDesignFor({ name: 'Prepzy Advantage', examSlice: 'prepzy-advantage', category: 'prepzy-advantage' })!,
  examId: 11,
};
const LIBRARY_URL = `${API}/api/v4/dashboard/prepzy-advantage/11/library`;

const library = {
  class_name: 'CLASS 10',
  book_count: 3,
  subjects: [
    {
      subject_id: 3,
      subject_name: 'MATHEMATICS',
      books: [
        {
          course_id: 203,
          title: 'R D Sharma Mathematics for Class 10',
          author: null,
          image: 'https://cdn.test/rd.webp',
          chapter_count: 2,
          topic_count: 4,
        },
      ],
    },
    {
      subject_id: 5,
      subject_name: 'Physics',
      books: [
        {
          course_id: 204,
          title: 'Concepts of Physics, Vol. 1',
          author: 'H.C. Verma',
          image: null,
          chapter_count: 12,
          topic_count: 72,
        },
        {
          course_id: 205,
          title: 'Fundamentals of Physics',
          author: 'Halliday, Resnick, Walker',
          image: null,
          chapter_count: 1,
          topic_count: 1,
        },
      ],
    },
  ],
};

afterEach(() => {
  navigation.searchParams = new URLSearchParams();
});

describe('toLibrary / displayName', () => {
  it('title-cases all-caps names and drops subjects without books', () => {
    expect(displayName('MATHEMATICS')).toBe('Mathematics');
    expect(displayName('CLASS 10')).toBe('Class 10');
    expect(displayName('Physics')).toBe('Physics');
    const parsed = toLibrary({
      ...library,
      subjects: [...library.subjects, { subject_id: 9, subject_name: 'Empty', books: [] }],
    });
    expect(parsed.className).toBe('Class 10');
    expect(parsed.bookCount).toBe(3);
    expect(parsed.subjects.map((s) => s.name)).toEqual(['Mathematics', 'Physics']);
  });
});

describe('MyBooksScreen', () => {
  it("shows the study library and the first subject's books; picking a subject names it in the URL", async () => {
    server.use(http.get(LIBRARY_URL, () => HttpResponse.json({ success: true, data: library })));
    renderWithProviders(<MyBooksScreen />, { exam: advantage });

    const rail = await screen.findByRole('complementary', { name: 'Your subjects' });
    expect(within(rail).getByText('Class 10 · 3 books')).toBeInTheDocument();
    expect(within(rail).getByRole('button', { name: /Mathematics/ })).toHaveAttribute('aria-pressed', 'true');

    const page = screen.getByRole('region', { name: 'Mathematics books' });
    expect(within(page).getByRole('heading', { name: 'Mathematics', level: 1 })).toBeInTheDocument();
    expect(within(page).getByText('your Mathematics notebook')).toBeInTheDocument();
    const [book] = within(page).getAllByRole('listitem');
    // Book names read "Based on …" on every Prepzy Advantage page.
    expect(
      within(book!).getByRole('heading', { name: 'Based on R D Sharma Mathematics for Class 10' }),
    ).toBeInTheDocument();
    expect(within(book!).getByText('2 chapters')).toBeInTheDocument();
    expect(within(book!).getByText('4 topics')).toBeInTheDocument();
    expect(book!.querySelector('img[src="https://cdn.test/rd.webp"]')).not.toBeNull();
    // Start reading opens the book's chapters.
    expect(within(book!).getByRole('link', { name: /Start reading/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/203',
    );

    await userEvent.click(within(rail).getByRole('button', { name: /Physics/ }));
    expect(navigation.replace).toHaveBeenCalledWith('/prepzy-advantage/my-books?subject=5', { scroll: false });
  });

  it('opens the subject named in ?subject=, with authors when the API has them', async () => {
    navigation.searchParams = new URLSearchParams('subject=5');
    server.use(http.get(LIBRARY_URL, () => HttpResponse.json({ success: true, data: library })));
    renderWithProviders(<MyBooksScreen />, { exam: advantage });

    const page = await screen.findByRole('region', { name: 'Physics books' });
    // The count is in the desktop heading and in the phone "Physics books · 2 books" row (Figma M · 03.1).
    expect(within(page).getAllByText('2 books')).toHaveLength(2);
    expect(within(page).getByText('H.C. Verma')).toBeInTheDocument();
    expect(within(page).getByText('1 chapter')).toBeInTheDocument();
  });

  // "Continue learning" is book-wise: one entry per book (its last used chapter), titled with the book.
  const chapter = (moduleId: number, title: string, bookTitle = 'Concepts of Physics, Vol. 1', courseId = 204) => ({
    module_id: moduleId,
    chapter_title: title,
    course_id: courseId,
    book_title: bookTitle,
    image: 'https://cdn.test/hcv.webp',
    opened_at: '2026-11-26T10:00:00Z',
  });
  const withContinue = (chapters: ReturnType<typeof chapter>[]) => ({
    ...library,
    subjects: library.subjects.map((subject) => ({ ...subject, continue: subject.subject_id === 5 ? chapters : [] })),
  });

  it('03.1: no "Continue learning" before the student opens a chapter', async () => {
    server.use(http.get(LIBRARY_URL, () => HttpResponse.json({ success: true, data: withContinue([]) })));
    renderWithProviders(<MyBooksScreen />, { exam: advantage });
    await screen.findByRole('region', { name: 'Mathematics books' });
    expect(screen.queryByRole('heading', { name: 'Continue learning' })).toBeNull();
    // Phones (Figma M · 03.1): the "My books" title and a "Mathematics books" row over the grid.
    expect(screen.getByRole('heading', { name: 'My books' })).toBeInTheDocument();
    expect(screen.getByText('Class 10 · 3 books in your library')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Mathematics books' })).toBeInTheDocument();
  });

  /** The md+ "Continue learning" (the phone one is the swipe cards, Figma M · 03.2). */
  const desktopContinue = async () =>
    (await screen.findAllByRole('heading', { name: 'Continue learning' })).find((h) => h.id === 'continue-learning')!;
  const phoneContinue = () =>
    screen
      .getAllByRole('heading', { name: 'Continue learning' })
      .find((h) => h.id === 'books-continue-phone')!
      .closest('section')!;

  it('03.2: one recently used book is a single wide card, titled with the book', async () => {
    navigation.searchParams = new URLSearchParams('subject=5');
    server.use(
      http.get(LIBRARY_URL, () =>
        HttpResponse.json({ success: true, data: withContinue([chapter(41, 'Unit and measurements')]) }),
      ),
    );
    renderWithProviders(<MyBooksScreen />, { exam: advantage });

    // md+ layout (the phone swipe cards are checked below).
    const section = (await desktopContinue()).closest('section')!;
    expect(within(section).getByText('Last opened')).toBeInTheDocument();
    expect(within(section).getByRole('heading', { name: 'Based on Concepts of Physics, Vol. 1' })).toBeInTheDocument();
    expect(within(section).queryByText('Unit and measurements')).toBeNull();
    expect(within(section).getByText('Physics')).toBeInTheDocument();
    expect(within(section).getByText('Class 10')).toBeInTheDocument();
    expect(within(section).getByRole('link', { name: /Continue Learning/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204?chapter=41',
    );
    expect(within(section).queryAllByRole('listitem')).toHaveLength(0);
    // Phones (Figma M · 03.2): the library banner instead of the "My books" title, and one swipe card.
    expect(screen.queryByRole('heading', { name: 'My books' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'All Physics books' })).toBeInTheDocument();
    expect(within(phoneContinue()).getAllByRole('listitem')).toHaveLength(1);
  });

  it('03.3: several books are a featured card (the latest) and rows for the others', async () => {
    navigation.searchParams = new URLSearchParams('subject=5');
    server.use(
      http.get(LIBRARY_URL, () =>
        HttpResponse.json({
          success: true,
          data: withContinue([
            chapter(41, 'Unit and measurements'),
            chapter(42, 'Electrostatics', 'Concepts of Physics, Vol. 2', 205),
            chapter(43, 'Motion in a Straight Line', 'DC Pandey Mechanics', 206),
          ]),
        }),
      ),
    );
    renderWithProviders(<MyBooksScreen />, { exam: advantage });

    // md+ layout (the phone swipe cards are checked below).
    const section = (await desktopContinue()).closest('section')!;
    expect(within(section).getAllByText('Last opened')).toHaveLength(1);
    expect(within(section).getByRole('heading', { name: 'Based on Concepts of Physics, Vol. 1' })).toBeInTheDocument();
    const rows = within(section).getAllByRole('listitem');
    expect(rows.map((row) => within(row).getByRole('heading').textContent)).toEqual([
      'Based on Concepts of Physics, Vol. 2',
      'Based on DC Pandey Mechanics',
    ]);
    // Still opens the book at its last used chapter.
    expect(within(rows[0]!).getByRole('link', { name: 'Continue Based on Concepts of Physics, Vol. 2' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/205?chapter=42',
    );
    // Phones (Figma M · 03.2): every book as an equal swipe card, "Last opened" on the first.
    const cards = within(phoneContinue()).getAllByRole('listitem');
    expect(cards.map((card) => within(card).getByRole('heading').textContent)).toEqual([
      'Based on Concepts of Physics, Vol. 1',
      'Based on Concepts of Physics, Vol. 2',
      'Based on DC Pandey Mechanics',
    ]);
    expect(within(cards[0]!).getByText('Last opened')).toBeInTheDocument();
  });

  it('explains an empty library', async () => {
    server.use(
      http.get(LIBRARY_URL, () =>
        HttpResponse.json({ success: true, data: { class_name: '', book_count: 0, subjects: [] } }),
      ),
    );
    renderWithProviders(<MyBooksScreen />, { exam: advantage });
    expect(await screen.findByText(/Your books will appear here/)).toBeInTheDocument();
  });
});

describe('basedOn', () => {
  it('shows a book as "Based on <name>", once', () => {
    expect(basedOn('HC Verma 11')).toBe('Based on HC Verma 11');
    expect(basedOn('  HC Verma 11 ')).toBe('Based on HC Verma 11');
    expect(basedOn('Based on HC Verma 11')).toBe('Based on HC Verma 11');
    expect(basedOn('')).toBe('');
  });
});

describe('ContinueLearningRow (dashboard, Figma Web + Responsive M · 02.2 Variant B)', () => {
  // One entry per book (its last used chapter); the card shows the book.
  const chapter = (module_id: number, book_title: string, course_id: number, opened_at: string) => ({
    module_id,
    chapter_title: `Chapter ${module_id}`,
    course_id,
    book_title,
    image: null,
    opened_at,
  });

  it('shows the recently used books of every subject, newest first, each opening its last used chapter', async () => {
    server.use(
      http.get(LIBRARY_URL, () =>
        HttpResponse.json({
          success: true,
          data: {
            ...library,
            subjects: [
              { ...library.subjects[0], continue: [chapter(11, 'R D Sharma', 203, '2026-11-28T10:00:00Z')] },
              { ...library.subjects[1], continue: [chapter(45, 'HC Verma 11', 204, '2026-11-30T10:00:00Z')] },
            ],
          },
        }),
      ),
    );
    renderWithProviders(<ContinueLearningRow />, { exam: advantage });
    const section = await screen.findByRole('region', { name: 'Continue learning' });
    // Phones: the swipe cards (the md+ featured layout is checked below).
    const phone = section.querySelector<HTMLElement>('.md\\:hidden')!;
    const cards = within(phone).getAllByRole('listitem');
    expect(cards.map((card) => within(card).getByRole('heading').textContent)).toEqual([
      'Based on HC Verma 11',
      'Based on R D Sharma',
    ]);
    // "Last opened" is the newest one; tags name its subject and the class.
    expect(within(cards[0]!).getByText('Last opened')).toBeInTheDocument();
    expect(within(cards[0]!).getByText('Physics')).toBeInTheDocument();
    expect(within(cards[0]!).getByText('Class 10')).toBeInTheDocument();
    expect(within(cards[1]!).queryByText('Last opened')).toBeNull();
    expect(within(cards[0]!).getByRole('link', { name: /Continue Learning/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204?chapter=45',
    );
  });

  it.each([
    ['one book: the wide card alone', 1, []],
    ['two books: the latest big, the other as a row beside it', 2, ['Based on R D Sharma']],
    ['three or more: the latest big, the next two as rows', 4, ['Based on R D Sharma', 'Based on RS Aggarwal']],
  ])('md+ %s', async (_, count, rows) => {
    const opened = [
      chapter(45, 'HC Verma 11', 204, '2026-11-30T10:00:00Z'),
      chapter(11, 'R D Sharma', 203, '2026-11-29T10:00:00Z'),
      chapter(12, 'RS Aggarwal', 209, '2026-11-28T10:00:00Z'),
      chapter(13, 'NCERT Exemplar', 210, '2026-11-27T10:00:00Z'),
    ].slice(0, count);
    server.use(
      http.get(LIBRARY_URL, () =>
        HttpResponse.json({
          success: true,
          data: {
            ...library,
            subjects: [
              { ...library.subjects[0], continue: opened.filter((c) => c.course_id !== 204) },
              { ...library.subjects[1], continue: opened.filter((c) => c.course_id === 204) },
            ],
          },
        }),
      ),
    );
    renderWithProviders(<ContinueLearningRow />, { exam: advantage });
    const section = await screen.findByRole('region', { name: 'Continue learning' });
    const wide = section.querySelector<HTMLElement>('.md\\:block')!;
    // The latest is the big card with the full button and "Last opened".
    expect(within(wide).getByText('Last opened')).toBeInTheDocument();
    expect(within(wide).getByRole('link', { name: /^Continue Learning/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204?chapter=45',
    );
    // The others are rows (newest first), each its subject's tag and an arrow link.
    const listed = within(wide).queryAllByRole('listitem');
    expect(listed.map((row) => within(row).getByRole('heading').textContent)).toEqual(rows);
    for (const row of listed) {
      expect(within(row).getByText(/^mathematics$/i)).toBeInTheDocument();
      expect(within(row).getByRole('link', { name: /^Continue / })).toBeInTheDocument();
    }
  });

  it('is hidden until a chapter was opened', async () => {
    server.use(http.get(LIBRARY_URL, () => HttpResponse.json({ success: true, data: library })));
    const { container } = renderWithProviders(<ContinueLearningRow />, { exam: advantage });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(container).toBeEmptyDOMElement();
  });
});
