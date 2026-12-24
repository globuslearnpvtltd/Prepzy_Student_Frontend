import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { notify } from '@/shared/ui/toast';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { examApi, testExam } from '@/test/exams';
import {
  formatHoursMinutes,
  formatShortHoursMinutes,
  humanizeMinutesIn,
  infeasibleCopy,
  taskHref,
  toIso,
  toStatus,
  toTasks,
} from './api';
import { ChaptersScreen } from './components/chapters-screen';
import { CreatePlanScreen } from './components/create-plan-screen';
import { journeyCopy } from './components/journey-card';
import { StudyPlanScreen } from './components/study-plan-screen';
import { keepPicksForReturn, useStudyPlanDraft } from './draft-store';

// Competitive (NEET) study plan: chapter-step links, completable future days, NEET copy and chapter picker.

const neet = testExam('neet');
const today = toIso(new Date());
const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return toIso(d);
};

const neetPlan = http.get(`${API}/api/v4/student/plans/active`, () =>
  HttpResponse.json({ success: true, data: { plans: [{ plan_id: 1, class_id: 20, class_name: 'NEET', duration_months: 12, status: 'active' }] } }),
);

const make = (target: Record<string, unknown> | null, available = true) => toTasks([{ target, is_available: available }])[0]!;

describe('competitive task links', () => {
  it('opens the chapter step pages, solver, custom test and daily practice', () => {
    const href = (target: Record<string, unknown>) => taskHref('neet', make(target), 'competitive');
    expect(href({ type: 'summary_video', course_id: 1, module_id: 2, has_content: false })).toBe('/neet/learn/1/2/video-lectures');
    expect(href({ type: 'notes', course_id: 1, module_id: 2 })).toBe('/neet/learn/1/2/study-notes');
    expect(href({ type: 'unit_test', course_id: 1, module_id: 2 })).toBe('/neet/learn/1/2/practice-questions');
    expect(href({ type: 'pyq', course_id: 1, module_id: 2 })).toBe('/neet/learn/1/2/chapter-pyq');
    expect(href({ type: 'doubt_solver' })).toBe('/neet/doubt-solver');
    expect(href({ type: 'custom_test' })).toBe('/neet/custom-test');
    expect(href({ type: 'dpp' })).toBe('/neet/daily-practice');
    // No per-lecture page, no chapter without a course, nothing for review-type tasks.
    expect(href({ type: 'lecture', course_id: 1, module_id: 2, lecture_id: 3 })).toBeNull();
    expect(href({ type: 'notes', module_id: 2 })).toBeNull();
    expect(href({ type: 'review' })).toBeNull();
    expect(taskHref('neet', make({ type: 'notes', course_id: 1, module_id: 2 }, false), 'competitive')).toBeNull();
    // Board links are unchanged.
    expect(taskHref('cbse', make({ type: 'notes', course_id: 1, module_id: 2 }))).toBe('/cbse/notes/1?module_id=2');
  });

  it('reads the revise-only window label', () => {
    expect(toStatus({ revision_window_from: '1 March' }).revisionWindowFrom).toBe('1 March');
    expect(toStatus({}).revisionWindowFrom).toBeNull();
  });

  it('invites building a plan once the diagnostic is done', () => {
    const data = { state: 'build_plan', width: 'full', week: [] } as unknown as Parameters<typeof journeyCopy>[0];
    expect(journeyCopy(data, 'neet', 'competitive')).toMatchObject({
      lead: 'Your diagnostic test is done',
      hand: 'BUILD YOUR STUDY PLAN!',
      href: '/neet/study-plan/chapters',
    });
    expect(journeyCopy(data, 'cbse')).toMatchObject({ hand: 'STUDY PLAN IS READY!' });
  });
});

describe('competitive study time in hours and minutes', () => {
  it('formats minutes as hr / min from 60 minutes up', () => {
    expect(formatHoursMinutes(30)).toBe('30 min');
    expect(formatHoursMinutes(60)).toBe('1 hr');
    expect(formatHoursMinutes(90)).toBe('1 hr 30 min');
    expect(formatHoursMinutes(150)).toBe('2 hrs 30 min');
    expect(formatHoursMinutes(180)).toBe('3 hrs');
    expect(formatShortHoursMinutes(45)).toBe('45m');
    expect(formatShortHoursMinutes(60)).toBe('1h');
    expect(formatShortHoursMinutes(95)).toBe('1h 35m');
    expect(humanizeMinutesIn('Needs 150 minutes a day; you chose 45 min.')).toBe('Needs 2 hrs 30 min a day; you chose 45 min.');
  });

  it('writes the "couldn’t build" modal copy in hours and minutes (board copy unchanged)', () => {
    const copy = infeasibleCopy({ message: 'This plan needs 150 minutes per day.', minPerDay: 150 }, 90, 'competitive');
    expect(copy.body).toBe('This plan needs 2 hrs 30 min per day.');
    expect(copy.hint).toContain('about 2 hrs 30 min a day and you chose 1 hr 30 min');
    expect(infeasibleCopy({ message: null, minPerDay: 150 }, 90).hint).toContain('about 2.5 hrs a day and you chose 1.5 hrs');
  });
});

