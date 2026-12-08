import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import {
  BASE,
  CRASH_EXAM,
  crashPlans,
  item,
  ok,
  PROGRAM,
  rawSession,
  rawToday,
  renderCrash,
  sessionCard,
  todayData,
  MATHS,
} from '@/test/crash-course';
import { LimitDialog, useUpgradeTarget } from '@/shared/layout/limit-dialog';
import { apiClient } from '@/shared/lib/api-client';
import { API, server } from '@/test/server';
import { navigation } from '@/test/setup';
import { ChapterScreen } from './components/chapter-screen';
import { limitLine, useCrashUpgrade } from './components/crash-upgrade';
import { DayDoneScreen, SessionDoneScreen } from './components/done-screens';
import { ItemScreen } from './components/item-screen';
import { CatchUpScreen, ChapterTestsScreen, ProgressScreen } from './components/list-screens';
import { FullPlanScreen } from './components/plan-view';
import { SessionScreen } from './components/session-screen';
import { CrashBottomBar, CrashGate, CrashSidebar, hasOwnBottomBar } from './components/shell';
import { catchUpSentence, TodayScreen } from './components/today-screen';
import { countsLine } from './components/questions-item';
import { BackLink } from './components/kit';

const noGoals = [
  http.get(`${API}/api/v4/student/exams/purchased`, () =>
    ok({ exams: [{ exam_id: 9, exam_slice: 'cbse-crash-course', exam_name: 'CBSE Crash Course' }] }),
  ),
  http.get(`${API}/api/v4/student/plans/active`, () => ok({ plans: [] })),
];

