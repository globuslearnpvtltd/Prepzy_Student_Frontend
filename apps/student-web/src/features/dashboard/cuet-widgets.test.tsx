import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { catalogExams } from '@/shared/config/exams';
import { routes } from '@/shared/config/routes';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { CuetAllSubjects, CuetAskSocrates, CuetDpps, CuetPhoneDpps, CuetSubjects, cuetSubject } from './cuet-widgets';
import { Dashboard } from './dashboard';

const cuet = catalogExams([{ examId: 13, name: 'CUET-UG', examSlice: 'cuet-ug', category: 'competitive' }])[0]!;

const plan = http.get(`${API}/api/v4/student/plans/active`, () =>
  HttpResponse.json({
    success: true,
    data: {
      plans: [{ plan_id: 1, class_id: 30, class_name: 'SCIENCE TECHNICAL', duration_months: 12, status: 'active' }],
    },
  }),
);

const subjects = (rows: unknown[]) =>
  http.get(`${API}/api/v4/dashboard/competitive/13/subject-progress`, ({ request }) =>
    new URL(request.url).searchParams.get('class_id') === '30'
      ? HttpResponse.json({ success: true, data: rows })
      : HttpResponse.json({ success: false, message: 'class_id required' }, { status: 400 }),
  );

const dpps = (rows: unknown[]) =>
  http.get(`${API}/api/v4/assessments/competitive/13/dpp/day`, () => HttpResponse.json({ success: true, data: rows }));

const dpp = (id: number, subject: string, extra: Record<string, unknown> = {}) => ({
  dpp_id: id,
  subject_id: id,
  subject_name: subject,
  chapter_title: `${subject} chapter`,
  question_count: 8,
  attempt: null,
  attempted_questions: 0,
  correct_answers: null,
  ...extra,
});