describe('competitive StudyPlanScreen', () => {
  const planWith = (date: string) =>
    http.get(`${examApi('study-plan', 'neet')}/classes/20`, () =>
      HttpResponse.json({
        success: true,
        data: {
          plan: { plan_id: 5, plan_type: 'learning_cum_practice', status: 'active', start_date: date, target_date: inDays(30), daily_minutes: 90, total_days: 30, chapter_count: 3 },
          days: [{ day_id: 1, plan_date: date, is_rest_day: false, total_minutes: 90, task_count: 1, completed_count: 0, in_progress_count: 0, is_completed: false }],
        },
      }),
    );
  const dayTasks = (date: string) =>
    http.get(`${examApi('study-plan', 'neet')}/plans/5/days/${date}`, () =>
      HttpResponse.json({
        success: true,
        data: {
          tasks: [
            {
              task_id: 21,
              task_code: 'SN',
              label: 'Study notes (Part 1 of 2)',
              title: 'CELL BIOLOGY',
              subject_title: 'NEET-BOTANY',
              status: 'todo',
              is_completed: false,
              is_started: false,
              is_available: true,
              target: { type: 'notes', course_id: 7, module_id: 8, note_id: 3 },
            },
          ],
        },
      }),
    );

  it('lets a future day’s task be opened, ticked and the day marked completed', async () => {
    const future = inDays(3);
    const patched: unknown[] = [];
    server.use(
      neetPlan,
      planWith(future),
      dayTasks(future),
      http.patch(`${examApi('study-plan', 'neet')}/tasks/:id`, async ({ request }) => {
        patched.push(await request.json());
        return HttpResponse.json({ success: true, data: { task_id: 21, status: 'completed', plan_completed: false } });
      }),
      http.patch(`${examApi('study-plan', 'neet')}/days/:id/complete`, () => {
        patched.push('day');
        return HttpResponse.json({ success: true, data: { day_id: 1 } });
      }),
    );
    const warn = vi.spyOn(notify, 'error');
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    renderWithProviders(<StudyPlanScreen />, { exam: neet });

    const title = await screen.findByText('Study notes (Part 1 of 2) · Cell biology');
    await userEvent.click(title);
    expect(open).toHaveBeenCalledWith('/neet/learn/7/8/study-notes', '_blank', 'noopener');
    await waitFor(() => expect(patched).toEqual([{ status: 'in_progress' }]));

    await userEvent.click(screen.getByRole('checkbox', { name: /Cell biology done/ }));
    await waitFor(() => expect(patched).toContainEqual({ status: 'completed' }));

    const markDay = screen.getByRole('button', { name: 'Mark Day as Completed' });
    await waitFor(() => expect(markDay).toBeEnabled());
    await userEvent.click(markDay);
    await waitFor(() => expect(patched).toContain('day'));
    expect(warn).not.toHaveBeenCalled();
  });

  it('shows daily time and calendar minutes in hours and minutes', async () => {
    server.use(neetPlan, planWith(today), dayTasks(today));
    renderWithProviders(<StudyPlanScreen />, { exam: neet });
    expect(await screen.findByText('1 hr 30 min')).toBeInTheDocument();
    expect(screen.getByText('1h 30m')).toBeInTheDocument();
    expect(screen.queryByText('1.5 hrs')).not.toBeInTheDocument();
  });

  it('shows the server’s refusal when a task can’t be completed', async () => {
    server.use(
      neetPlan,
      planWith(today),
      dayTasks(today),
      http.patch(`${examApi('study-plan', 'neet')}/tasks/:id`, () =>
        HttpResponse.json(
          { success: false, code: 'PLAN_DAY_NOT_STARTED', message: 'This task is scheduled for later; you can complete it on that day.' },
          { status: 409 },
        ),
      ),
    );
    const warn = vi.spyOn(notify, 'error');
    renderWithProviders(<StudyPlanScreen />, { exam: neet });
    await screen.findByText('Study notes (Part 1 of 2) · Cell biology');
    await userEvent.click(screen.getByRole('checkbox', { name: /Cell biology done/ }));
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith('This task is scheduled for later; you can complete it on that day.', { id: 'study-plan-error' }),
    );
  });
});

