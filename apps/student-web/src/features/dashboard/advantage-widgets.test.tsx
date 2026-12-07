import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { usePlanSelection } from '@/features/auth/hooks';
import { examDesignFor, type ExamConfig } from '@/shared/config/exams';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { AdvantageAllSubjects, AdvantageSubjects, AdvantageWelcome, animatedArtFor } from './advantage-widgets';

const advantage: ExamConfig = {
  ...examDesignFor({ name: 'Prepzy Advantage', examSlice: 'prepzy-advantage', category: 'prepzy-advantage' })!,
  examId: 11,
};
const SUBJECTS_URL = `${API}/api/v4/dashboard/prepzy-advantage/11/subjects`;

describe('AdvantageWelcome', () => {
  it('greets the student by name', async () => {
    server.use(
      http.get(`${API}/api/v4/student/account`, () =>
        HttpResponse.json({ success: true, data: { account_id: 1, first_name: 'Varshika', last_name: 'Ranga' } }),
      ),
    );
    renderWithProviders(<AdvantageWelcome />, { exam: advantage });
    expect(await screen.findByRole('heading', { name: 'Varshika Ranga!' })).toBeInTheDocument();
    expect(screen.getByText('Welcome')).toBeInTheDocument();
    expect(screen.getByText(/Explore your favourite reference books/)).toBeInTheDocument();
  });
});