describe('CUET dashboard', () => {
  it('maps subject names to their art', () => {
    expect(cuetSubject('ENGLISH')).toBe('english');
    expect(cuetSubject('General Aptitude')).toBe('gat');
    expect(cuetSubject('Mathematics')).toBe('maths');
    expect(cuetSubject('Business Studies')).toBe('business-studies');
    expect(cuetSubject('Yoga')).toBeNull();
  });

  it('uses the CUET layout: the university welcome (NEET’s card on phones, the lamp card from lg), not the doctor', async () => {
    server.use(plan, subjects([]), dpps([]));
    renderWithProviders(<Dashboard />, { exam: cuet });
    expect(await screen.findByText('Stay consistent. Your dream university is waiting for you.')).toBeInTheDocument();
    expect(screen.getByText('Stay consistent — your dream university is waiting for you.')).toBeInTheDocument();
    expect(screen.queryByTestId('doctor')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument();
  });

  it('subject cards: progress or "Not started", art by subject, half-width cards for a short last row', async () => {
    server.use(
      plan,
      subjects([
        {
          subject_id: 1,
          subject_name: 'English',
          completed_chapters: 2,
          total_chapters: 6,
          progress_percentage: 33,
          course_ids: '[5]',
        },
        { subject_id: 2, subject_name: 'General Aptitude', total_chapters: 6, course_ids: '[6]' },
        { subject_id: 3, subject_name: 'Physics', course_ids: '[7]' },
        { subject_id: 4, subject_name: 'Yoga', course_ids: null },
      ]),
    );
    renderWithProviders(<CuetSubjects />, { exam: cuet });
    expect(await screen.findByText('Science Technical · 4 subjects')).toBeInTheDocument();

    const english = screen.getByRole('link', { name: /English/ });
    expect(english).toHaveAttribute('href', '/cuet-ug/learn/5');
    expect(english).toHaveTextContent('2 of 6 chapters');
    expect(english.querySelector('img')).toHaveAttribute('src', '/illustrations/cuet/subjects/english.svg');
    expect(english.querySelector('source')).toHaveAttribute('srcset', '/illustrations/cuet/subjects/english.svg#still');
    expect(screen.getByRole('link', { name: /GAT/ })).toHaveTextContent('Not started');
    expect(screen.getByRole('link', { name: 'See all' })).toHaveAttribute('href', '/cuet-ug/subjects');

    // No course: a card without a link; no CUET art: the plain panel.
    const yoga = screen.getByText('Yoga').closest('li')!;
    expect(within(yoga).queryByRole('link')).not.toBeInTheDocument();
    expect(yoga.querySelector('img')).toBeNull();

    // 4 = 3 + 1: the last four take half the row.
    const cards = screen.getAllByRole('listitem');
    expect(cards.map((card) => card.classList.contains('xl:col-span-3'))).toEqual(Array(4).fill(true));
  });

  it('today’s DPPs: a paused paper to resume, done papers with their score', async () => {
    server.use(
      plan,
      dpps([
        dpp(10, 'English', { attempt: { status: 'in_progress', attempt_id: 40 }, attempted_questions: 5 }),
        dpp(11, 'GAT', {
          attempt: { status: 'submitted', attempt_id: 41 },
          attempted_questions: 8,
          correct_answers: 5,
        }),
        dpp(12, 'Physics'),
      ]),
    );
    renderWithProviders(<CuetDpps />, { exam: cuet });
    expect(await screen.findByRole('heading', { name: 'Today’s 3 DPPs' })).toBeInTheDocument();
    expect(screen.getByText('You stopped at Q 6 in English.')).toBeInTheDocument();
    expect(screen.getByText('1 / 3 done')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Resume English DPP' })).toHaveAttribute('href', '/cuet-ug/tests/dpp/10');

    const note = screen.getByRole('list', { name: "Today's subjects" });
    expect(within(note).getByRole('link', { name: /English.*Paused · Q 6 of 8/ })).toHaveAttribute(
      'href',
      '/cuet-ug/tests/dpp/10',
    );
    const gat = within(note).getByRole('link', { name: /GAT/ });
    expect(gat).toHaveAttribute('href', '/cuet-ug/tests/dpp/result/41');
    expect(gat).toHaveTextContent('5/8');
    expect(within(note).getByRole('link', { name: /Physics.*Physics chapter/ })).toHaveAttribute(
      'href',
      '/cuet-ug/tests/dpp/12',
    );
  });

  it('today’s DPPs: none started opens the DPPs page; all done shows the results; none today keeps an empty card', async () => {
    server.use(plan, dpps([dpp(12, 'Physics')]));
    const first = renderWithProviders(<CuetDpps />, { exam: cuet });
    expect(await screen.findByText('Pick any subject on your note.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Today’s 1 DPP' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open today’s DPPs' })).toHaveAttribute('href', '/cuet-ug/daily-practice');
    first.unmount();

    server.use(dpps([dpp(12, 'Physics', { attempt: { status: 'submitted', attempt_id: 7 }, correct_answers: 7 })]));
    const second = renderWithProviders(<CuetDpps />, { exam: cuet });
    expect(await screen.findByText('All done for today!')).toBeInTheDocument();
    expect(screen.getByText('All 1 done. New DPPs tomorrow.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See today’s results' })).toHaveAttribute(
      'href',
      '/cuet-ug/daily-practice',
    );
    second.unmount();

    server.use(dpps([]));
    renderWithProviders(<CuetDpps />, { exam: cuet });
    expect(await screen.findByRole('heading', { name: 'Today’s DPPs' })).toBeInTheDocument();
    expect(screen.getByText('Nothing on your note yet')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('phones: today’s badges to swipe and the way into the DPPs page, also when none are out yet', async () => {
    server.use(plan, dpps([dpp(10, 'English'), dpp(11, 'General Aptitude')]));
    const first = renderWithProviders(<CuetPhoneDpps />, { exam: cuet });
    expect(await screen.findByRole('heading', { name: 'Today’s 2 DPPs' })).toBeInTheDocument();
    expect(screen.getByText(/Qs · no timer/)).toHaveTextContent('8 Qs · no timer');
    const badges = screen.getByRole('list', { name: "Today's subjects" });
    expect(
      within(badges)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['EnEnglish', '?GAT']);
    expect(screen.getByRole('link', { name: 'Open DPPs' })).toHaveAttribute('href', '/cuet-ug/daily-practice');
    first.unmount();

    server.use(dpps([]));
    renderWithProviders(<CuetPhoneDpps />, { exam: cuet });
    expect(await screen.findByText('Today’s DPPs aren’t out yet. Check back soon.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See past DPPs' })).toHaveAttribute('href', '/cuet-ug/daily-practice');
  });

  it('every subject’s card on the See all page, with a way back to the dashboard', async () => {
    server.use(
      plan,
      subjects([
        { subject_id: 1, subject_name: 'English', course_ids: '[5]' },
        { subject_id: 2, subject_name: 'Hindi', course_ids: '[6]' },
      ]),
    );
    renderWithProviders(<CuetAllSubjects />, { exam: cuet });
    expect(screen.getByRole('heading', { name: 'Your subjects' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute('href', '/cuet-ug/dashboard');
    expect(await screen.findByRole('link', { name: /Hindi/ })).toHaveAttribute('href', '/cuet-ug/learn/6');
    expect(screen.getByRole('link', { name: /English/ })).toHaveTextContent('Not started');
  });

  it('Ask Socrates opens the doubt solver with NEET’s Start Solving button', () => {
    renderWithProviders(<CuetAskSocrates />, { exam: cuet });
    expect(screen.getByRole('link', { name: 'Start Solving' })).toHaveAttribute('href', routes.doubtSolver('cuet-ug'));
  });
});
