import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { examDesignFor, type ExamConfig } from '@/shared/config/exams';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { navigation } from '@/test/setup';
import { toBookDetail } from './api';
import { ChaptersScreen } from './components/chapters-screen';

const advantage: ExamConfig = {
  ...examDesignFor({ name: 'Prepzy Advantage', examSlice: 'prepzy-advantage', category: 'prepzy-advantage' })!,
  examId: 11,
};
const BOOK_URL = `${API}/api/v4/dashboard/prepzy-advantage/11/books/204`;

const steps = (notes: string, workbook = 'not_started', practice_test = 'not_started') => ({
  notes,
  workbook,
  practice_test,
});
const chapter = (n: number, title: string, status: string, s = steps('not_started')) => ({
  module_id: 40 + n,
  number: n,
  title,
  topic_count: 3,
  status,
  steps: s,
});
const book = (chapters: unknown[]) => ({
  course_id: 204,
  title: 'Concepts of Physics, Vol. 1',
  author: 'H.C. Verma',
  image: 'https://cdn.test/hcv.webp',
  subject_id: 5,
  subject_name: 'PHYSICS',
  class_name: 'CLASS 11',
  chapters,
});

afterEach(() => {
  navigation.searchParams = new URLSearchParams();
});

describe('toBookDetail', () => {
  it('maps chapters and their journey steps, defaulting unknown statuses', () => {
    const detail = toBookDetail(
      book([chapter(1, 'Intro', 'weird', { notes: 'completed' } as never), { module_id: 0, title: 'bad' }]),
      204,
    );
    expect(detail.subjectName).toBe('Physics');
    expect(detail.chapters).toEqual([
      {
        moduleId: 41,
        number: 1,
        title: 'Intro',
        status: 'not_started',
        steps: { notes: 'completed', workbook: 'not_started', practiceTest: 'not_started' },
      },
    ]);
  });
});

