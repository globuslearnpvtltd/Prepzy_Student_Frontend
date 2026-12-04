import { assessmentsApiBase, type ExamRef } from '@/shared/config/exams';
import { apiClient } from '@/shared/lib/api-client';
import { isApiError } from '@/shared/lib/errors';
import { assertOk } from '@/shared/lib/unwrap';

/**
 * Crash course API (`/api/v4/crash-course/:category/:examId/programs/:classId/...`, contract in
 * Prepzy_Documents/crash-course/STUDENT_API.md). The responses are mapped to camelCase here; every number and date the
 * screens show comes from the server ("today" too: plan logic never uses the browser's clock).
 */

type Envelope<T> = { success?: boolean; message?: string; data?: T };
type Raw = Record<string, unknown>;

/* --------------------------------- helpers --------------------------------- */

const num = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
const numOrNull = (value: unknown) =>
  value === null || value === undefined || value === '' ? null : Number.isFinite(Number(value)) ? Number(value) : null;
const str = (value: unknown) =>
  typeof value === 'string' ? value : value === null || value === undefined ? '' : String(value);
const strOrNull = (value: unknown) => (typeof value === 'string' && value.trim() ? value : null);
const obj = (value: unknown): Raw =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : {};
const list = (value: unknown): Raw[] =>
  Array.isArray(value) ? value.filter((v): v is Raw => !!v && typeof v === 'object') : [];
const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  (options as readonly string[]).includes(str(value)) ? (str(value) as T) : fallback;

/* ---------------------------------- types ---------------------------------- */

export const STATES = ['done', 'today', 'catch_up', 'missed', 'in_progress', 'upcoming'] as const;
/** done · today · catch_up (past, on the list) · missed (past, open, not suggested) · in_progress · upcoming (future, locked). */
export type CrashState = (typeof STATES)[number];

export const STEPS = ['learn', 'practise', 'board_questions', 'revise', 'paper', 'subject_revise'] as const;
export type Step = (typeof STEPS)[number];

export const ITEM_TYPES = [
  'lecture_video',
  'summary_video',
  'chapter_notes',
  'ncert_questions',
  'chapter_pyq',
  'chapter_test',
  'notes_recap',
  'ncert_not_yet',
  'pyq_wrong',
  'pyq_mixed_timed',
  'mock_paper',
  'pyq_paper',
] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

export type DayState = 'done' | 'partial' | 'today' | 'upcoming' | 'missed';

export interface Subject {
  subjectId: number;
  name: string;
  /** "Ma", "Sc", "SS": server-made. */
  short: string;
  image: string | null;
}

export interface SessionChapter {
  planChapterId: number;
  moduleId: number;
  courseId: number;
  name: string;
  chapterNumber: number | null;
  marks: number;
}

export interface SessionCard {
  sessionId: number;
  dayNumber: number;
  planDate: string;
  sortOrder: number;
  subject: Subject;
  step: Step;
  chapter: SessionChapter | null;
  title: string;
  summary: string;
  durationMinutes: number | null;
  state: CrashState;
  locked: boolean;
  itemsDone: number;
  itemsTotal: number;
  progressLabel: string | null;
  nextItemId: number | null;
}

export interface ItemContent {
  lectureId: number | null;
  courseId: number | null;
  moduleId: number | null;
  noteId: number | null;
  assessmentId: number | null;
  mockSetId: number | null;
  pyqPaperId: number | null;
  questionCount: number | null;
}

export interface ItemResult {
  marksObtained: number;
  totalMarks: number;
  attemptId: number;
}

/** One attempt of a chapter test / paper since joining ("Your attempts"). */
export interface ItemAttempt extends ItemResult {
  attemptNumber: number;
  attemptDate: string | null;
}

export interface Item {
  itemId: number;
  sessionId: number;
  sortOrder: number;
  itemType: ItemType;
  title: string;
  subtitle: string | null;
  durationMinutes: number | null;
  state: CrashState;
  locked: boolean;
  content: ItemContent;
  result: ItemResult | null;
  /** Chapter tests / papers: every attempt since joining, newest first; else empty. */
  attempts: ItemAttempt[];
}

export interface PlanPhases {
  chaptersEndDay: number;
  papersStartDay: number;
  revisionStartDay: number;
}

