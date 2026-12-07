import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { examDesignFor, type ExamConfig } from '@/shared/config/exams';
import { navigationFor } from '@/shared/config/navigation';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { ProgressScreen } from './components/progress-screen';
import { dayLabel, formatMinutes, subjectTag, timeToExam, titleCase, toProgress } from './api';

// Prepzy Advantage · Progress (Figma 14.1 / 14.2).

const advantage: ExamConfig = {
  ...examDesignFor({ name: 'Prepzy Advantage', examSlice: 'prepzy-advantage', category: 'prepzy-advantage' })!,
  examId: 11,
};
const URL = `${API}/api/v4/dashboard/prepzy-advantage/11/progress`;
const PLANS = http.get(`${API}/api/v4/student/plans/active`, () =>
  HttpResponse.json({
    success: true,
    data: {
      plans: [
        {
          plan_id: 24,
          class_id: 4,
          class_name: 'CLASS 11',
          duration_months: 12,
          expiry_date: '2099-01-01',
          status: 'active',
        },
      ],
    },
  }),
);

const days = ['2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30'];
const progress = (extra: Record<string, unknown> = {}) => ({
  exam_date: null,
  has_activity: true,
  stats: { chapters_done: 25, chapter_count: 83, questions_solved: 340, accuracy: 72, study_minutes: 340 },
  subjects: [
    {
      course_id: 203,
      title: 'Concepts of Physics, Vol. 1',
      subject_name: 'PHYSICS',
      chapters_done: 7,
      chapter_count: 22,
      percent: 32,
      accuracy: 68,
    },
    {
      course_id: 210,
      title: 'Zoology',
      subject_name: 'ZOOLOGY',
      chapters_done: 0,
      chapter_count: 22,
      percent: 0,
      accuracy: null,
    },
  ],
  week: {
    days: days.map((day, i) => ({ day, minutes: [40, 60, 20, 30, 35, 25, 10][i] })),
    today_minutes: 10,
    streak: 6,
    streak_day_minutes: 15,
  },
  needs_attention: [
    {
      course_id: 203,
      module_id: 1585,
      subject_name: 'PHYSICS',
      chapter_title: 'Laws of Motion',
      accuracy: 50,
      severity: 'low_accuracy',
    },
    {
      course_id: 210,
      module_id: 2001,
      subject_name: 'ZOOLOGY',
      chapter_title: 'Digestion and Absorption',
      accuracy: 58,
      severity: 'needs_practice',
    },
  ],
  ...extra,
});

beforeEach(() => server.use(PLANS));

describe('progress helpers', () => {
  it('formats minutes, the exam countdown, day labels and subject tags', () => {
    expect(formatMinutes(0)).toBe('0m');
    expect(formatMinutes(45)).toBe('45m');
    expect(formatMinutes(340)).toBe('5h 40m');
    expect(formatMinutes(120)).toBe('2h');
    const now = new Date('2026-11-30T06:00:00Z');
    expect(timeToExam('2027-05-02', now)).toBe('about 5 months to go');
    expect(timeToExam('2026-12-10', now)).toBe('10 days to go');
    expect(timeToExam('2026-11-01', now)).toBeNull();
    expect(timeToExam(null, now)).toBeNull();
    expect(dayLabel('2026-11-25', false)).toBe('Wed');
    expect(dayLabel('2026-11-30', true)).toBe('Today');
    expect(subjectTag('PHYSICS')).toBe('PHY');
    expect(titleCase('ZOOLOGY')).toBe('Zoology');
  });

  it('maps the response, keeping a missing accuracy as null', () => {
    const mapped = toProgress(
      progress({
        stats: { chapters_done: '2', chapter_count: 9, questions_solved: 0, accuracy: null, study_minutes: '12' },
      }),
    );
    expect(mapped.stats).toEqual({
      chaptersDone: 2,
      chapterCount: 9,
      questionsSolved: 0,
      accuracy: null,
      studyMinutes: 12,
    });
    expect(mapped.books[1]!.accuracy).toBeNull();
    expect(mapped.needsAttention[0]!.severity).toBe('low_accuracy');
  });

  it('Progress is in the Prepzy Advantage sidebar', () => {
    expect(navigationFor({ category: 'prepzy-advantage' }).map((item) => item.label)).toContain('Progress');
    expect(
      navigationFor({ category: 'prepzy-advantage' })
        .find((item) => item.key === 'progress')!
        .href('prepzy-advantage'),
    ).toBe('/prepzy-advantage/progress');
  });
});

