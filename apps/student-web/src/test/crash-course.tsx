import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactElement, ReactNode } from 'react';
import { toToday, type TodayData } from '@/features/crash-course/api';
import { CrashContext } from '@/features/crash-course/hooks';
import { CATEGORY_DEFAULTS, type ExamConfig } from '@/shared/config/exams';
import { ExamProvider } from '@/shared/hooks/use-exam';
import { createTestQueryClient } from './render';
import { API } from './server';

/** A crash course exam as the app builds it from GET /api/v4/exams (category crash-course, no registry entry). */
export const CRASH_EXAM: ExamConfig = {
  slug: 'cbse-crash-course',
  examSlice: 'cbse-crash-course',
  label: 'CBSE Crash Course',
  category: 'crash-course',
  examId: 9,
  ...CATEGORY_DEFAULTS['crash-course'],
};

export const CRASH_CATALOG_ROW = {
  exam_id: 9,
  exam_name: 'CBSE Crash Course',
  exam_slice: 'cbse-crash-course',
  category: 'crash-course',
};

export const PROGRAM = 31;
export const BASE = `${API}/api/v4/crash-course/crash-course/9/programs/${PROGRAM}`;

const subject = (id: number, name: string, short: string) => ({ subject_id: id, name, short, image: null });
export const MATHS = subject(1, 'Maths', 'Ma');
export const SCIENCE = subject(2, 'Science', 'Sc');
export const SOCIAL = subject(3, 'Social Science', 'SS');

export const sessionCard = (overrides: Record<string, unknown> = {}) => ({
  session_id: 202,
  day_number: 20,
  plan_date: '2026-12-20',
  sort_order: 2,
  subject: SCIENCE,
  step: 'learn',
  chapter: {
    plan_chapter_id: 44,
    module_id: 404,
    course_id: 40,
    name: 'Carbon and its Compounds',
    chapter_number: 4,
    marks: 7,
  },
  title: 'Carbon and its Compounds',
  summary: '4 video lessons and notes',
  duration_minutes: 45,
  state: 'in_progress',
  locked: false,
  items_done: 2,
  items_total: 5,
  progress_label: '2 of 4 videos',
  next_item_id: 903,
  ...overrides,
});

export const item = (overrides: Record<string, unknown> = {}) => ({
  item_id: 901,
  session_id: 202,
  sort_order: 1,
  item_type: 'lecture_video',
  title: 'Bonding in carbon: the covalent bond',
  subtitle: 'Video 1 · 12 min',
  duration_minutes: 12,
  state: 'done',
  locked: false,
  content: { lecture_id: 7001 },
  result: null,
  ...overrides,
});

export const LEARN_ITEMS = [
  item(),
  item({
    item_id: 902,
    sort_order: 2,
    title: 'Allotropes of carbon',
    subtitle: 'Video 2 · 9 min',
    content: { lecture_id: 7002 },
  }),
  item({
    item_id: 903,
    sort_order: 3,
    title: 'Saturated and unsaturated compounds',
    subtitle: 'Video 3 · 4 min left',
    state: 'in_progress',
    content: { lecture_id: 7003 },
  }),
  item({
    item_id: 904,
    sort_order: 4,
    title: 'Functional groups and homologous series',
    subtitle: 'Video 4 · 13 min',
    state: 'today',
    content: { lecture_id: 7004 },
  }),
  item({
    item_id: 905,
    sort_order: 5,
    item_type: 'chapter_notes',
    title: 'Chapter notes',
    subtitle: '6 min read',
    duration_minutes: 6,
    state: 'today',
    content: { course_id: 40, module_id: 404 },
  }),
];

export const TODAY_SESSIONS = [
  sessionCard({
    session_id: 201,
    sort_order: 1,
    subject: MATHS,
    step: 'board_questions',
    chapter: {
      plan_chapter_id: 55,
      module_id: 505,
      course_id: 50,
      name: 'Arithmetic Progressions',
      chapter_number: 5,
      marks: 8,
    },
    title: 'Arithmetic Progressions',
    summary: '38 previous-year questions',
    duration_minutes: 40,
    state: 'done',
    items_done: 1,
    items_total: 1,
    progress_label: null,
    next_item_id: null,
  }),
  sessionCard(),
  sessionCard({
    session_id: 203,
    sort_order: 3,
    subject: SOCIAL,
    step: 'practise',
    chapter: {
      plan_chapter_id: 66,
      module_id: 606,
      course_id: 60,
      name: 'Nationalism in India',
      chapter_number: 2,
      marks: 6,
    },
    title: 'Nationalism in India',
    summary: '14 NCERT questions',
    duration_minutes: 35,
    state: 'today',
    items_done: 0,
    items_total: 1,
    progress_label: null,
    next_item_id: 931,
  }),
];