export interface PlanInfo {
  planId: number;
  title: string;
  brand: string;
  durationMonths: number;
  totalDays: number;
  startDate: string;
  endDate: string;
  /** Today's day; 0 before Day 1. */
  dayNumber: number;
  daysToDayOne: number;
  weekNumber: number;
  totalWeeks: number;
  phases: PlanPhases;
  firstExamDate: string | null;
  daysToFirstExam: number | null;
}

export interface WeekDay {
  dayNumber: number;
  planDate: string;
  state: DayState;
  done: number;
  total: number;
}

export interface CatchUpSummary {
  count: number;
  joinedDay: number;
  pickedBeforeJoin: number;
  missedSinceJoin: number;
}

export interface RecentTest {
  itemId: number;
  chapterName: string;
  subjectName: string;
  dayNumber: number;
  marksObtained: number;
  totalMarks: number;
  attemptId: number;
}

export interface Streak {
  week: { date: string; weekday: string; done: boolean; isToday: boolean }[];
  daysThisWeek: number;
  daysInARow: number;
}

export interface Subscription {
  tier: 'basic' | 'topper';
  topperPrice: number | null;
  accessEndDate: string;
}

export interface Marks {
  covered: number;
  inPlan: number;
  total: number | null;
}

export interface TodayData {
  today: string;
  plan: PlanInfo;
  week: { startDate: string; endDate: string; weekNumber: number; days: WeekDay[] };
  sessionsDoneTotal: number;
  todaySessions: SessionCard[];
  todayMinutes: number;
  tomorrow: { dayNumber: number; planDate: string; sessions: { subject: Subject; step: Step; title: string }[] } | null;
  catchUp: CatchUpSummary & { top: SessionCard[] };
  marks: Marks;
  recentTests: RecentTest[];
  testsTaken: number;
  streak: Streak;
  subscription: Subscription;
}

export interface Program {
  classId: number;
  className: string;
  enrolled: boolean;
}

export interface Enrollment {
  durationMonths: number;
  planId: number;
  joinedOn: string;
  joinedDay: number;
}

export interface PlanDaySession {
  sessionId: number;
  subject: Subject;
  step: Step;
  title: string;
  state: CrashState;
  chip: string;
}

export interface PlanDay {
  dayNumber: number;
  planDate: string;
  dayType: string;
  weekNumber: number;
  state: CrashState;
  locked: boolean;
  sessions: PlanDaySession[];
}

export interface SubjectMark {
  sessionId: number;
  dayNumber: number;
  state: CrashState;
}

export interface PlanSubjectChapter {
  planChapterId: number;
  name: string;
  chapterNumber: number | null;
  marks: number;
  firstDay: number;
  lastDay: number;
  reviseDay: number | null;
  sessions: (SubjectMark & { step: Step })[];
}

export interface PlanSubject {
  subject: Subject;
  chaptersInPlan: number;
  chaptersTotal: number;
  sessions: number;
  chapters: PlanSubjectChapter[];
  papers: SubjectMark[];
  revisions: SubjectMark[];
}

export interface FullPlan {
  today: string;
  plan: PlanInfo;
  days: PlanDay[];
  subjects: PlanSubject[];
}

export interface DayDetail {
  dayNumber: number;
  planDate: string;
  dayType: string;
  state: CrashState;
  locked: boolean;
  opensInDays: number;
  minutes: number;
  sessions: SessionWithItems[];
}

export type SessionWithItems = SessionCard & { items: Item[] };

export interface ChapterStep {
  step: Step;
  number: number;
  dayNumbers: number[];
  state: CrashState;
  locked: boolean;
  label: string;
  sessions: number[];
  items: Item[];
}

export interface TodayBarSession {
  sessionId: number;
  subject: Subject;
  step: Step;
  title: string;
  chapterId: number | null;
  state: CrashState;
}

export interface ChapterDetail {
  chapter: SessionChapter & {
    subject: Subject;
    firstDay: number;
    lastDay: number;
    reviseDay: number | null;
    locked: boolean;
    opensOn: string | null;
  };
  steps: ChapterStep[];
  chapterTest: Item | null;
  testOpenUntilDay: number | null;
  today: { dayNumber: number; sessions: TodayBarSession[] };
  subjectTests: { chapterName: string; dayNumber: number; marksObtained: number; totalMarks: number }[];
}