describe('ProgressScreen', () => {
  it('14.2 returning user: the numbers, subjects, this week and needs attention; the class is sent', async () => {
    let classId: string | null = null;
    server.use(
      http.get(URL, ({ request }) => {
        classId = new globalThis.URL(request.url).searchParams.get('class_id');
        return HttpResponse.json({ success: true, data: progress({ exam_date: '2099-01-01' }) });
      }),
    );
    renderWithProviders(<ProgressScreen />, { exam: advantage });

    expect(await screen.findByRole('heading', { name: 'Your this week progress in numbers' })).toBeInTheDocument();
    expect(screen.getByText(/to go/)).toBeInTheDocument();
    const numbers = screen.getByRole('region', { name: 'Your this week progress in numbers' });
    // Label then value in the DOM (the value shows on top).
    expect(numbers).toHaveTextContent('Chapters Done25 / 83');
    expect(numbers).toHaveTextContent('Questions Solved340');
    expect(numbers).toHaveTextContent('Accuracy72%');
    expect(numbers).toHaveTextContent('Study Time5h 40m');
    expect(classId).toBe('4');

    const subjects = screen.getByRole('region', { name: 'Subjects' });
    const rows = within(subjects).getAllByRole('link');
    expect(rows[0]).toHaveTextContent('PHYBased on Concepts of Physics, Vol. 17 of 22 chapters32%68% acc.');
    expect(rows[0]).toHaveAttribute('href', '/prepzy-advantage/my-books/203');
    expect(rows[1]).toHaveTextContent('— acc.');
    expect(within(subjects).getAllByRole('progressbar')[0]).toHaveAttribute('aria-valuenow', '32');

    const week = screen.getByRole('region', { name: 'This week' });
    expect(within(week).getByText('6-day streak!')).toBeInTheDocument();
    const bars = within(week).getAllByRole('listitem');
    expect(bars).toHaveLength(7);
    expect(bars.at(-1)).toHaveAccessibleName('Today: 10m');
    // Past days: focusable (hover/focus shows the time, filled dark blue); the time is in the bar.
    expect(bars[1]).toHaveAccessibleName('Wed: 1h');
    expect(bars[1]).toHaveAttribute('tabindex', '0');
    expect(bars[1]).toHaveTextContent('1h');
    expect(bars.at(-1)).not.toHaveAttribute('tabindex');
    expect(week).toHaveTextContent('Study 5 min today to keep your streak going.');

    const attention = screen.getByRole('region', { name: 'Needs attention' });
    expect(within(attention).getByText('Low accuracy')).toBeInTheDocument();
    expect(within(attention).getByText('Needs practice')).toBeInTheDocument();
    expect(within(attention).getByRole('link', { name: 'Revise Laws of Motion' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books/203/1585/notes',
    );
  });

  it('14.1 first-time user: the numbers at zero and "Nothing to show yet"', async () => {
    server.use(
      http.get(URL, () =>
        HttpResponse.json({
          success: true,
          data: progress({
            has_activity: false,
            stats: { chapters_done: 0, chapter_count: 83, questions_solved: 0, accuracy: null, study_minutes: 0 },
            needs_attention: [],
          }),
        }),
      ),
    );
    renderWithProviders(<ProgressScreen />, { exam: advantage });
    expect(await screen.findByRole('heading', { name: 'Nothing to show yet' })).toBeInTheDocument();
    const numbers = screen.getByRole('region', { name: 'Your this week progress in numbers' });
    expect(numbers).toHaveTextContent('Accuracy--');
    expect(numbers).toHaveTextContent('Study Time0m');
    expect(screen.queryByText(/to go/)).toBeNull();
    expect(screen.getByRole('link', { name: /Start your first chapter/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books',
    );
    expect(screen.queryByRole('region', { name: 'Subjects' })).toBeNull();
  });

  describe('on phones (Figma M · 14.1 / M · 14.2)', () => {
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

    it('M · 14.2: numbers, this week, needs attention as a swipe row, then subjects as cards with a ring', async () => {
      server.use(http.get(URL, () => HttpResponse.json({ success: true, data: progress() })));
      renderWithProviders(<ProgressScreen />, { exam: advantage });

      const numbers = await screen.findByRole('region', { name: 'Your this week progress in numbers' });
      expect(numbers).toHaveTextContent('Chapters Done25 / 83');

      // Card order on phones.
      const order = screen
        .getAllByRole('region')
        .map((region) => region.getAttribute('aria-labelledby'))
        .filter((id) => id?.startsWith('progress-'));
      expect(order).toEqual(['progress-title', 'progress-week', 'progress-attention', 'progress-subjects']);

      const subjects = screen.getByRole('region', { name: 'Subjects' });
      const cards = within(subjects).getAllByRole('link');
      expect(cards[0]).toHaveAttribute('href', '/prepzy-advantage/my-books/203');
      expect(cards[0]).toHaveTextContent('PHYBased on Concepts of Physics, Vol. 17 of 22 chapters68% accuracy');
      expect(
        within(cards[0]!).getByRole('img', { name: 'Based on Concepts of Physics, Vol. 1, chapters done: 32%' }),
      ).toBeInTheDocument();
      expect(cards[1]).toHaveTextContent('— accuracy');
      expect(within(subjects).queryByRole('progressbar')).toBeNull();

      const attention = screen.getByRole('region', { name: 'Needs attention' });
      expect(within(attention).getAllByRole('listitem')).toHaveLength(2);
      expect(within(attention).getByRole('link', { name: 'Revise Digestion and Absorption' })).toHaveAttribute(
        'href',
        '/prepzy-advantage/my-books/210/2001/notes',
      );
    });

    it('M · 14.1: the numbers at zero and "Nothing to show yet"', async () => {
      server.use(
        http.get(URL, () =>
          HttpResponse.json({
            success: true,
            data: progress({
              has_activity: false,
              stats: { chapters_done: 0, chapter_count: 83, questions_solved: 0, accuracy: null, study_minutes: 0 },
              needs_attention: [],
            }),
          }),
        ),
      );
      renderWithProviders(<ProgressScreen />, { exam: advantage });
      expect(await screen.findByRole('heading', { name: 'Nothing to show yet' })).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Your this week progress in numbers' })).toHaveTextContent(
        'Accuracy--',
      );
      expect(screen.queryByRole('region', { name: 'Subjects' })).toBeNull();
      expect(screen.queryByRole('region', { name: 'This week' })).toBeNull();
    });
  });

  it('a failed load shows the reason and Try again', async () => {
    server.use(
      http.get(URL, () => HttpResponse.json({ success: false, code: 'INTERNAL', message: 'Broken' }, { status: 500 })),
    );
    renderWithProviders(<ProgressScreen />, { exam: advantage });
    expect(await screen.findByText('Something went wrong', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