describe('competitive chapter picker and create flow', () => {
  beforeEach(() => useStudyPlanDraft.getState().clear());

  const syllabus = http.get(`${API}/api/v4/diagnostic/competitive/${neet.examId}/classes/20/chapters`, () =>
    HttpResponse.json({
      success: true,
      data: {
        subject_chapter_list: [
          {
            subject_id: 1,
            subject_name: 'NEET-PHYSICS',
            courses: [
              {
                course_id: 3,
                course_name: 'Physics',
                modules: [
                  { module_id: 4, module_name: 'KINEMATICS', topic_count: 6, is_selectable: true, topics: [] },
                  { module_id: 5, module_name: 'OPTICS', topic_count: 2, is_selectable: true, topics: [] },
                ],
              },
            ],
          },
        ],
        rules: { min_chapters_total: 5, max_chapters_per_subject: 5 },
      },
    }),
  );

  it('shows topics in NEET wording, without topic counts, and goes back to the dashboard', async () => {
    server.use(neetPlan, syllabus);
    renderWithProviders(<ChaptersScreen />, { exam: neet });
    expect(await screen.findByRole('heading', { name: 'Choose topics for your study plan' })).toBeInTheDocument();
    for (const back of screen.getAllByRole('link', { name: /back/i })) expect(back).toHaveAttribute('href', '/neet/dashboard');
    const subject = screen.getByRole('button', { name: /Physics/ });
    expect(subject).not.toHaveTextContent('NEET');
    await userEvent.click(subject);
    // Desktop topic card: no chapter number; no topic count anywhere.
    const card = screen.getByRole('button', { name: 'Kinematics' });
    expect(screen.queryByText(/\d+ topics?$/)).not.toBeInTheDocument();
    await userEvent.click(card);
    expect(useStudyPlanDraft.getState().moduleIds).toEqual([4]);
    expect(screen.getAllByRole('button', { name: /Kinematics/, pressed: true }).length).toBeGreaterThan(0);
  });

  it('starts with nothing picked on a new visit (e.g. dashboard and back)', async () => {
    useStudyPlanDraft.getState().setDraft(20, [4]);
    server.use(neetPlan, syllabus);
    renderWithProviders(<ChaptersScreen />, { exam: neet });
    await screen.findByRole('heading', { name: 'Choose topics for your study plan' });
    await waitFor(() => expect(useStudyPlanDraft.getState().moduleIds).toEqual([]));
  });

  it('keeps the picks when the student steps back from the create step', async () => {
    useStudyPlanDraft.getState().setDraft(20, [4]);
    keepPicksForReturn();
    server.use(neetPlan, syllabus);
    renderWithProviders(<ChaptersScreen />, { exam: neet });
    await screen.findByRole('heading', { name: 'Choose topics for your study plan' });
    expect(useStudyPlanDraft.getState().moduleIds).toEqual([4]);
  });

  it('has no revise-only note on the first create step', async () => {
    useStudyPlanDraft.getState().setDraft(20, [4]);
    server.use(
      neetPlan,
      http.get(`${examApi('study-plan', 'neet')}/classes/20/status`, () =>
        HttpResponse.json({
          success: true,
          data: { state: 'available', can_create: true, allowed_plan_types: ['learning_cum_practice', 'revision'], revision_window_from: '1 March' },
        }),
      ),
    );
    renderWithProviders(<CreatePlanScreen />, { exam: neet });
    expect(await screen.findByText('Learn & Practice Concepts')).toBeInTheDocument();
    expect(screen.queryByText('How your plan will change')).not.toBeInTheDocument();
  });

  it('shows the study timer and the "couldn’t build" modal in hours and minutes', async () => {
    useStudyPlanDraft.getState().setDraft(20, [4]);
    server.use(
      neetPlan,
      http.get(`${examApi('study-plan', 'neet')}/classes/20/status`, () =>
        HttpResponse.json({ success: true, data: { state: 'available', can_create: true, allowed_plan_types: ['revision'] } }),
      ),
      http.post(`${examApi('study-plan', 'neet')}/plans`, () =>
        HttpResponse.json({ success: true, data: { feasible: false, message: 'You need 150 minutes a day.', min_per_day: 150 } }),
      ),
    );
    renderWithProviders(<CreatePlanScreen />, { exam: neet });
    await userEvent.click(await screen.findByRole('button', { name: 'Next' }));
    expect(screen.getByRole('button', { name: '30 min' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Increase by 30 minutes' }));
    expect(screen.getByText('1 hr 30 min', { selector: '[aria-live]' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    const soon = new Date();
    soon.setDate(soon.getDate() + 10);
    const pad = (n: number) => String(n).padStart(2, '0');
    await userEvent.type(screen.getByLabelText(/Target/), `${pad(soon.getDate())}${pad(soon.getMonth() + 1)}${soon.getFullYear()}`);
    await userEvent.click(screen.getByRole('button', { name: 'Build my Plan' }));
    expect(await screen.findByText("We couldn't build your Study plan")).toBeInTheDocument();
    expect(screen.getByText('You need 2 hrs 30 min a day.')).toBeInTheDocument();
    expect(screen.getByText(/needs about 2 hrs 30 min a day and you chose 1 hr 30 min/)).toBeInTheDocument();
  });
});