export interface TodayBar {
  index: number;
  total: number;
  prev: { sessionId: number; subjectName: string } | null;
  next: { sessionId: number; subjectName: string } | null;
}

export type SessionDetail = SessionWithItems & { todayBar: TodayBar | null };

export interface CatchUpList extends CatchUpSummary {
  groups: { dayNumber: number; planDate: string; sessions: SessionCard[] }[];
}

export type ChapterTest = Item & {
  chapterName: string;
  subject: Subject;
  dayNumber: number;
  openUntilDay: number | null;
};

export interface LeftOut {
  marksInPlan: number;
  totalMarks: number | null;
  chapters: { subject: Subject; name: string; chapterNumber: number | null; marks: number }[];
}

export interface ProgressOutcome {
  item: Item;
  sessionDone: boolean;
  dayDone: boolean;
  next: { itemId: number } | null;
  nextSession: SessionCard | null;
}

export type QuestionMark = 'got_it' | 'not_yet' | 'right' | 'wrong';

export interface Solution {
  correctOptionId: number | null;
  explanation: string | null;
  sampleAnswer: string | null;
}

export interface Question {
  questionId: number;
  number: number;
  questionType: string;
  isMcq: boolean;
  text: string;
  image: string | null;
  options: { optionId: number; text: string; image: string | null }[];
  marks: number | null;
  year: string | null;
  mark: QuestionMark | null;
  solution: Solution | null;
}

export interface QuestionCounts {
  total: number;
  gotIt: number;
  notYet: number;
  right: number;
  wrong: number;
}

export interface PracticeAttempt {
  attemptId: number;
  attemptNumber: number;
  attemptDate: string | null;
  totalQuestions: number;
  totalMarks: number;
  marksObtained: number;
}

export interface QuestionSet {
  item: Item;
  timedMinutes: number | null;
  questions: Question[];
  counts: QuestionCounts;
  /** The item in the test player (`practice`, set id = item id): an attempt in progress and the graded ones. */
  practice: { inProgress: boolean; attempts: PracticeAttempt[] };
}

export interface AnswerOutcome {
  mark: QuestionMark | null;
  solution: Solution | null;
  counts: QuestionCounts;
  item: Item;
  sessionDone: boolean;
  dayDone: boolean;
  nextSession: SessionCard | null;
}

export interface QuickCheck {
  questionId: number;
  text: string;
  image: string | null;
  options: { optionId: number; text: string; image: string | null }[];
}

/* --------------------------------- mappers --------------------------------- */

export const toSubject = (raw: unknown): Subject => {
  const s = obj(raw);
  return { subjectId: num(s.subject_id), name: str(s.name), short: str(s.short), image: strOrNull(s.image) };
};

const toState = (value: unknown): CrashState => oneOf(value, STATES, 'upcoming');
const toStep = (value: unknown): Step => oneOf(value, STEPS, 'learn');

const toChapter = (raw: unknown): SessionChapter | null => {
  if (!raw || typeof raw !== 'object') return null;
  const c = obj(raw);
  return {
    planChapterId: num(c.plan_chapter_id),
    moduleId: num(c.module_id),
    courseId: num(c.course_id),
    name: str(c.name),
    chapterNumber: numOrNull(c.chapter_number),
    marks: num(c.marks),
  };
};

export function toSessionCard(raw: unknown): SessionCard {
  const s = obj(raw);
  return {
    sessionId: num(s.session_id),
    dayNumber: num(s.day_number),
    planDate: str(s.plan_date),
    sortOrder: num(s.sort_order),
    subject: toSubject(s.subject),
    step: toStep(s.step),
    chapter: toChapter(s.chapter),
    title: str(s.title),
    summary: str(s.summary),
    durationMinutes: numOrNull(s.duration_minutes),
    state: toState(s.state),
    locked: s.locked === true,
    itemsDone: num(s.items_done),
    itemsTotal: num(s.items_total),
    progressLabel: strOrNull(s.progress_label),
    nextItemId: numOrNull(s.next_item_id),
  };
}