describe('ChaptersScreen', () => {
  it('04.1 first-time user: book header, breadcrumbs and every chapter not started, all closed', async () => {
    server.use(
      http.get(BOOK_URL, () =>
        HttpResponse.json({
          success: true,
          data: book([
            chapter(1, 'Introduction to Physics', 'not_started'),
            chapter(2, 'Rest and Motion: Kinematics', 'not_started'),
          ]),
        }),
      ),
    );
    renderWithProviders(<ChaptersScreen courseId={204} />, { exam: advantage });

    expect(
      await screen.findByRole('heading', { name: 'Based on Concepts of Physics, Vol. 1', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('H.C. Verma')).toBeInTheDocument();
    expect(screen.getByText('chapters done', { exact: false })).toHaveTextContent('0/2 chapters done');
    // Items of the whole book: 2 chapters x Notes, Workbook, Practice test.
    expect(screen.getByText('0 items in progress · 6 items left')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Book items completed' })).toHaveAttribute('aria-valuenow', '0');

    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(crumbs).toHaveTextContent('Based on Concepts of Physics, Vol. 1');
    expect(within(crumbs).getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/dashboard',
    );
    expect(within(crumbs).getByRole('link', { name: 'Physics' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books?subject=5',
    );

    const rows = screen.getAllByRole('button', { expanded: false });
    expect(rows.map((row) => row.textContent)).toEqual([
      '01Introduction to PhysicsNot started',
      '02Rest and Motion: KinematicsNot started',
    ]);
    expect(screen.queryByText('You are here')).toBeNull();

    // Opening a chapter shows its journey; the first step is where the student is.
    await userEvent.click(rows[1]!);
    expect(screen.getByRole('button', { name: /Rest and Motion/, expanded: true })).toBeInTheDocument();
    expect(screen.getByText('You are here')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start Notes' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/42/notes',
    );
  });

  it('04.2 returning user: completed and in-progress chapters, the one in progress opened at its current step', async () => {
    server.use(
      http.get(BOOK_URL, () =>
        HttpResponse.json({
          success: true,
          data: book([
            chapter(1, 'Introduction to Physics', 'completed', steps('completed', 'completed', 'completed')),
            chapter(4, "Newton's Laws of Motion", 'in_progress', steps('completed', 'in_progress')),
            chapter(5, 'Friction', 'not_started'),
          ]),
        }),
      ),
    );
    renderWithProviders(<ChaptersScreen courseId={204} />, { exam: advantage });

    const open = await screen.findByRole('button', { name: /Newton's Laws of Motion/, expanded: true });
    expect(open).toHaveTextContent('In progress');
    expect(screen.getByRole('button', { name: /Introduction to Physics/ })).toHaveTextContent('Completed');
    expect(screen.getByText('chapters done', { exact: false })).toHaveTextContent('1/3 chapters done');
    // 9 items: 4 done (chapter 1's three + Notes), the Workbook in progress, 5 not done yet (it included).
    expect(screen.getByText('1 item in progress · 5 items left')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Book items completed' })).toHaveAttribute('aria-valuenow', '44');

    const journey = document.getElementById(open.getAttribute('aria-controls')!)!;
    const items = within(journey).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('NotesCompleted');
    expect(items[1]).toHaveTextContent('WorkbookYou are here');
    expect(items[2]).toHaveTextContent('Practice testNot Started');
    // Any step can be opened, in any order.
    expect(within(items[0]!).getByRole('link')).toHaveAttribute('href', '/prepzy-advantage/my-books/204/44/notes');
    expect(within(items[2]!).getByRole('link')).toHaveAttribute('href', '/prepzy-advantage/my-books/204/44/practice');
    // The current step is the workbook (Figma 06).
    expect(within(journey).getByRole('link', { name: 'Continue Workbook' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/44/workbook',
    );

    await userEvent.click(open);
    expect(screen.queryByText('You are here')).toBeNull();
  });

  it('opens the chapter named in ?chapter=', async () => {
    navigation.searchParams = new URLSearchParams('chapter=45');
    server.use(
      http.get(BOOK_URL, () =>
        HttpResponse.json({
          success: true,
          data: book([
            chapter(1, 'Introduction to Physics', 'in_progress', steps('in_progress')),
            chapter(5, 'Friction', 'not_started'),
          ]),
        }),
      ),
    );
    renderWithProviders(<ChaptersScreen courseId={204} />, { exam: advantage });
    expect(await screen.findByRole('button', { name: /Friction/, expanded: true })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Introduction to Physics/ })).toHaveAttribute('aria-expanded', 'false');
  });

  it('explains a book that is not in the library', async () => {
    server.use(
      http.get(BOOK_URL, () =>
        HttpResponse.json(
          { success: false, code: 'BOOK_NOT_FOUND', message: 'This book is not in your library.' },
          { status: 404 },
        ),
      ),
    );
    renderWithProviders(<ChaptersScreen courseId={204} />, { exam: advantage });
    expect(await screen.findByText('This book is not in your library.')).toBeInTheDocument();
  });
});

describe('ChaptersScreen on phones (Figma Web + Responsive M · 04)', () => {
  const realMatchMedia = window.matchMedia;
  beforeEach(() => {
    // A phone-width screen.
    window.matchMedia = ((query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => {
    window.matchMedia = realMatchMedia;
  });

  it('04.1 first visit: the top bar, "Start here" on the first chapter; an opened chapter starts with Notes, every step opens', async () => {
    navigation.searchParams = new URLSearchParams('chapter=42');
    server.use(
      http.get(BOOK_URL, () =>
        HttpResponse.json({
          success: true,
          data: book([
            chapter(1, 'Introduction to Physics', 'not_started'),
            chapter(2, 'Rest and Motion: Kinematics', 'not_started'),
          ]),
        }),
      ),
    );
    renderWithProviders(<ChaptersScreen courseId={204} />, { exam: advantage });

    expect(await screen.findByRole('heading', { name: 'Chapters' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to My Books' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books?subject=5',
    );
    expect(screen.getByText('Physics · H.C. Verma')).toBeInTheDocument();
    expect(screen.getByText('Not started yet')).toBeInTheDocument();
    // No desktop breadcrumbs on phones.
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();

    const [first, second] = screen
      .getAllByRole('listitem')
      .filter((item) => item.querySelector('button[aria-expanded]'));
    // The chip is on the first chapter's row only (the opened chapter's journey says "Start here" by Notes).
    expect(within(first!).getByRole('button')).toHaveTextContent('Start here');
    const toggle = within(second!).getByRole('button', { expanded: true });
    expect(toggle).toHaveTextContent('Rest and Motion: Kinematics');
    expect(toggle).not.toHaveTextContent('Start here');
    // No locks: any step opens, in any order (user decision 2026-12-02).
    expect(within(second!).queryByLabelText('Locked')).toBeNull();
    expect(within(second!).getByRole('link', { name: /Workbook\s*Not started/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/42/workbook',
    );
    expect(within(second!).getByRole('link', { name: /Practice test\s*Not started/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/42/practice',
    );
    expect(within(second!).getByRole('link', { name: /Start with Notes/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/42/notes',
    );
  });

  it('04.2 returning: chips per status; the chapter in progress is open on "You are here"', async () => {
    server.use(
      http.get(BOOK_URL, () =>
        HttpResponse.json({
          success: true,
          data: book([
            chapter(1, 'Introduction to Physics', 'completed', steps('completed', 'completed', 'completed')),
            chapter(2, "Newton's Laws of Motion", 'in_progress', steps('completed', 'in_progress')),
          ]),
        }),
      ),
    );
    renderWithProviders(<ChaptersScreen courseId={204} />, { exam: advantage });

    // 6 items: 4 done, the Workbook in progress; it and the Practice test are left.
    expect(await screen.findByText('1 item in progress · 2 items left')).toBeInTheDocument();
    const rows = screen.getAllByRole('listitem').filter((item) => item.querySelector('button[aria-expanded]'));
    expect(rows[0]).toHaveTextContent('Completed');
    expect(within(rows[1]!).getByRole('button', { expanded: true })).toHaveTextContent('In progress');
    expect(within(rows[1]!).getByText('You are here')).toBeInTheDocument();
    expect(within(rows[1]!).getByRole('link', { name: /Continue Workbook/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/204/42/workbook',
    );
    await userEvent.click(within(rows[1]!).getByRole('button', { expanded: true }));
    expect(within(rows[1]!).queryByText('You are here')).toBeNull();
  });
});