describe('Today', () => {
  it('shows the day, the week, today’s sessions and the side cards', async () => {
    renderCrash(<TodayScreen />);
    expect(screen.getByRole('heading', { level: 1, name: 'Sunday, 20 Dec' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Three subjects today' })).toBeInTheDocument();
    expect(screen.getAllByText('1 of 3')[0]).toBeInTheDocument();
    expect(screen.getByText(/58 days to your first board paper/)).toBeInTheDocument();
    expect(screen.getByText('Chapters to Day 52 · previous year exams and revision 53 to 65')).toBeInTheDocument();
    for (const link of screen.getAllByRole('link', { name: 'Full calendar' }))
      expect(link).toHaveAttribute('href', '/cbse-crash-course/plan');
    expect(screen.getByText('Stuck? Ask Socrates.')).toBeInTheDocument();
    // Done / Continue / Start
    // Start / Continue open the subject page (user, 2026-12-01)
    expect(screen.getByRole('link', { name: 'Continue' })).toHaveAttribute('href', '/cbse-crash-course/chapter/44');
    expect(screen.getByRole('link', { name: 'Start' })).toHaveAttribute('href', '/cbse-crash-course/chapter/66');
    expect(screen.getByRole('link', { name: 'Maths · Board questions: Arithmetic Progressions' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/chapter/55',
    );
    // phone's big button, as in the design: "Continue · Science"
    expect(screen.getByRole('link', { name: 'Continue · Science' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/chapter/44',
    );
    // week strip
    expect(screen.getByRole('button', { name: /Day 16, Wed 16 Dec: 1 of 2 sessions done/ })).toBeInTheDocument();
    // side cards
    expect(screen.getByRole('heading', { name: 'You joined on Day 10' })).toBeInTheDocument();
    expect(screen.getByText(/The 6 sessions from Days 1 to 9 wait in Catch up\. Do today first\./)).toBeInTheDocument();
    expect(screen.getByText('Catch up and previous year exams are on Topper.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Recent mock exams' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'See all chapter tests' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See all 8' })).toHaveAttribute('href', '/cbse-crash-course/catch-up');
    expect(screen.getByRole('link', { name: /Nationalism in India.*31/ })).toHaveAttribute(
      'href',
      '/cbse-crash-course/tests/quiz/result/7777',
    );
    expect(screen.getByRole('link', { name: 'Buy Topper · ₹999' })).toHaveAttribute(
      'href',
      '/purchase?exam=cbse-crash-course&CLASSID=31',
    );
    // desktop + phone layouts both render in jsdom
    expect(screen.getAllByText('English and Hindi')[0]).toBeInTheDocument();
  });

  it('closes the late-join note for good; hides empty marks and tests and a zero done count', async () => {
    localStorage.clear();
    const { unmount } = renderCrash(<TodayScreen />, {
      today: todayData({
        marks: { covered: 0, in_plan: 330, total: 400 },
        recent_tests: [],
        sessions_done_total: 0,
      } as never),
    });
    expect(screen.queryByText('Marks covered so far')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Recent mock exams' })).not.toBeInTheDocument();
    expect(screen.queryByText(/sessions? done/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('heading', { name: 'You joined on Day 10' })).not.toBeInTheDocument();
    unmount();
    renderCrash(<TodayScreen />);
    await act(async () => undefined);
    expect(screen.queryByRole('heading', { name: 'You joined on Day 10' })).not.toBeInTheDocument();
    localStorage.clear();
  });

  it('opens what is left out', async () => {
    server.use(
      http.get(`${BASE}/left-out`, () =>
        ok({
          marks_in_plan: 330,
          total_marks: 400,
          chapters: [{ subject: MATHS, name: 'Probability', chapter_number: 14, marks: 3 }],
        }),
      ),
    );
    renderCrash(<TodayScreen />);
    await userEvent.click(screen.getByRole('button', { name: 'See what is left out' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Probability')).toBeInTheDocument();
    expect(within(dialog).getByText(/covers about 330 of the 400/)).toBeInTheDocument();
  });

  it('browses another week from the full plan', async () => {
    server.use(http.get(`${BASE}/plan`, () => ok(planPayload())));
    renderCrash(<TodayScreen />);
    await userEvent.click(screen.getAllByRole('button', { name: 'Next week' })[0]!);
    // The whole week, Monday to Sunday, even where the plan has fewer days.
    expect(await screen.findByText(/Week 4 · 21 to 27 Dec/)).toBeInTheDocument();
    expect(screen.getByLabelText('Wed 23 Dec: not in your plan')).toBeInTheDocument();
  });

  it('counts down before Day 1 and shows Topper', () => {
    renderCrash(<TodayScreen />, {
      today: todayData({
        plan: {
          ...todayData().plan,
          day_number: 0,
          days_to_day_one: 12,
          start_date: '2027-01-01',
          title: '30-day plan',
          brand: 'Final Over 2027',
          total_days: 35,
        },
        subscription: { tier: 'topper', topper_price: null, access_end_date: '2027-04-30' },
      } as never),
    });
    expect(screen.getByRole('heading', { name: 'Day 1 opens on Fri 1 Jan' })).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('Till 30 Apr 2027')).toBeInTheDocument();
    expect(screen.queryByText(/No daily limits/)).not.toBeInTheDocument();
  });

  it('writes the catch-up sentence', () => {
    expect(catchUpSentence({ count: 8, joinedDay: 10, pickedBeforeJoin: 6, missedSinceJoin: 2, top: [] })).toBe(
      'You joined on Day 10. The 6 sessions from Days 1 to 9 are waiting, plus 2 you missed since.',
    );
    expect(catchUpSentence({ count: 1, joinedDay: 1, pickedBeforeJoin: 0, missedSinceJoin: 1, top: [] })).toBe(
      '1 session from past days is waiting. Past days stay open.',
    );
  });
});

function planPayload() {
  const day = (n: number, date: string, week: number, state: string) => ({
    day_number: n,
    plan_date: date,
    day_type: 'chapter',
    week_number: week,
    state,
    locked: state === 'upcoming',
    sessions: [
      { session_id: n * 10, subject: MATHS, step: 'learn', title: 'Triangles', state, chip: 'Ma' },
      {
        session_id: n * 10 + 1,
        subject: { subject_id: 2, name: 'Science', short: 'Sc' },
        step: 'practise',
        title: 'Carbon',
        state,
        chip: 'Sc',
      },
    ],
  });
  return {
    today: '2026-12-20',
    plan: todayRawPlan(),
    days: [
      day(19, '2026-12-19', 3, 'catch_up'),
      day(20, '2026-12-20', 3, 'today'),
      day(21, '2026-12-21', 4, 'upcoming'),
      day(22, '2026-12-22', 4, 'upcoming'),
    ],
    subjects: [
      {
        subject: MATHS,
        chapters_in_plan: 12,
        chapters_total: 14,
        sessions: 31,
        chapters: [
          {
            plan_chapter_id: 55,
            name: 'Arithmetic Progressions',
            chapter_number: 5,
            marks: 8,
            first_day: 17,
            last_day: 25,
            revise_day: 61,
            sessions: [
              { session_id: 1, day_number: 17, step: 'learn', state: 'done' },
              { session_id: 2, day_number: 22, step: 'practise', state: 'upcoming' },
            ],
          },
        ],
        papers: [{ session_id: 9, day_number: 53, state: 'upcoming' }],
        revisions: [{ session_id: 10, day_number: 61, state: 'upcoming' }],
      },
    ],
  };
}

function todayRawPlan() {
  return {
    plan_id: 1,
    title: '60-day plan',
    brand: 'Final Over 2027',
    duration_months: 2,
    total_days: 65,
    start_date: '2026-12-01',
    end_date: '2027-02-03',
    day_number: 20,
    week_number: 3,
    total_weeks: 10,
    phases: { chapters_end_day: 52, papers_start_day: 53, revision_start_day: 63 },
    first_exam_date: '2027-02-16',
    days_to_first_exam: 58,
  };
}

describe('Day panel', () => {
  it('opens a past day from the week strip: done count, In catch up, Open {subject}', async () => {
    server.use(
      http.get(`${BASE}/plan`, () => ok(planPayload())),
      http.get(`${BASE}/days/16`, () =>
        ok({
          day_number: 16,
          plan_date: '2026-12-16',
          state: 'partial',
          locked: false,
          opens_in_days: 0,
          minutes: 90,
          sessions: [
            {
              ...sessionCard({ session_id: 161, subject: { subject_id: 5, name: 'Hindi' }, state: 'done' }),
              items: [],
            },
            {
              ...sessionCard({ session_id: 162, subject: MATHS, state: 'catch_up', next_item_id: 1621 }),
              items: [],
            },
          ],
        }),
      ),
    );
    renderCrash(<TodayScreen />);
    await userEvent.click(await screen.findByRole('button', { name: /Day 16, Wed 16 Dec/ }));
    const panel = await screen.findByRole('dialog', { name: 'Wednesday, 16 Dec' });
    expect(within(panel).getByText('Day 16')).toBeInTheDocument();
    expect(await within(panel).findByText('1 of 2 done')).toBeInTheDocument();
    expect(within(panel).getByText('In catch up')).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'Open Maths' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/sessions/162/items/1621',
    );
    expect(navigation.push).not.toHaveBeenCalledWith(expect.stringContaining('/plan'));
    await userEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('previews a future day: Opens in N days, Exam / Revise chips, padlocks, subjects left today', async () => {
    server.use(
      http.get(`${BASE}/plan`, () => ok(planPayload())),
      http.get(`${BASE}/days/21`, () =>
        ok({
          day_number: 21,
          plan_date: '2026-12-21',
          state: 'upcoming',
          locked: true,
          opens_in_days: 1,
          minutes: 90,
          sessions: [
            {
              ...sessionCard({ session_id: 211, step: 'paper', subject: MATHS, state: 'upcoming', locked: true }),
              items: [],
            },
            { ...sessionCard({ session_id: 212, step: 'revise', state: 'upcoming', locked: true }), items: [] },
          ],
        }),
      ),
    );
    const raw = rawToday();
    const week = {
      ...raw.week,
      days: [{ day_number: 21, plan_date: '2026-12-21', state: 'upcoming', done: 0, total: 2 }],
    };
    renderCrash(<TodayScreen />, { today: todayData({ week }) });
    await userEvent.click(await screen.findByRole('button', { name: /^Day 21,/ }));
    const panel = await screen.findByRole('dialog', { name: 'Monday, 21 Dec' });
    expect(within(panel).getByText('Tomorrow · Day 21')).toBeInTheDocument();
    expect(await within(panel).findByText('Opens at 12 AM')).toBeInTheDocument();
    expect(within(panel).getByText('Exam')).toBeInTheDocument();
    expect(within(panel).getByText('Revise')).toBeInTheDocument();
    expect(within(panel).getByLabelText('Maths, locked')).toBeInTheDocument();
    expect(within(panel).queryByRole('link', { name: /Maths/ })).not.toBeInTheDocument();
    expect(within(panel).getByText(/subjects? left today/)).toBeInTheDocument();
    await userEvent.click(within(panel).getByRole('button', { name: 'Back to today' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Full plan', () => {
  it('is a page with the plan header, the subject filter, the calendar and the selected day', async () => {
    navigation.searchParams = new URLSearchParams('day=22');
    server.use(
      http.get(`${BASE}/plan`, () => ok(planPayload())),
      http.get(`${BASE}/days/22`, () =>
        ok({
          day_number: 22,
          plan_date: '2026-12-22',
          day_type: 'chapter',
          state: 'upcoming',
          locked: true,
          opens_in_days: 2,
          minutes: 65,
          sessions: [
            {
              ...sessionCard({ session_id: 220, locked: true, state: 'upcoming', summary: '2 videos and notes' }),
              items: [],
            },
          ],
        }),
      ),
      http.get(`${BASE}/days/20`, () =>
        ok({
          day_number: 20,
          plan_date: '2026-12-20',
          state: 'today',
          locked: false,
          opens_in_days: 0,
          minutes: 120,
          sessions: [],
        }),
      ),
    );
    renderCrash(<FullPlanScreen />);
    expect(screen.getByRole('heading', { level: 1, name: 'Full calendar' })).toBeInTheDocument();
    expect(screen.getByText('65 days · Tue 1 Dec to Wed 3 Feb · 2 or 3 subjects a day')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Close' })).toHaveAttribute('href', '/cbse-crash-course/dashboard');
    expect(await screen.findByRole('heading', { name: 'December' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All subjects, 4 days' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('tab', { name: 'By subject' })).not.toBeInTheDocument();
    expect(await screen.findByText('Opens in 2 days')).toBeInTheDocument();
    // jsdom is phone-sized: the compact day panel.
    expect(screen.getByRole('heading', { name: 'Tue 22 Dec · Day 22' })).toBeInTheDocument();
    expect(screen.getByText('Each dot is one session. Today is filled, catch-up dots are amber.')).toBeInTheDocument();
    // Subject names, not chapter names; a future day's sessions can't be opened.
    const panel = screen.getByRole('region', { name: 'Day 22' });
    expect(within(panel).getByText('Science · Learn')).toBeInTheDocument();
    expect(within(panel).queryByText(/Carbon and its Compounds/)).not.toBeInTheDocument();
    expect(within(panel).queryByRole('link')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Day 20, Sun 20 Dec, today/ }));
    expect(await screen.findByText('Today')).toBeInTheDocument();

    // Picking a subject keeps only its days; picking it again shows all.
    const maths = screen.getByRole('button', { name: 'Maths, 4 days' });
    await userEvent.click(maths);
    expect(maths).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(maths);
    expect(screen.getByRole('button', { name: 'All subjects, 4 days' })).toHaveAttribute('aria-pressed', 'true');
    navigation.searchParams = new URLSearchParams();
  });
});

const chapterPayload = (overrides: Record<string, unknown> = {}) => ({
  chapter: {
    plan_chapter_id: 55,
    module_id: 505,
    course_id: 50,
    name: 'Arithmetic Progressions',
    chapter_number: 5,
    marks: 8,
    subject: MATHS,
    first_day: 17,
    last_day: 20,
    revise_day: 61,
    locked: false,
    opens_on: null,
  },
  steps: [
    {
      step: 'learn',
      number: 1,
      day_numbers: [17],
      state: 'done',
      locked: false,
      label: 'Day 17 · 3 videos and notes',
      sessions: [1],
      items: [item({ session_id: 1 })],
    },
    {
      step: 'board_questions',
      number: 3,
      day_numbers: [20],
      state: 'today',
      locked: false,
      label: 'Today · Day 20',
      sessions: [201],
      items: [
        item({
          item_id: 950,
          session_id: 201,
          item_type: 'chapter_pyq',
          title: 'Previous-year questions',
          subtitle: '38 questions · 31 right',
          state: 'done',
        }),
        item({
          item_id: 951,
          session_id: 201,
          item_type: 'chapter_test',
          title: 'Chapter test',
          subtitle: '40 marks · about 1 hour',
          state: 'today',
          content: { assessment_id: 12 },
        }),
      ],
    },
    {
      step: 'revise',
      number: 4,
      day_numbers: [61],
      state: 'upcoming',
      locked: true,
      label: 'Day 61 · about 30 min',
      sessions: [610],
      items: [
        item({
          item_id: 960,
          session_id: 610,
          item_type: 'notes_recap',
          title: 'Notes recap',
          state: 'upcoming',
          locked: true,
        }),
      ],
    },
  ],
  chapter_test: item({ item_id: 951, item_type: 'chapter_test', state: 'today' }),
  test_open_until_day: 61,
  today: {
    day_number: 20,
    sessions: [
      {
        session_id: 201,
        subject: MATHS,
        step: 'board_questions',
        title: 'Arithmetic Progressions',
        chapter_id: 55,
        state: 'in_progress',
      },
      {
        session_id: 202,
        subject: { subject_id: 2, name: 'Science', short: 'Sc' },
        step: 'learn',
        title: 'Carbon',
        chapter_id: 44,
        state: 'today',
      },
    ],
  },
  subject_tests: [{ chapter_name: 'Quadratic Equations', day_number: 16, marks_obtained: 27, total_marks: 40 }],
  ...overrides,
});

describe('Chapter page', () => {
  it('is titled by the subject: steps by day, today’s subjects, the phone bars', async () => {
    server.use(http.get(`${BASE}/chapters/55`, () => ok(chapterPayload())));
    renderCrash(<ChapterScreen planChapterId="55" />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Maths' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Arithmetic Progressions' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Day 20' })).toHaveAttribute('href', '/cbse-crash-course/dashboard');
    expect(screen.getAllByRole('link', { name: 'Start test: Chapter test' })[0]).toHaveAttribute(
      'href',
      '/cbse-crash-course/sessions/201/items/951',
    );
    // Only today's step (user, 2026-12-05): not the done Day 17 step, not the Day 61 revision.
    expect(screen.queryByText('Day 17')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Notes recap, locked')).not.toBeInTheDocument();
    const todayList = screen.getByRole('region', { name: 'Today' });
    expect(within(todayList).getByText('You are here')).toBeInTheDocument();
    expect(within(todayList).getByText('Next')).toBeInTheDocument();
    expect(screen.getByText('Today 1 of 2')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Science' })[0]).toHaveAttribute(
      'href',
      '/cbse-crash-course/chapter/44',
    );
  });

  it('opened on another day (catch up), shows the step that is open and not done', async () => {
    const payload = chapterPayload();
    const learn = payload.steps[0] as Record<string, unknown>;
    const other = {
      ...payload,
      steps: [
        { ...learn, state: 'catch_up', items: [item({ session_id: 1, state: 'catch_up' })] },
        ...payload.steps.slice(1),
      ],
      today: {
        ...payload.today,
        sessions: payload.today.sessions.filter((s: { session_id: number }) => s.session_id !== 201),
      },
    };
    server.use(http.get(`${BASE}/chapters/55`, () => ok(other)));
    renderCrash(<ChapterScreen planChapterId="55" />);
    expect((await screen.findAllByText('Day 17')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: 'Start test: Chapter test' })).not.toBeInTheDocument();
  });

  it('opened for a past day (?day=, full calendar / catch up): that day’s tasks and subjects, not today’s', async () => {
    const payload = chapterPayload();
    const learn = payload.steps[0] as Record<string, unknown>;
    const pastDay = {
      ...payload,
      steps: [
        {
          ...learn,
          state: 'catch_up',
          locked: false,
          items: [item({ item_id: 171, session_id: 170, title: 'Summary video - AP', state: 'catch_up' })],
        },
        ...payload.steps.slice(1),
      ],
    };
    server.use(
      http.get(`${BASE}/chapters/55`, () => ok(pastDay)),
      http.get(`${BASE}/days/17`, () =>
        ok({
          day_number: 17,
          plan_date: '2026-12-17',
          state: 'catch_up',
          locked: false,
          opens_in_days: 0,
          minutes: 90,
          sessions: [
            {
              ...sessionCard({
                session_id: 170,
                day_number: 17,
                subject: MATHS,
                state: 'catch_up',
                chapter: {
                  plan_chapter_id: 55,
                  module_id: 505,
                  course_id: 50,
                  name: 'AP',
                  chapter_number: 5,
                  marks: 8,
                },
              }),
              items: [],
            },
            { ...sessionCard({ session_id: 171, day_number: 17, state: 'done' }), items: [] },
          ],
        }),
      ),
    );
    navigation.searchParams = new URLSearchParams('day=17');
    try {
      renderCrash(<ChapterScreen planChapterId="55" />);
      expect(await screen.findByRole('link', { name: 'Day 17' })).toHaveAttribute(
        'href',
        '/cbse-crash-course/plan?day=17',
      );
      expect(screen.getByRole('link', { name: /Summary video - AP/ })).toBeInTheDocument();
      // Today's chapter test is not shown on Day 17.
      expect(screen.queryByRole('link', { name: 'Start test: Chapter test' })).not.toBeInTheDocument();
      const dayList = screen.getByRole('region', { name: 'Day 17' });
      expect(within(dayList).getByText('You are here')).toBeInTheDocument();
      expect(within(dayList).getByRole('link', { name: /Science/ })).toHaveAttribute(
        'href',
        '/cbse-crash-course/chapter/44?day=17',
      );
      expect(screen.queryByRole('region', { name: 'Today' })).not.toBeInTheDocument();
      expect(screen.getByText('Day 17 1 of 2')).toBeInTheDocument();
    } finally {
      navigation.searchParams = new URLSearchParams();
    }
  });

  it('offers the next subject on phones once this one has nothing left', async () => {
    const payload = chapterPayload();
    const done = {
      ...payload,
      steps: payload.steps.map((step: Record<string, unknown>) => ({ ...step, state: 'done', items: [] })),
    };
    server.use(http.get(`${BASE}/chapters/55`, () => ok(done)));
    renderCrash(<ChapterScreen planChapterId="55" />);
    expect(await screen.findByRole('link', { name: 'Next: Science' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/chapter/44',
    );
  });

  it('shows the "done for today" block once today’s session of the subject is done', async () => {
    const payload = chapterPayload();
    const sessions = payload.today.sessions.map((s: Record<string, unknown>) =>
      s.session_id === 201 ? { ...s, state: 'done' } : s,
    );
    server.use(http.get(`${BASE}/chapters/55`, () => ok({ ...payload, today: { ...payload.today, sessions } })));
    renderCrash(<ChapterScreen planChapterId="55" />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Maths done for today' })).toBeInTheDocument();
    expect(screen.getByText('Maths done. 1 of 2 subjects done today.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start Science' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/chapter/44',
    );
    expect(screen.getByRole('link', { name: 'Back to Day 20' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/dashboard',
    );
    expect(screen.queryByRole('link', { name: 'Next: Science' })).not.toBeInTheDocument();
  });

  it('has no done block while the subject is still in progress', async () => {
    server.use(http.get(`${BASE}/chapters/55`, () => ok(chapterPayload())));
    renderCrash(<ChapterScreen planChapterId="55" />);
    await screen.findByRole('heading', { level: 1, name: 'Maths' });
    expect(screen.queryByText(/done for today/)).not.toBeInTheDocument();
  });

  it("can't enter a future chapter or session (403 DAY_LOCKED)", async () => {
    const locked = () =>
      HttpResponse.json(
        {
          success: false,
          code: 'DAY_LOCKED',
          message: 'Day 22 opens on 2026-12-22 at 12 AM.',
          details: { day_number: 22, plan_date: '2026-12-22' },
        },
        { status: 403 },
      );
    server.use(http.get(`${BASE}/chapters/56`, locked), http.get(`${BASE}/sessions/220`, locked));
    const { unmount } = renderCrash(<ChapterScreen planChapterId="56" />);
    expect(await screen.findByRole('heading', { name: "Day 22 hasn't opened yet" })).toBeInTheDocument();
    expect(screen.getByText(/It opens on Tue 22 Dec at 12 AM\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Full calendar' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/plan?day=22',
    );
    expect(screen.getByRole('link', { name: 'Back to today' })).toHaveAttribute('href', '/cbse-crash-course/dashboard');
    unmount();
    renderCrash(<SessionScreen sessionId="220" />);
    expect(await screen.findByRole('heading', { name: "Day 22 hasn't opened yet" })).toBeInTheDocument();
  });

  it('says when it fails', async () => {
    server.use(
      http.get(`${BASE}/chapters/57`, () =>
        HttpResponse.json({ success: false, code: 'CHAPTER_NOT_FOUND', message: 'Chapter not found' }, { status: 404 }),
      ),
    );
    renderCrash(<ChapterScreen planChapterId="57" />);
    expect(await screen.findByText('Chapter not found')).toBeInTheDocument();
  });
});

const lecture = (id: number) =>
  http.get(`${API}/api/v4/learn/lectures/${id}`, () =>
    ok({
      lecture: {
        lecture_id: id,
        title: 'Saturated',
        description: 'Alkanes have only single bonds.',
        course_id: 40,
        module_id: 404,
        videos: [{ language: 'english', link: 'https://cdn.test/v.mp4' }],
      },
    }),
  );

describe('Tasks', () => {
  it('plays a video, saves it on end, offers the next task and asks a quick check', async () => {
    const posts: unknown[] = [];
    server.use(
      http.get(`${BASE}/sessions/202`, () => ok(rawSession())),
      lecture(7003),
      http.get(`${API}/api/v4/learn/lectures/7003/transcript`, () => ok({ transcript: '<p>Hello</p>' })),
      http.post(`${BASE}/items/903/progress`, async ({ request }) => {
        posts.push(await request.json());
        return ok({
          item: item({ item_id: 903 }),
          session_done: false,
          day_done: false,
          next: { item_id: 904 },
          next_session: null,
        });
      }),
      http.get(`${BASE}/items/903/quick-check`, () =>
        ok({
          question: {
            question_id: 1,
            text: 'Which of these is unsaturated?',
            options: [
              { option_id: 1, text: 'Ethane' },
              { option_id: 2, text: 'Ethene' },
            ],
          },
        }),
      ),
      http.put(`${BASE}/items/903/quick-check`, () =>
        ok({ correct: false, correct_option_id: 2, explanation: 'Ethene has a double bond.' }),
      ),
    );
    renderCrash(<ItemScreen sessionId="202" itemId="903" />);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Saturated and unsaturated compounds' }),
    ).toBeInTheDocument();
    // design 2026-12-01: "‹ Science" back to the subject page; the session's tasks on the right
    for (const link of screen.getAllByRole('link', { name: 'Science' }))
      expect(link).toHaveAttribute('href', '/cbse-crash-course/chapter/44');
    const tasks = within(screen.getByRole('region', { name: 'This session' }));
    expect(tasks.getByRole('heading', { name: 'Science' })).toBeInTheDocument();
    expect(tasks.getByRole('link', { name: /Video 3/ })).toHaveAttribute('aria-current', 'page');
    expect(tasks.getByRole('link', { name: /Summary notes/ })).toHaveAttribute(
      'href',
      '/cbse-crash-course/sessions/202/items/905',
    );
    expect(screen.getByRole('link', { name: 'Previous: Video 2' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Next ?Video 4$/ })).toHaveAttribute(
      'href',
      '/cbse-crash-course/sessions/202/items/904',
    );
    expect(await screen.findByText('Alkanes have only single bonds.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Transcript' }));
    expect(await screen.findByText('Hello')).toBeInTheDocument();
    expect(screen.getByLabelText('Task 3 of 5')).toHaveTextContent('Learn');
    expect(screen.queryByRole('tab', { name: 'Notes for this video' })).not.toBeInTheDocument();

    const media = await screen.findByTestId('media');
    fireEvent.play(media);
    fireEvent.ended(media);
    expect(await screen.findByText('Up next')).toBeInTheDocument();
    expect(posts).toContainEqual({ status: 'completed' });
    expect(screen.getByText('Video 3 done · Video 4 is next')).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: /Ethane/ }));
    expect(await screen.findByText(/Not quite\. Ethene has a double bond\./)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Play video' }));
    expect(navigation.push).toHaveBeenCalledWith('/cbse-crash-course/sessions/202/items/904');
  });

  it('reads notes and finishes the session with Done reading', async () => {
    server.use(
      http.get(`${BASE}/sessions/202`, () => ok(rawSession())),
      http.get(`${API}/api/v4/notes/courses/40`, () =>
        ok({
          notes: [
            {
              note_id: 1,
              module_id: 404,
              module_name: 'Carbon',
              notes_text: '<h2 id="a">1. Covalent bond</h2><p>Carbon shares.</p>',
              notes_pdf: 'https://cdn.test/n.pdf',
              notes_index_ref: [{ anchor_id: 'a', topic: '1. Covalent bond' }],
            },
          ],
        }),
      ),
      http.post(`${BASE}/items/905/progress`, () =>
        ok({ item: item({ item_id: 905 }), session_done: true, day_done: false, next: null, next_session: null }),
      ),
    );
    renderCrash(<ItemScreen sessionId="202" itemId="905" />);
    expect(await screen.findByText('Carbon shares.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Chapter notes' })).toBeInTheDocument();
    expect(screen.getAllByText('Summary notes')[0]).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Science' })[0]!).toHaveAttribute(
      'href',
      '/cbse-crash-course/chapter/44',
    );
    // Download PDF saves the file (through the backend), it doesn't open the PDF.
    server.use(
      http.get(
        `${API}/api/v4/notes/1/pdf`,
        () => new HttpResponse(new Blob(['%PDF']), { headers: { 'Content-Type': 'application/pdf' } }),
      ),
    );
    URL.createObjectURL = vi.fn(() => 'blob:notes');
    URL.revokeObjectURL = vi.fn();
    const save = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await userEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect((save.mock.contexts[0] as HTMLAnchorElement).download).toBe('Carbon.pdf');
    save.mockRestore();
    expect(screen.getByRole('combobox', { name: 'On this page' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Done reading' }));
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/cbse-crash-course/sessions/202/done'));
  });

  it('opens revise question sets on the test start page, with the last score and attempts', async () => {
    const questions = {
      item: item({ item_id: 931, item_type: 'ncert_not_yet', session_id: 203 }),
      timed_minutes: 15,
      questions: [
        {
          question_id: 5,
          number: 1,
          question_type: 'mcq',
          is_mcq: true,
          text: '<p>Pick one</p>',
          options: [
            { option_id: 1, text: 'One' },
            { option_id: 2, text: 'Two' },
          ],
          mark: null,
          solution: null,
        },
        {
          question_id: 6,
          number: 2,
          question_type: 'short',
          is_mcq: false,
          text: '<p>Explain.</p>',
          options: [],
          marks: 2,
          year: '2023',
          mark: null,
          solution: { sample_answer: '<p>Because.</p>' },
        },
      ],
      counts: { total: 2, got_it: 1, not_yet: 0, right: 0, wrong: 1 },
      practice: {
        in_progress: false,
        attempts: [
          {
            attempt_id: 8,
            attempt_number: 2,
            attempt_date: '2026-12-20T10:00:00Z',
            total_questions: 2,
            total_marks: 3,
            total_marks_obtained: 2,
          },
          {
            attempt_id: 7,
            attempt_number: 1,
            attempt_date: '2026-12-19T10:00:00Z',
            total_questions: 2,
            total_marks: 3,
            total_marks_obtained: 1,
          },
        ],
      },
    };
    server.use(
      http.get(`${BASE}/sessions/203`, () =>
        ok(
          rawSession({
            session_id: 203,
            step: 'practise',
            items: [questions.item],
            chapter: null,
            title: 'Nationalism in India',
          }),
        ),
      ),
      http.get(`${BASE}/items/931/questions`, () => ok(questions)),
    );
    const { unmount } = renderCrash(<ItemScreen sessionId="203" itemId="931" />);
    expect(await screen.findByText('2 questions · 1 got it, 1 wrong')).toBeInTheDocument();
    const tile = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling;
    expect(tile('Questions')).toHaveTextContent('2');
    expect(tile('Time')).toHaveTextContent('15 min');
    expect(tile('Last score')).toHaveTextContent('2/3');
    expect(tile('Attempts')).toHaveTextContent('2');
    expect(screen.getByRole('heading', { name: 'Before you start' })).toBeInTheDocument();
    expect(screen.getByText(/One question at a time: answer, mark for review/)).toBeInTheDocument();
    expect(screen.queryByText('Pick one')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Take it again' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/tests/practice/931',
    );
    expect(screen.queryByRole('link', { name: 'Review answers' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Your attempts' }));
    const drawer = within(await screen.findByRole('dialog', { name: 'Your attempts' }));
    expect(drawer.getByText('Attempt 2')).toBeInTheDocument();
    expect(drawer.getByText('1/3')).toBeInTheDocument();
    expect(drawer.getAllByRole('link', { name: 'Review attempt' })[1]).toHaveAttribute(
      'href',
      '/cbse-crash-course/tests/practice/result/7',
    );
    expect(drawer.getByRole('link', { name: 'Take it again' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/tests/practice/931',
    );
    unmount();

    // In progress: Resume. Nothing listed: no test.
    server.use(
      http.get(`${BASE}/items/931/questions`, () =>
        ok({ ...questions, practice: { in_progress: true, attempts: [] } }),
      ),
    );
    const second = renderCrash(<ItemScreen sessionId="203" itemId="931" />);
    expect(await screen.findByRole('link', { name: 'Resume the test' })).toBeInTheDocument();
    second.unmount();
    server.use(
      http.get(`${BASE}/items/931/questions`, () =>
        ok({ ...questions, questions: [], practice: { in_progress: false, attempts: [] } }),
      ),
    );
    renderCrash(<ItemScreen sessionId="203" itemId="931" />);
    expect(await screen.findByText('Nothing to revise here: you got every one.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Start the test' })).not.toBeInTheDocument();
  });

  it('shows end of chapter questions as the CBSE question cards, with no test, ticked by Done', async () => {
    const ncert = item({
      item_id: 932,
      item_type: 'ncert_questions',
      session_id: 204,
      state: 'today',
      content: { module_id: 77 },
    });
    const posts: unknown[] = [];
    server.use(
      http.post(`${BASE}/items/932/progress`, async ({ request }) => {
        posts.push(await request.json());
        return ok({ item: ncert, session_done: false, day_done: false, next: null, next_session: null });
      }),
      http.get(`${BASE}/sessions/204`, () =>
        ok(rawSession({ session_id: 204, step: 'practise', items: [ncert], chapter: null })),
      ),
      http.get(`${BASE}/items/932/questions`, () =>
        ok({
          item: ncert,
          timed_minutes: null,
          questions: [{ question_id: 5, number: 1, question_type: 'short', is_mcq: false, text: '<p>Explain.</p>' }],
          counts: { total: 1, got_it: 0, not_yet: 0, right: 0, wrong: 0 },
          practice: {
            in_progress: false,
            attempts: [
              {
                attempt_id: 9,
                attempt_number: 1,
                attempt_date: '2026-12-19T10:00:00Z',
                total_questions: 1,
                total_marks: 2,
                total_marks_obtained: 1,
              },
            ],
          },
        }),
      ),
      http.get(`${API}/api/v4/learn/modules/77/ncert-questions`, () =>
        ok({
          questions: [
            {
              id: 1,
              type: 'very_short_answer',
              marks: 2,
              question_text: '<p>Write a note on Mazzini</p>',
              sample_answer: '<p>He was…</p>',
            },
            { id: 2, type: 'long_answer', marks: 5, question_text: '<p>What steps did the French take?</p>' },
          ],
        }),
      ),
    );
    renderCrash(<ItemScreen sessionId="204" itemId="932" />);
    expect(await screen.findByRole('heading', { level: 1, name: 'NCERT Chapter Questions' })).toBeInTheDocument();
    expect(await screen.findAllByText('Write a note on Mazzini')).toHaveLength(2); // phone + desktop columns
    expect(screen.getAllByText(/Q1 · Very short · 2 marks/i)[0]).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Long' })).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: /View solution/ })[0]!);
    expect(screen.getAllByText('He was…')[0]).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Solve step by step/ })).toHaveLength(4);
    // No exam attempt here (user, 2026-12-03).
    expect(screen.queryByRole('link', { name: /Take it again|Attempt as a test/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Your attempts' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Done with these questions' }));
    await waitFor(() => expect(posts).toEqual([{ status: 'completed' }]));
  });

  it('starts a chapter test in the board player and shows a locked task', async () => {
    const test = item({
      item_id: 951,
      session_id: 201,
      item_type: 'chapter_test',
      title: 'Chapter test',
      state: 'done',
      content: { assessment_id: 12 },
      result: { marks_obtained: 31, total_marks: 40, attempt_id: 88 },
      attempts: [
        {
          attempt_id: 88,
          attempt_number: 2,
          attempt_date: '2026-12-20T10:00:00Z',
          marks_obtained: 31,
          total_marks: 40,
        },
        {
          attempt_id: 80,
          attempt_number: 1,
          attempt_date: '2026-12-19T10:00:00Z',
          marks_obtained: 22,
          total_marks: 40,
        },
      ],
    });
    const locked = item({
      item_id: 952,
      session_id: 201,
      item_type: 'notes_recap',
      title: 'Notes recap',
      locked: true,
      state: 'upcoming',
    });
    server.use(
      http.get(`${BASE}/sessions/201`, () => ok(rawSession({ session_id: 201, items: [test, locked] }))),
      http.get(`${API}/api/v4/assessments/crash-course/9/quiz/sets/12/overview`, () =>
        ok({
          duration_minutes: 60,
          total_questions: 10,
          total_marks: 40,
          sections: [{ question_type: 'short_answer', questions: 10, marks: 40, marks_each: 4, on_screen: false }],
        }),
      ),
    );
    navigation.pathname = '/cbse-crash-course/sessions/201/items/951';
    const { unmount } = renderCrash(<ItemScreen sessionId="201" itemId="951" />);
    // The task page is "Before you start" straight away, with the last score and the attempts.
    expect(await screen.findByRole('heading', { level: 1, name: 'Before you start' })).toBeInTheDocument();
    expect(screen.getByText(/Mock exam/)).toBeInTheDocument();
    expect(screen.getByText('31/40')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Review answers' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'I have read the instructions' }));
    expect(screen.getAllByRole('link', { name: 'Start exam' })[0]).toHaveAttribute(
      'href',
      '/cbse-crash-course/tests/quiz/12',
    );
    await userEvent.click(screen.getByRole('button', { name: /Your attempts/ }));
    const drawer = within(await screen.findByRole('dialog', { name: 'Your attempts' }));
    expect(drawer.getByText('22/40')).toBeInTheDocument();
    expect(drawer.getAllByRole('link', { name: 'Review attempt' })[1]).toHaveAttribute(
      'href',
      '/cbse-crash-course/tests/quiz/result/80',
    );
    await userEvent.keyboard('{Escape}');
    unmount();
    renderCrash(<ItemScreen sessionId="201" itemId="952" />);
    expect(await screen.findByText(/Opens at 12 AM on Day 20/)).toBeInTheDocument();
  });

  it('shows "Before you start" for a paper, in the shell, and starts only after the instructions are read', async () => {
    const paper = item({
      item_id: 961,
      session_id: 205,
      item_type: 'pyq_paper',
      title: 'The real CBSE 2025 Maths (Standard) paper, set 1.',
      content: { pyq_paper_id: 31 },
    });
    const second = item({ item_id: 962, session_id: 205, item_type: 'pyq_paper', content: { pyq_paper_id: 32 } });
    server.use(
      http.get(`${BASE}/sessions/205`, () =>
        ok(rawSession({ session_id: 205, step: 'paper', items: [paper, second], chapter: null })),
      ),
      http.get(`${API}/api/v4/assessments/crash-course/9/pyq/sets/31/overview`, () =>
        ok({
          duration_minutes: 180,
          total_questions: 38,
          total_marks: 80,
          sections: [
            { question_type: 'mcq', questions: 20, marks: 20, marks_each: 1, on_screen: true },
            { question_type: 'very_short_answer', questions: 5, marks: 10, marks_each: 2, on_screen: false },
            { question_type: 'case_based', questions: 3, marks: 12, marks_each: 4, on_screen: false },
          ],
        }),
      ),
    );
    navigation.pathname = '/cbse-crash-course/sessions/205/items/961';
    try {
      renderCrash(<ItemScreen sessionId="205" itemId="961" />);
      expect(await screen.findByRole('heading', { level: 1, name: 'Before you start' })).toBeInTheDocument();
      expect(screen.getByText(/Day 20 · Science · Previous year exam 1 of 2/)).toBeInTheDocument();
      expect(screen.getByText('The real CBSE 2025 Maths (Standard) paper, set 1.')).toBeInTheDocument();
      expect(screen.getByText('3 hours')).toBeInTheDocument();
      expect(screen.getAllByText('20 MCQs · 1 mark each')[0]).toBeInTheDocument();
      expect(screen.getAllByText('3 case studies · 4 marks each')[0]).toBeInTheDocument();
      expect(screen.getByText('80 marks')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Keep ready' })).toBeInTheDocument();
      // The session's task bar gives way to Not now / Start exam on phones.
      expect(screen.queryByRole('navigation', { name: 'Tasks of this session' })).not.toBeInTheDocument();
      // Never taken: no attempts button. A paper has no session page: Not now and the back link go to Today.
      expect(screen.queryByRole('button', { name: /Your attempts/ })).not.toBeInTheDocument();
      expect(screen.getAllByRole('link', { name: 'Not now' })[0]).toHaveAttribute(
        'href',
        '/cbse-crash-course/dashboard',
      );
      expect(screen.getByRole('link', { name: 'Today' })).toHaveAttribute('href', '/cbse-crash-course/dashboard');
      expect(screen.queryByRole('link', { name: 'Start exam' })).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('checkbox', { name: 'I have read the instructions' }));
      expect(screen.getAllByRole('link', { name: 'Start exam' })[0]).toHaveAttribute(
        'href',
        '/cbse-crash-course/tests/pyq/31',
      );
    } finally {
      navigation.pathname = '/';
    }
  });

  it('opens a paper session straight on its first paper not done yet', async () => {
    const done = item({
      item_id: 971,
      session_id: 207,
      item_type: 'pyq_paper',
      state: 'done',
      content: { pyq_paper_id: 41 },
    });
    const next = item({
      item_id: 972,
      session_id: 207,
      item_type: 'pyq_paper',
      state: 'today',
      content: { pyq_paper_id: 42 },
    });
    server.use(
      http.get(`${BASE}/sessions/207`, () =>
        ok(rawSession({ session_id: 207, step: 'paper', items: [done, next], chapter: null })),
      ),
    );
    renderCrash(<SessionScreen sessionId="207" />);
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/cbse-crash-course/sessions/207/items/972'));
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });

  it('lists a session’s tasks with its Today bar', async () => {
    server.use(http.get(`${BASE}/sessions/202`, () => ok(rawSession())));
    renderCrash(<SessionScreen sessionId="202" />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Carbon and its Compounds' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Play video 3' })[0]).toHaveAttribute(
      'href',
      '/cbse-crash-course/sessions/202/items/903',
    );
    expect(screen.getByText('Today 2 of 3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Social Science' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/sessions/203',
    );
  });
});

describe('Done screens and lists', () => {
  it('celebrates a session and a day', async () => {
    server.use(http.get(`${BASE}/sessions/202`, () => ok(rawSession({ state: 'done' }))));
    const { unmount } = renderCrash(<SessionDoneScreen sessionId="202" />);
    expect(await screen.findByRole('heading', { name: 'Science done for today' })).toBeInTheDocument();
    expect(screen.getByText('Science done. 2 of 3 subjects done today.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start Social Science' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/chapter/66',
    );
    unmount();

    renderCrash(<DayDoneScreen dayNumber="20" />);
    expect(screen.getByRole('heading', { name: 'Day 20 done' })).toBeInTheDocument();
    expect(screen.getByText('All 3 sessions · 2 hr')).toBeInTheDocument();
    expect(screen.getByText('days in a row')).toBeInTheDocument();
    expect(screen.getByText('Glimpses of India')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cover a catch-up session' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/sessions/11/items/111',
    );
  });

  it('lists catch up, chapter tests and progress', async () => {
    server.use(
      http.get(`${BASE}/catch-up`, () =>
        ok({
          count: 3,
          joined_day: 10,
          picked_before_join: 2,
          missed_since_join: 1,
          groups: [
            {
              day_number: 1,
              plan_date: '2026-12-01',
              sessions: [
                sessionCard({
                  session_id: 11,
                  day_number: 1,
                  plan_date: '2026-12-01',
                  state: 'catch_up',
                  items_done: 0,
                  next_item_id: 111,
                }),
              ],
            },
            {
              day_number: 2,
              plan_date: '2026-12-02',
              sessions: [
                sessionCard({
                  session_id: 12,
                  day_number: 2,
                  plan_date: '2026-12-02',
                  subject: MATHS,
                  state: 'catch_up',
                }),
              ],
            },
            {
              day_number: 19,
              plan_date: '2026-12-19',
              sessions: [
                sessionCard({
                  session_id: 19,
                  day_number: 19,
                  plan_date: '2026-12-19',
                  subject: { subject_id: 5, name: 'Hindi', short: 'Hi' },
                  state: 'catch_up',
                  items_done: 0,
                  next_item_id: 191,
                }),
              ],
            },
          ],
        }),
      ),
      http.get(`${BASE}/chapter-tests`, () =>
        ok({
          taken: 1,
          tests: [
            {
              ...item({
                item_id: 1,
                item_type: 'chapter_test',
                state: 'done',
                result: { marks_obtained: 31, total_marks: 40, attempt_id: 5 },
              }),
              chapter_name: 'Nationalism in India',
              subject: { subject_id: 3, name: 'Social Science' },
              day_number: 19,
              open_until_day: 60,
            },
            {
              ...item({ item_id: 2, item_type: 'chapter_test', state: 'today' }),
              chapter_name: 'Arithmetic Progressions',
              subject: MATHS,
              day_number: 20,
              open_until_day: 61,
            },
            {
              ...item({ item_id: 3, item_type: 'chapter_test', state: 'upcoming', locked: true }),
              chapter_name: 'Triangles',
              subject: MATHS,
              day_number: 24,
              open_until_day: 63,
            },
          ],
        }),
      ),
    );
    const first = renderCrash(<CatchUpScreen />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Catch up' })).toBeInTheDocument();
    expect(screen.getByText(/^3 sessions · open till /)).toBeInTheDocument();
    // This week's missed sessions first (newest first), then the earlier ones; the very first Start is filled.
    const week = screen.getByRole('region', { name: 'Missed this week' });
    expect(within(week).getByRole('link', { name: 'Start Hindi, Day 19' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/sessions/19/items/191',
    );
    const earlier = screen.getByRole('region', { name: 'Earlier' });
    expect(within(earlier).getByText('2 sessions')).toBeInTheDocument();
    expect(within(earlier).getByRole('link', { name: 'Continue Maths, Day 2' })).toBeInTheDocument();
    expect(within(earlier).getByRole('link', { name: 'Start Science, Day 1' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/sessions/11/items/111',
    );
    expect(screen.getAllByRole('link', { name: 'Buy Topper · ₹999' })[0]).toBeInTheDocument();
    // Phones: the sheet with ✕ and "Start Hindi".
    expect(screen.getByRole('heading', { name: 'Catch up · 3 sessions' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Close' })).toHaveAttribute('href', '/cbse-crash-course/dashboard');
    expect(screen.getByRole('link', { name: 'Start Hindi' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/sessions/19/items/191',
    );
    first.unmount();

    const second = renderCrash(<ChapterTestsScreen />);
    expect(await screen.findByText('1 taken · 3 in the plan')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Nationalism in India: 31 of 40' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/tests/quiz/result/5',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Maths' }));
    expect(screen.queryByText('Nationalism in India')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start' })).toBeInTheDocument();
    second.unmount();

    renderCrash(<ProgressScreen />);
    expect(screen.getByRole('heading', { name: 'Your progress' })).toBeInTheDocument();
    expect(screen.getByText('8 sessions to catch up')).toBeInTheDocument();
    expect(screen.queryByText(/Weekly streak|of 7 days|in a row/)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Recent mock exams' })).not.toBeInTheDocument();
  });
});

describe('Shell', () => {
  it('shows the plan card, navigation and tier (no streak); the phone bar', () => {
    server.use(...noGoals);
    navigation.pathname = '/cbse-crash-course/dashboard';
    renderCrash(
      <>
        <CrashSidebar collapsed={false} onToggle={() => undefined} />
        <CrashBottomBar />
      </>,
    );
    const sidebar = screen.getByRole('complementary', { name: 'Crash course' });
    expect(within(sidebar).getByText('Final Over 2027 · 60-day plan')).toBeInTheDocument();
    expect(within(sidebar).getByText('Day 20 of 65')).toBeInTheDocument();
    expect(within(sidebar).getByText('58 days to your first board paper')).toBeInTheDocument();
    expect(within(sidebar).getByRole('link', { name: 'Catch up · 8' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/catch-up',
    );
    expect(within(sidebar).getByRole('link', { name: 'Full calendar' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/plan',
    );
    expect(within(sidebar).queryByRole('link', { name: /Papers|Chapter tests/ })).not.toBeInTheDocument();
    expect(within(sidebar).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
    expect(within(sidebar).queryByText(/Weekly streak|of 7 days/)).not.toBeInTheDocument();
    expect(within(sidebar).getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument();
    expect(within(sidebar).getByRole('link', { name: /Upgrade to Topper/ })).toHaveAttribute(
      'href',
      `/purchase?exam=cbse-crash-course&CLASSID=${PROGRAM}`,
    );
    const bar = screen.getByRole('navigation', { name: 'Main' });
    expect(within(bar).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    expect(within(bar).getByRole('link', { name: 'Ask Socrates' })).toHaveAttribute(
      'href',
      '/cbse-crash-course/doubt-solver',
    );
    expect(within(bar).getByRole('link', { name: 'Stats' })).toHaveAttribute('href', '/cbse-crash-course/progress');
    // The Exam tab is shown but disabled (user, 2026-12-07): not a link to the chapter tests.
    const examTab = within(bar).getByRole('link', { name: 'Exam (not available)' });
    expect(examTab).toHaveAttribute('aria-disabled', 'true');
    expect(examTab).not.toHaveAttribute('href');
    navigation.pathname = '/';
  });

  it('hides the tab bar on pages with their own bottom bar', () => {
    const slug = 'cbse-crash-course';
    expect(hasOwnBottomBar(`/${slug}/catch-up`, slug)).toBe(true);
    expect(hasOwnBottomBar(`/${slug}/chapter/55`, slug)).toBe(true);
    expect(hasOwnBottomBar(`/${slug}/sessions/201`, slug)).toBe(true);
    expect(hasOwnBottomBar(`/${slug}/sessions/201/items/903`, slug)).toBe(true);
    expect(hasOwnBottomBar(`/${slug}/sessions/201/done`, slug)).toBe(false);
    expect(hasOwnBottomBar(`/${slug}/dashboard`, slug)).toBe(false);
    navigation.pathname = `/${slug}/catch-up`;
    renderCrash(<CrashBottomBar />);
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
    navigation.pathname = '/';
  });

  it('collapses to icons', async () => {
    server.use(...noGoals);
    renderCrash(<CrashSidebar collapsed onToggle={() => undefined} />);
    expect(screen.getByRole('link', { name: 'Full calendar' })).toBeInTheDocument();
    expect(screen.queryByText('Day 20 of 65')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Basic plan · Upgrade to Topper' })).toHaveAttribute(
      'href',
      expect.stringContaining('CLASSID='),
    );
    await act(async () => undefined);
  });
});

describe('Starting the plan and the Topper offer', () => {
  it('starts Basic on the plan on sale when the program has no plan yet, then shows the page', async () => {
    const bodies: unknown[] = [];
    let enrolled = false;
    server.use(
      crashPlans(),
      http.get(`${BASE}/today`, () =>
        enrolled
          ? ok(rawToday())
          : HttpResponse.json(
              { success: false, code: 'NOT_ENROLLED', message: 'Not enrolled', data: null },
              { status: 404 },
            ),
      ),
      http.post(`${BASE}/enrol`, async ({ request }) => {
        bodies.push(await request.json());
        enrolled = true;
        return ok({ enrollment: { duration_months: 2, plan_id: 1, joined_on: '2026-12-20', joined_day: 20 } });
      }),
    );
    renderCrash(
      <CrashGate exam={CRASH_EXAM}>
        <p>Inside the plan</p>
      </CrashGate>,
    );
    expect(await screen.findByText('Inside the plan')).toBeInTheDocument();
    expect(bodies).toEqual([{}]);
  });

  it('says so when no plan is open for joining', async () => {
    server.use(
      crashPlans(),
      http.get(`${BASE}/today`, () =>
        HttpResponse.json(
          { success: false, code: 'NOT_ENROLLED', message: 'Not enrolled', data: null },
          { status: 404 },
        ),
      ),
      http.post(`${BASE}/enrol`, () =>
        HttpResponse.json(
          { success: false, code: 'PLAN_NOT_OFFERED', message: 'Not open', data: null },
          { status: 400 },
        ),
      ),
    );
    renderCrash(
      <CrashGate exam={CRASH_EXAM}>
        <p>Inside the plan</p>
      </CrashGate>,
    );
    expect(await screen.findByText(`${CRASH_EXAM.label} isn't open for joining today`)).toBeInTheDocument();
    expect(screen.queryByText('Inside the plan')).not.toBeInTheDocument();
  });

  it('offers Topper to a Basic student once a day on the dashboard', async () => {
    const first = renderCrash(<TodayScreen />, { topperOffer: true });
    const dialog = await screen.findByRole('dialog', { name: 'Upgrade to Topper' });
    expect(dialog).toHaveTextContent('Final Over 2027 · Class 10 · you are on Basic');
    expect(dialog).toHaveTextContent('Your 65-day plan stays as it is.');
    const table = within(dialog).getByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Basic now' })).toBeInTheDocument();
    const catchUp = within(table).getByRole('row', { name: /Catch up/ });
    expect(catchUp).toHaveTextContent('Not included');
    expect(catchUp).toHaveTextContent('All');
    expect(within(table).getByRole('row', { name: /Ask Socrates/ })).toHaveTextContent('50 a day');
    expect(dialog).toHaveTextContent('One payment for your 65-day plan · valid till 30 Apr 2027');
    expect(within(dialog).getByRole('link', { name: 'Upgrade to Topper · ₹999' })).toHaveAttribute(
      'href',
      `/purchase?exam=cbse-crash-course&CLASSID=${PROGRAM}`,
    );
    expect(dialog).toHaveTextContent('You pay on the next step, where coupons apply.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    first.unmount();

    // Same day: not again (renderCrash with topperOffer: false would mark it seen; here it was stored by the screen).
    expect(localStorage.getItem(`prepzy-crash-topper-offer-${CRASH_EXAM.examId}-${PROGRAM}`)).toBe('2026-12-20');
  });

  it('keeps offering Topper until it is closed, even when the dashboard re-mounts', async () => {
    const first = renderCrash(<TodayScreen />, { topperOffer: true });
    expect(await screen.findByRole('dialog', { name: 'Upgrade to Topper' })).toBeInTheDocument();
    expect(localStorage.getItem(`prepzy-crash-topper-offer-${CRASH_EXAM.examId}-${PROGRAM}`)).toBeNull();
    first.unmount();
    renderCrash(<TodayScreen />, { topperOffer: true });
    const dialog = await screen.findByRole('dialog', { name: 'Upgrade to Topper' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(localStorage.getItem(`prepzy-crash-topper-offer-${CRASH_EXAM.examId}-${PROGRAM}`)).toBe('2026-12-20');
  });

  it('never offers Topper to a Topper student', async () => {
    renderCrash(<TodayScreen />, {
      topperOffer: true,
      today: todayData({ subscription: { tier: 'topper', topper_price: null, access_end_date: '2027-04-30' } }),
    });
    await act(async () => undefined);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Basic limit sheet', () => {
  it('words the 429 like the design', () => {
    expect(limitLine({ limit: 1, used: 1 })).toBe(
      'Basic covers 1 question set a day. This is your second today. It opens again at 5 AM.',
    );
    expect(limitLine({ limit: 3, used: 3 })).toBe(
      'Basic covers 3 question sets a day. This is your fourth today. It opens again at 5 AM.',
    );
    expect(limitLine(undefined)).toBe("You've used today's Basic sets. It opens again at 5 AM.");
  });

  it('opens on a 429 with the Topper offer, Buy Topper and Do it tomorrow', async () => {
    server.use(
      crashPlans(),
      http.get(`${BASE}/today`, () => ok(rawToday())),
      http.get(`${API}/api/limited`, () =>
        HttpResponse.json(
          { success: false, code: 'FEATURE_LIMIT_REACHED', message: 'Limit', details: { limit: 1, used: 1 } },
          { status: 429 },
        ),
      ),
    );
    function Page() {
      useCrashUpgrade(CRASH_EXAM);
      return <LimitDialog />;
    }
    renderCrash(<Page />);
    await waitFor(() => expect(useUpgradeTarget.getState().target?.view).toBeDefined());
    await act(() => apiClient.get('/api/limited').catch(() => undefined));
    const sheet = await screen.findByRole('dialog', { name: "Today's Basic limit is used" });
    expect(sheet).toHaveTextContent('Basic covers 1 question set a day. This is your second today.');
    expect(await within(sheet).findByRole('link', { name: 'Buy Topper · ₹999' })).toHaveAttribute(
      'href',
      expect.stringContaining(`CLASSID=${PROGRAM}`),
    );
    await userEvent.click(within(sheet).getByRole('button', { name: 'Do it tomorrow' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Back buttons', () => {
  it('go to the previous page when there is one, else to their own page', async () => {
    const nav = window as { navigation?: unknown };
    nav.navigation = { canGoBack: true };
    try {
      const first = renderCrash(<BackLink href="/cbse-crash-course/chapter/5">Social Science</BackLink>);
      await userEvent.click(screen.getByRole('link', { name: 'Social Science' }));
      expect(navigation.back).toHaveBeenCalledTimes(1);
      first.unmount();

      nav.navigation = { canGoBack: false };
      navigation.back.mockClear();
      renderCrash(<BackLink href="/cbse-crash-course/chapter/5">Social Science</BackLink>);
      const link = screen.getByRole('link', { name: 'Social Science' });
      expect(link).toHaveAttribute('href', '/cbse-crash-course/chapter/5');
      fireEvent.click(link);
      expect(navigation.back).not.toHaveBeenCalled();
    } finally {
      delete nav.navigation;
    }
  });
});

describe('Copy helpers', () => {
  it('counts questions', () => {
    expect(countsLine({ total: 24, gotIt: 22, notYet: 2, right: 0, wrong: 0 }, true)).toBe(
      '24 questions · 22 got it, 2 not yet',
    );
    expect(countsLine({ total: 38, gotIt: 0, notYet: 0, right: 31, wrong: 0 }, false)).toBe('38 questions · 31 right');
    expect(countsLine({ total: 1, gotIt: 0, notYet: 0, right: 0, wrong: 0 }, true)).toBe('1 question');
  });
});