export function toItem(raw: unknown): Item {
  const i = obj(raw);
  const c = obj(i.content);
  const r = i.result && typeof i.result === 'object' ? obj(i.result) : null;
  return {
    itemId: num(i.item_id),
    sessionId: num(i.session_id),
    sortOrder: num(i.sort_order),
    itemType: oneOf(i.item_type, ITEM_TYPES, 'chapter_notes'),
    title: str(i.title),
    subtitle: strOrNull(i.subtitle),
    durationMinutes: numOrNull(i.duration_minutes),
    state: toState(i.state),
    locked: i.locked === true,
    content: {
      lectureId: numOrNull(c.lecture_id),
      courseId: numOrNull(c.course_id),
      moduleId: numOrNull(c.module_id),
      noteId: numOrNull(c.note_id),
      assessmentId: numOrNull(c.assessment_id),
      mockSetId: numOrNull(c.mock_set_id),
      pyqPaperId: numOrNull(c.pyq_paper_id),
      questionCount: numOrNull(c.question_count),
    },
    result: r
      ? { marksObtained: num(r.marks_obtained), totalMarks: num(r.total_marks), attemptId: num(r.attempt_id) }
      : null,
    attempts: list(i.attempts).map((a) => ({
      attemptId: num(a.attempt_id),
      attemptNumber: num(a.attempt_number),
      attemptDate: strOrNull(a.attempt_date),
      marksObtained: num(a.marks_obtained),
      totalMarks: num(a.total_marks),
    })),
  };
}

const toSessionWithItems = (raw: unknown): SessionWithItems => ({
  ...toSessionCard(raw),
  items: list(obj(raw).items).map(toItem),
});

export function toPlanInfo(raw: unknown): PlanInfo {
  const p = obj(raw);
  const phases = obj(p.phases);
  return {
    planId: num(p.plan_id),
    title: str(p.title),
    brand: str(p.brand),
    durationMonths: num(p.duration_months),
    totalDays: num(p.total_days),
    startDate: str(p.start_date),
    endDate: str(p.end_date),
    dayNumber: num(p.day_number),
    daysToDayOne: num(p.days_to_day_one),
    weekNumber: num(p.week_number),
    totalWeeks: num(p.total_weeks),
    phases: {
      chaptersEndDay: num(phases.chapters_end_day),
      papersStartDay: num(phases.papers_start_day),
      revisionStartDay: num(phases.revision_start_day),
    },
    firstExamDate: strOrNull(p.first_exam_date),
    daysToFirstExam: numOrNull(p.days_to_first_exam),
  };
}

const toCatchUpSummary = (raw: Raw): CatchUpSummary => ({
  count: num(raw.count),
  joinedDay: num(raw.joined_day),
  pickedBeforeJoin: num(raw.picked_before_join),
  missedSinceJoin: num(raw.missed_since_join),
});

export function toToday(raw: unknown): TodayData {
  const d = obj(raw);
  const week = obj(d.week);
  const catchUp = obj(d.catch_up);
  const marks = obj(d.marks);
  const streak = obj(d.streak);
  const sub = obj(d.subscription);
  const tomorrow = d.tomorrow && typeof d.tomorrow === 'object' ? obj(d.tomorrow) : null;
  return {
    today: str(d.today),
    plan: toPlanInfo(d.plan),
    week: {
      startDate: str(week.start_date),
      endDate: str(week.end_date),
      weekNumber: num(week.week_number),
      days: list(week.days).map((day) => ({
        dayNumber: num(day.day_number),
        planDate: str(day.plan_date),
        state: oneOf(day.state, ['done', 'partial', 'today', 'upcoming', 'missed'] as const, 'upcoming'),
        done: num(day.done),
        total: num(day.total),
      })),
    },
    sessionsDoneTotal: num(d.sessions_done_total),
    todaySessions: list(d.today_sessions).map(toSessionCard),
    todayMinutes: num(d.today_minutes),
    tomorrow: tomorrow
      ? {
          dayNumber: num(tomorrow.day_number),
          planDate: str(tomorrow.plan_date),
          sessions: list(tomorrow.sessions).map((s) => ({
            subject: toSubject(s.subject),
            step: toStep(s.step),
            title: str(s.title),
          })),
        }
      : null,
    catchUp: { ...toCatchUpSummary(catchUp), top: list(catchUp.top).map(toSessionCard) },
    marks: { covered: num(marks.covered), inPlan: num(marks.in_plan), total: numOrNull(marks.total) },
    recentTests: list(d.recent_tests).map((t) => ({
      itemId: num(t.item_id),
      chapterName: str(t.chapter_name),
      subjectName: str(t.subject_name),
      dayNumber: num(t.day_number),
      marksObtained: num(t.marks_obtained),
      totalMarks: num(t.total_marks),
      attemptId: num(t.attempt_id),
    })),
    testsTaken: num(d.tests_taken),
    streak: {
      week: list(streak.week).map((w) => ({
        date: str(w.date),
        weekday: str(w.weekday),
        done: w.done === true,
        isToday: w.is_today === true,
      })),
      daysThisWeek: num(streak.days_this_week),
      daysInARow: num(streak.days_in_a_row),
    },
    subscription: {
      tier: sub.tier === 'topper' ? 'topper' : 'basic',
      topperPrice: numOrNull(sub.topper_price),
      accessEndDate: str(sub.access_end_date),
    },
  };
}