export const rawToday = (overrides: Record<string, unknown> = {}) => ({
  today: '2026-12-20',
  plan: {
    plan_id: 1,
    title: '60-day plan',
    brand: 'Final Over 2027',
    duration_months: 2,
    total_days: 65,
    start_date: '2026-12-01',
    end_date: '2027-02-03',
    day_number: 20,
    days_to_day_one: 0,
    week_number: 3,
    total_weeks: 10,
    phases: { chapters_end_day: 52, papers_start_day: 53, revision_start_day: 63 },
    first_exam_date: '2027-02-16',
    days_to_first_exam: 58,
  },
  week: {
    start_date: '2026-12-14',
    end_date: '2026-12-20',
    week_number: 3,
    days: [
      { day_number: 14, plan_date: '2026-12-14', state: 'done', done: 2, total: 2 },
      { day_number: 15, plan_date: '2026-12-15', state: 'done', done: 3, total: 3 },
      { day_number: 16, plan_date: '2026-12-16', state: 'partial', done: 1, total: 2 },
      { day_number: 17, plan_date: '2026-12-17', state: 'done', done: 2, total: 2 },
      { day_number: 18, plan_date: '2026-12-18', state: 'done', done: 2, total: 2 },
      { day_number: 19, plan_date: '2026-12-19', state: 'partial', done: 1, total: 2 },
      { day_number: 20, plan_date: '2026-12-20', state: 'today', done: 1, total: 3 },
    ],
  },
  sessions_done_total: 20,
  today_sessions: TODAY_SESSIONS,
  today_minutes: 120,
  tomorrow: {
    day_number: 21,
    plan_date: '2026-12-21',
    sessions: [
      { subject: subject(4, 'English', 'En'), step: 'learn', title: 'Glimpses of India' },
      { subject: subject(5, 'Hindi', 'Hi'), step: 'practise', title: 'बालगोबिन भगत' },
    ],
  },
  catch_up: {
    count: 8,
    joined_day: 10,
    picked_before_join: 6,
    missed_since_join: 2,
    top: [
      sessionCard({
        session_id: 11,
        day_number: 1,
        plan_date: '2026-12-01',
        subject: MATHS,
        chapter: {
          plan_chapter_id: 1,
          module_id: 101,
          course_id: 50,
          name: 'Real Numbers',
          chapter_number: 1,
          marks: 6,
        },
        title: 'Real Numbers',
        state: 'catch_up',
        items_done: 0,
        next_item_id: 111,
      }),
    ],
  },
  marks: { covered: 96, in_plan: 330, total: 400 },
  recent_tests: [
    {
      item_id: 990,
      chapter_name: 'Nationalism in India',
      subject_name: 'Social Science',
      day_number: 19,
      marks_obtained: 31,
      total_marks: 40,
      attempt_id: 7777,
    },
  ],
  tests_taken: 9,
  streak: {
    week: ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((weekday, i) => ({
      date: `2026-12-${14 + i}`,
      weekday,
      done: [0, 1, 3].includes(i),
      is_today: i === 6,
    })),
    days_this_week: 3,
    days_in_a_row: 8,
  },
  subscription: { tier: 'basic', topper_price: 999, access_end_date: '2027-04-30' },
  ...overrides,
});

export const rawSession = (overrides: Record<string, unknown> = {}) => ({
  ...sessionCard(),
  items: LEARN_ITEMS,
  today_bar: {
    index: 2,
    total: 3,
    prev: { session_id: 201, subject_name: 'Maths' },
    next: { session_id: 203, subject_name: 'Social Science' },
  },
  ...overrides,
});

export const ok = (data: unknown) => HttpResponse.json({ success: true, message: 'OK', data });

/** The student's crash plan (Basic) for the program, as GET /student/plans/active answers. */
export const crashPlans = (
  plans: unknown[] = [
    { plan_id: 77, class_id: PROGRAM, class_name: 'Class 10 Crash Course', duration_months: 0, status: 'active' },
  ],
) => http.get(`${API}/api/v4/student/plans/active`, () => ok({ plans }));

/** Today's data as the screens get it from the gate. */
export const todayData = (overrides: Record<string, unknown> = {}): TodayData => toToday(rawToday(overrides));

/**
 * Renders a crash screen inside the gate's context (exam, program, today), without the shell. The daily Topper offer
 * on Today counts as already shown unless `topperOffer` is set.
 */
export function renderCrash(
  ui: ReactElement,
  { today = todayData(), topperOffer = false }: { today?: TodayData; topperOffer?: boolean } = {},
) {
  const offerKey = `prepzy-crash-topper-offer-${CRASH_EXAM.examId}-${PROGRAM}`;
  if (topperOffer) localStorage.removeItem(offerKey);
  else localStorage.setItem(offerKey, today.today);
  const queryClient = createTestQueryClient();
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <ExamProvider value={CRASH_EXAM}>
          <CrashContext.Provider
            value={{ exam: CRASH_EXAM, classId: PROGRAM, className: 'Class 10 Crash Course', today }}
          >
            {children}
          </CrashContext.Provider>
        </ExamProvider>
      </QueryClientProvider>
    );
  }
  return { queryClient, ...render(ui, { wrapper: Wrapper }) };
}