describe('AdvantageSubjects', () => {
  it('lists subjects with books and chapters; Figma art for its subjects, the subject art otherwise', async () => {
    server.use(
      http.get(SUBJECTS_URL, () =>
        HttpResponse.json({
          success: true,
          data: {
            subjects: [
              { subject_id: 3, subject_name: 'MATHEMATICS', book_count: 1, chapter_count: 1 },
              { subject_id: 5, subject_name: 'Physics', book_count: '2', chapter_count: 28 },
            ],
          },
        }),
      ),
    );
    renderWithProviders(<AdvantageSubjects />, { exam: advantage });

    const section = await screen.findByRole('region', { name: 'Your subjects' });
    const [maths, physics] = within(section).getAllByRole('listitem');
    // Each card opens My Books on its subject; all-caps names read in title case.
    expect(within(maths!).getByRole('link', { name: /Mathematics/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books?subject=3',
    );
    expect(within(maths!).getByText('1 Book · 1 Chapter')).toBeInTheDocument();
    expect(maths!.querySelector('img')).toHaveAttribute('src', '/illustrations/subjects/board-maths.svg');
    expect(within(physics!).getByText('2 Books · 28 Chapters')).toBeInTheDocument();
    expect(physics!.querySelector('img')).toHaveAttribute('src', '/illustrations/prepzy-advantage/subject-physics.svg');
  });

  it('asks for the subjects of the class picked in the class switcher (Class 10 and Class 11 differ)', async () => {
    const plan = (plan_id: number, class_id: number, class_name: string) => ({
      plan_id,
      class_id,
      class_name,
      duration_months: 12,
      expiry_date: '2099-01-01',
      status: 'active',
    });
    const asked: (string | null)[] = [];
    server.use(
      http.get(`${API}/api/v4/student/plans/active`, () =>
        HttpResponse.json({ success: true, data: { plans: [plan(24, 2, 'CLASS 10'), plan(25, 3, 'CLASS 11')] } }),
      ),
      http.get(SUBJECTS_URL, ({ request }) => {
        const classId = new URL(request.url).searchParams.get('class_id');
        asked.push(classId);
        const name = classId === '3' ? 'Physics' : 'MATHEMATICS';
        return HttpResponse.json({
          success: true,
          data: { subjects: [{ subject_id: Number(classId), subject_name: name, book_count: 1, chapter_count: 1 }] },
        });
      }),
    );

    // No class picked yet: the first active plan (Class 10). Only one request, made once the plan is known.
    usePlanSelection.setState({ planId: null });
    const first = renderWithProviders(<AdvantageSubjects />, { exam: advantage });
    expect(await screen.findByRole('link', { name: /Mathematics/ })).toBeInTheDocument();
    expect(asked).toEqual(['2']);
    first.unmount();

    // Class 11 picked in the switcher: its own subjects.
    usePlanSelection.setState({ planId: 25 });
    renderWithProviders(<AdvantageSubjects />, { exam: advantage });
    expect(await screen.findByRole('link', { name: /Physics/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Mathematics/ })).toBeNull();
    expect(asked).toEqual(['2', '3']);
    usePlanSelection.setState({ planId: null });
  });

  it('renders nothing without subjects (no plan, or no active books yet)', async () => {
    server.use(http.get(SUBJECTS_URL, () => HttpResponse.json({ success: true, data: { subjects: [] } })));
    const { container } = renderWithProviders(<AdvantageSubjects />, { exam: advantage });
    await waitFor(() => expect(container.querySelector('[aria-label="Loading subjects"]')).toBeNull());
    expect(screen.queryByRole('region', { name: 'Your subjects' })).toBeNull();
  });
});

describe('Animated subject art', () => {
  it("knows which subjects have it, whatever the name's case or class prefix", () => {
    expect(animatedArtFor('PHYSICS')).toBe('physics');
    expect(animatedArtFor('XI - Chemistry')).toBe('chemistry');
    expect(animatedArtFor('Maths')).toBe('mathematics');
    expect(animatedArtFor('SOCIAL  SCIENCE')).toBe('social-science');
    expect(animatedArtFor('Biology')).toBe('biology');
    expect(animatedArtFor('Zoology')).toBe('zoology');
    expect(animatedArtFor('Botany')).toBe('botany');
    // Science uses Chemistry's art; Social Science keeps its own.
    expect(animatedArtFor('SCIENCE')).toBe('chemistry');
    expect(animatedArtFor('X - Science')).toBe('chemistry');
    expect(animatedArtFor('Social Science')).toBe('social-science');
    expect(animatedArtFor('English')).toBeNull();
  });

  it('inlines the animated art over the still panel; other subjects keep the still art', async () => {
    const asked: string[] = [];
    server.use(
      http.get(SUBJECTS_URL, () =>
        HttpResponse.json({
          success: true,
          data: {
            subjects: [
              { subject_id: 5, subject_name: 'PHYSICS', book_count: 2, chapter_count: 28 },
              { subject_id: 9, subject_name: 'ENGLISH', book_count: 1, chapter_count: 10 },
            ],
          },
        }),
      ),
      http.get('*/illustrations/prepzy-advantage/subjects/:file', ({ params }) => {
        asked.push(String(params.file));
        return new HttpResponse(
          '<div style="position: absolute; inset: 0"><svg data-testid="physics-art" viewBox="0 0 340 104"></svg></div>',
          {
            headers: { 'Content-Type': 'text/html' },
          },
        );
      }),
    );
    renderWithProviders(<AdvantageSubjects />, { exam: advantage });

    const section = await screen.findByRole('region', { name: 'Your subjects' });
    const [physics, english] = within(section).getAllByRole('listitem');
    expect(await within(physics!).findByTestId('physics-art')).toBeInTheDocument();
    // The still panel stays underneath while the art loads.
    expect(physics!.querySelector('img')).toHaveAttribute('src', '/illustrations/prepzy-advantage/subject-physics.svg');
    expect(english!.querySelector('svg')).toBeNull();
    expect(asked).toEqual(['physics.html']);
  });
});

describe('Phones: See all and All subjects (Figma Web + Responsive M · 01.1 / 01.2)', () => {
  const twoSubjects = http.get(SUBJECTS_URL, () =>
    HttpResponse.json({
      success: true,
      data: {
        subjects: [
          { subject_id: 16, subject_name: 'ZOOLOGY', book_count: 2, chapter_count: 12 },
          { subject_id: 15, subject_name: 'BOTANY', book_count: 3, chapter_count: 14 },
        ],
      },
    }),
  );

  it('the dashboard row links "See all" to the All subjects page', async () => {
    server.use(twoSubjects);
    renderWithProviders(<AdvantageSubjects />, { exam: advantage });
    expect(await screen.findByRole('link', { name: 'See all' })).toHaveAttribute('href', '/prepzy-advantage/subjects');
  });

  it('All subjects: back to the dashboard, the counts and every subject opening My Books', async () => {
    server.use(twoSubjects);
    renderWithProviders(<AdvantageAllSubjects />, { exam: advantage });
    expect(await screen.findByText('2 subjects · 5 books')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'All subjects' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute(
      'href',
      '/prepzy-advantage/dashboard',
    );
    const cards = screen.getAllByRole('listitem');
    expect(within(cards[0]!).getByRole('link', { name: /Zoology/ })).toHaveAttribute(
      'href',
      '/prepzy-advantage/my-books?subject=16',
    );
    expect(within(cards[1]!).getByText('3 Books · 14 Chapters')).toBeInTheDocument();
  });
});