const toEnrollment = (raw: unknown): Enrollment | null => {
  if (!raw || typeof raw !== 'object') return null;
  const e = obj(raw);
  return {
    durationMonths: num(e.duration_months),
    planId: num(e.plan_id),
    joinedOn: str(e.joined_on),
    joinedDay: num(e.joined_day),
  };
};

const toMark = (raw: Raw): SubjectMark => ({
  sessionId: num(raw.session_id),
  dayNumber: num(raw.day_number),
  state: toState(raw.state),
});

export function toFullPlan(raw: unknown): FullPlan {
  const d = obj(raw);
  return {
    today: str(d.today),
    plan: toPlanInfo(d.plan),
    days: list(d.days).map((day) => ({
      dayNumber: num(day.day_number),
      planDate: str(day.plan_date),
      dayType: str(day.day_type),
      weekNumber: num(day.week_number),
      state: toState(day.state),
      locked: day.locked === true,
      sessions: list(day.sessions).map((s) => ({
        sessionId: num(s.session_id),
        subject: toSubject(s.subject),
        step: toStep(s.step),
        title: str(s.title),
        state: toState(s.state),
        chip: str(s.chip),
      })),
    })),
    subjects: list(d.subjects).map((s) => ({
      subject: toSubject(s.subject),
      chaptersInPlan: num(s.chapters_in_plan),
      chaptersTotal: num(s.chapters_total),
      sessions: num(s.sessions),
      chapters: list(s.chapters).map((c) => ({
        planChapterId: num(c.plan_chapter_id),
        name: str(c.name),
        chapterNumber: numOrNull(c.chapter_number),
        marks: num(c.marks),
        firstDay: num(c.first_day),
        lastDay: num(c.last_day),
        reviseDay: numOrNull(c.revise_day),
        sessions: list(c.sessions).map((m) => ({ ...toMark(m), step: toStep(m.step) })),
      })),
      papers: list(s.papers).map(toMark),
      revisions: list(s.revisions).map(toMark),
    })),
  };
}

export function toDayDetail(raw: unknown): DayDetail {
  const d = obj(raw);
  return {
    dayNumber: num(d.day_number),
    planDate: str(d.plan_date),
    dayType: str(d.day_type),
    state: toState(d.state),
    locked: d.locked === true,
    opensInDays: num(d.opens_in_days),
    minutes: num(d.minutes),
    sessions: list(d.sessions).map(toSessionWithItems),
  };
}

export function toChapterDetail(raw: unknown): ChapterDetail {
  const d = obj(raw);
  const c = obj(d.chapter);
  const today = obj(d.today);
  return {
    chapter: {
      ...(toChapter(c) as SessionChapter),
      subject: toSubject(c.subject),
      firstDay: num(c.first_day),
      lastDay: num(c.last_day),
      reviseDay: numOrNull(c.revise_day),
      locked: c.locked === true,
      opensOn: strOrNull(c.opens_on),
    },
    steps: list(d.steps).map((s) => ({
      step: toStep(s.step),
      number: num(s.number),
      dayNumbers: Array.isArray(s.day_numbers) ? s.day_numbers.map(num) : [],
      state: toState(s.state),
      locked: s.locked === true,
      label: str(s.label),
      sessions: Array.isArray(s.sessions) ? s.sessions.map(num) : [],
      items: list(s.items).map(toItem),
    })),
    chapterTest: d.chapter_test && typeof d.chapter_test === 'object' ? toItem(d.chapter_test) : null,
    testOpenUntilDay: numOrNull(d.test_open_until_day),
    today: {
      dayNumber: num(today.day_number),
      sessions: list(today.sessions).map((s) => ({
        sessionId: num(s.session_id),
        subject: toSubject(s.subject),
        step: toStep(s.step),
        title: str(s.title),
        chapterId: numOrNull(s.chapter_id),
        state: toState(s.state),
      })),
    },
    subjectTests: list(d.subject_tests).map((t) => ({
      chapterName: str(t.chapter_name),
      dayNumber: num(t.day_number),
      marksObtained: num(t.marks_obtained),
      totalMarks: num(t.total_marks),
    })),
  };
}

const toBarLink = (raw: unknown) => {
  if (!raw || typeof raw !== 'object') return null;
  const b = obj(raw);
  return { sessionId: num(b.session_id), subjectName: str(b.subject_name) };
};

export function toSessionDetail(raw: unknown): SessionDetail {
  const d = obj(raw);
  const bar = d.today_bar && typeof d.today_bar === 'object' ? obj(d.today_bar) : null;
  return {
    ...toSessionWithItems(d),
    todayBar: bar
      ? { index: num(bar.index), total: num(bar.total), prev: toBarLink(bar.prev), next: toBarLink(bar.next) }
      : null,
  };
}

const toSolution = (raw: unknown): Solution | null => {
  if (!raw || typeof raw !== 'object') return null;
  const s = obj(raw);
  return {
    correctOptionId: numOrNull(s.correct_option_id),
    explanation: strOrNull(s.explanation),
    sampleAnswer: strOrNull(s.sample_answer),
  };
};

const toCounts = (raw: unknown): QuestionCounts => {
  const c = obj(raw);
  return {
    total: num(c.total),
    gotIt: num(c.got_it),
    notYet: num(c.not_yet),
    right: num(c.right),
    wrong: num(c.wrong),
  };
};

const toQuestionMark = (value: unknown): QuestionMark | null =>
  value === 'got_it' || value === 'not_yet' || value === 'right' || value === 'wrong' ? value : null;

const toOptions = (raw: unknown) =>
  list(raw).map((o) => ({ optionId: num(o.option_id), text: str(o.text), image: strOrNull(o.image) }));

export function toQuestionSet(raw: unknown): QuestionSet {
  const d = obj(raw);
  return {
    item: toItem(d.item),
    timedMinutes: numOrNull(d.timed_minutes),
    practice: {
      inProgress: obj(d.practice).in_progress === true,
      attempts: list(obj(d.practice).attempts).map((a) => ({
        attemptId: num(a.attempt_id),
        attemptNumber: num(a.attempt_number),
        attemptDate: strOrNull(a.attempt_date),
        totalQuestions: num(a.total_questions),
        totalMarks: num(a.total_marks),
        marksObtained: num(a.total_marks_obtained),
      })),
    },
    questions: list(d.questions).map((q) => ({
      questionId: num(q.question_id),
      number: num(q.number),
      questionType: str(q.question_type),
      isMcq: q.is_mcq === true,
      text: str(q.text),
      image: strOrNull(q.image),
      options: toOptions(q.options),
      marks: numOrNull(q.marks),
      year: strOrNull(q.year),
      mark: toQuestionMark(q.mark),
      solution: toSolution(q.solution),
    })),
    counts: toCounts(d.counts),
  };
}

const nextSessionOf = (value: unknown) => (value && typeof value === 'object' ? toSessionCard(value) : null);

/* ---------------------------------- calls ---------------------------------- */

/** Crash course routes of an exam: same shape as the other `/:category/:examId` bases. */
/** "Before you start" of a test / paper: time, questions, marks and one section per question type (player order). */
export interface PaperOverview {
  durationMinutes: number;
  totalQuestions: number;
  totalMarks: number;
  sections: { questionType: string; questions: number; marks: number; marksEach: number | null; onScreen: boolean }[];
}

export function toPaperOverview(raw: unknown): PaperOverview {
  const d = obj(raw);
  return {
    durationMinutes: num(d.duration_minutes),
    totalQuestions: num(d.total_questions),
    totalMarks: num(d.total_marks),
    sections: list(d.sections).map((s) => ({
      questionType: str(s.question_type),
      questions: num(s.questions),
      marks: num(s.marks),
      marksEach: numOrNull(s.marks_each),
      onScreen: s.on_screen === true,
    })),
  };
}

export const crashApiBase = (exam: ExamRef) => `/api/v4/crash-course/${exam.category}/${exam.examId}`;
const programBase = (exam: ExamRef, classId: number) => `${crashApiBase(exam)}/programs/${classId}`;

const dataOf = async <T>(request: Promise<Envelope<T> | undefined>): Promise<T | Raw> =>
  (assertOk((await request) ?? {}) as Envelope<T>).data ?? {};

/** No enrolment for the program yet (404 NOT_ENROLLED): the app's gate starts it on Basic. */
export const isNotEnrolled = (error: unknown) => isApiError(error) && error.code === 'NOT_ENROLLED';
/** A future day's session or chapter (403 DAY_LOCKED): the day it opens, when the server said. */
export const lockedDayOf = (error: unknown): { dayNumber: number; planDate: string } | null => {
  if (!isApiError(error) || error.code !== 'DAY_LOCKED') return null;
  const details = (error.details ?? {}) as { day_number?: unknown; plan_date?: unknown };
  return {
    dayNumber: Number(details.day_number) || 0,
    planDate: typeof details.plan_date === 'string' ? details.plan_date : '',
  };
};
/** The crash course tables don't exist yet on this server (503 CRASH_COURSE_NOT_READY). */
export const isNotReady = (error: unknown) => isApiError(error) && error.code === 'CRASH_COURSE_NOT_READY';

export const crashApi = {
  async programs(exam: ExamRef): Promise<Program[]> {
    const data = obj(await dataOf(apiClient.get<Envelope<Raw>>(`${crashApiBase(exam)}/programs`)));
    return list(data.programs).map((p) => ({
      classId: num(p.class_id),
      className: str(p.class_name),
      enrolled: p.enrolled === true,
    }));
  },
  /** Starts the program on Basic; without a duration on the plan on sale today (the backend picks it). */
  async enrol(exam: ExamRef, classId: number, durationMonths?: number): Promise<Enrollment | null> {
    const body = durationMonths === undefined ? {} : { duration_months: durationMonths };
    const data = obj(await dataOf(apiClient.post<Envelope<Raw>>(`${programBase(exam, classId)}/enrol`, body)));
    return toEnrollment(data.enrollment);
  },
  async today(exam: ExamRef, classId: number): Promise<TodayData> {
    return toToday(await dataOf(apiClient.get<Envelope<Raw>>(`${programBase(exam, classId)}/today`)));
  },
  async plan(exam: ExamRef, classId: number): Promise<FullPlan> {
    return toFullPlan(await dataOf(apiClient.get<Envelope<Raw>>(`${programBase(exam, classId)}/plan`)));
  },
  async day(exam: ExamRef, classId: number, dayNumber: number): Promise<DayDetail> {
    return toDayDetail(await dataOf(apiClient.get<Envelope<Raw>>(`${programBase(exam, classId)}/days/${dayNumber}`)));
  },
  async chapter(exam: ExamRef, classId: number, planChapterId: number | string): Promise<ChapterDetail> {
    return toChapterDetail(
      await dataOf(apiClient.get<Envelope<Raw>>(`${programBase(exam, classId)}/chapters/${planChapterId}`)),
    );
  },
  async session(exam: ExamRef, classId: number, sessionId: number | string): Promise<SessionDetail> {
    return toSessionDetail(
      await dataOf(apiClient.get<Envelope<Raw>>(`${programBase(exam, classId)}/sessions/${sessionId}`)),
    );
  },
  async catchUp(exam: ExamRef, classId: number): Promise<CatchUpList> {
    const d = obj(await dataOf(apiClient.get<Envelope<Raw>>(`${programBase(exam, classId)}/catch-up`)));
    return {
      ...toCatchUpSummary(d),
      groups: list(d.groups).map((g) => ({
        dayNumber: num(g.day_number),
        planDate: str(g.plan_date),
        sessions: list(g.sessions).map(toSessionCard),
      })),
    };
  },
  async chapterTests(exam: ExamRef, classId: number): Promise<{ taken: number; tests: ChapterTest[] }> {
    const d = obj(await dataOf(apiClient.get<Envelope<Raw>>(`${programBase(exam, classId)}/chapter-tests`)));
    return {
      taken: num(d.taken),
      tests: list(d.tests).map((t) => ({
        ...toItem(t),
        chapterName: str(t.chapter_name),
        subject: toSubject(t.subject),
        dayNumber: num(t.day_number),
        openUntilDay: numOrNull(t.open_until_day),
      })),
    };
  },
  async leftOut(exam: ExamRef, classId: number): Promise<LeftOut> {
    const d = obj(await dataOf(apiClient.get<Envelope<Raw>>(`${programBase(exam, classId)}/left-out`)));
    return {
      marksInPlan: num(d.marks_in_plan),
      totalMarks: numOrNull(d.total_marks),
      chapters: list(d.chapters).map((c) => ({
        subject: toSubject(c.subject),
        name: str(c.name),
        chapterNumber: numOrNull(c.chapter_number),
        marks: num(c.marks),
      })),
    };
  },
  async progress(
    exam: ExamRef,
    classId: number,
    itemId: number,
    status: 'in_progress' | 'completed',
  ): Promise<ProgressOutcome> {
    const d = obj(
      await dataOf(apiClient.post<Envelope<Raw>>(`${programBase(exam, classId)}/items/${itemId}/progress`, { status })),
    );
    const next = d.next && typeof d.next === 'object' ? { itemId: num(obj(d.next).item_id) } : null;
    return {
      item: toItem(d.item),
      sessionDone: d.session_done === true,
      dayDone: d.day_done === true,
      next,
      nextSession: nextSessionOf(d.next_session),
    };
  },
  /** Read only (no session started, no limit counted): GET /assessments/:category/:examId/:testType/sets/:setId/overview. */
  async paperOverview(exam: ExamRef, testType: string, setId: number): Promise<PaperOverview> {
    return toPaperOverview(
      await dataOf(apiClient.get<Envelope<Raw>>(`${assessmentsApiBase(exam)}/${testType}/sets/${setId}/overview`)),
    );
  },
  async questions(exam: ExamRef, classId: number, itemId: number | string): Promise<QuestionSet> {
    return toQuestionSet(
      await dataOf(apiClient.get<Envelope<Raw>>(`${programBase(exam, classId)}/items/${itemId}/questions`)),
    );
  },
  async answer(
    exam: ExamRef,
    classId: number,
    itemId: number,
    questionId: number,
    answer: { selectedOptionId: number } | { mark: 'got_it' | 'not_yet' },
  ): Promise<AnswerOutcome> {
    const body = 'selectedOptionId' in answer ? { selected_option_id: answer.selectedOptionId } : { mark: answer.mark };
    const d = obj(
      await dataOf(
        apiClient.put<Envelope<Raw>>(`${programBase(exam, classId)}/items/${itemId}/questions/${questionId}`, body),
      ),
    );
    return {
      mark: toQuestionMark(d.mark),
      solution: toSolution(d.solution),
      counts: toCounts(d.counts),
      item: toItem(d.item),
      sessionDone: d.session_done === true,
      dayDone: d.day_done === true,
      nextSession: nextSessionOf(d.next_session),
    };
  },
  async quickCheck(exam: ExamRef, classId: number, itemId: number): Promise<QuickCheck | null> {
    const d = obj(
      await dataOf(apiClient.get<Envelope<Raw>>(`${programBase(exam, classId)}/items/${itemId}/quick-check`)),
    );
    if (!d.question || typeof d.question !== 'object') return null;
    const q = obj(d.question);
    return {
      questionId: num(q.question_id),
      text: str(q.text),
      image: strOrNull(q.image),
      options: toOptions(q.options),
    };
  },
  async answerQuickCheck(
    exam: ExamRef,
    classId: number,
    itemId: number,
    questionId: number,
    selectedOptionId: number,
  ): Promise<{ correct: boolean; correctOptionId: number | null; explanation: string | null }> {
    const d = obj(
      await dataOf(
        apiClient.put<Envelope<Raw>>(`${programBase(exam, classId)}/items/${itemId}/quick-check`, {
          question_id: questionId,
          selected_option_id: selectedOptionId,
        }),
      ),
    );
    return {
      correct: d.correct === true,
      correctOptionId: numOrNull(d.correct_option_id),
      explanation: strOrNull(d.explanation),
    };
  },
};
