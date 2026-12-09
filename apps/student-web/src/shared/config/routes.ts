import type { TestTypeKey } from './exams';

/**
 * Exam-scoped pages that aren't ported yet. Until a real page exists, /[exam]/<section> renders the shared
 * "being moved" placeholder, so no link in the shell 404s. The keys are the previous app's URL segments.
 */
export const SECTION_KEYS = [
  'learn',
  'courses',
  'assessments',
  'notes',
  'study-plan',
  'refer-and-earn',
  'mock-tests',
  'pyq-library',
  'daily-practice',
  'custom-test',
  'syllabus',
  'pyq-trends',
  'doubt-solver',
  'profile',
  'plans',
  'my-books',
] as const;

export type SectionKey = (typeof SECTION_KEYS)[number];

const section = (key: SectionKey) => (exam: string) => `/${exam}/${key}`;

/** Every URL in the app is built here, so pages never hand-write paths. */
export const routes = {
  /** The student's home: the middleware sends it to the remembered exam's dashboard (login when signed out). */
  home: () => '/',
  login: () => '/login',
  getStarted: () => '/get-started',
  verifyOtp: (flow: 'login' | 'signup') => `/verify-otp?flow=${flow}`,
  examSelection: () => '/exam-selection',
  setup: () => '/setup',
  /** Post-signup screen: free Topper month, coupon / referral code, usage limits. */
  welcome: (exam: string) => `/welcome?exam=${exam}`,

  dashboard: (exam: string) => `/${exam}/dashboard`,
  tests: (exam: string) => `/${exam}/tests`,
  testList: (exam: string, testType: TestTypeKey) => `/${exam}/tests/${testType}`,
  testPlayer: (exam: string, testType: TestTypeKey, setId: string | number) => `/${exam}/tests/${testType}/${setId}`,
  testResult: (exam: string, testType: TestTypeKey, attemptId: string | number) =>
    `/${exam}/tests/${testType}/result/${attemptId}`,

  // Section pages keep the previous app's URLs, so bookmarks and shared links keep working.
  learn: section('learn'),
  /** A course's chapter list (board and competitive). */
  learnCourse: (exam: string, courseId: string | number) => `/${exam}/learn/${courseId}`,
  /** One step of a chapter (competitive: video-lectures, study-notes, practice-questions, chapter-pyq). */
  learnModule: (exam: string, courseId: string | number, moduleId: string | number, step: string) =>
    `/${exam}/learn/${courseId}/${moduleId}/${step}`,
  /** Board chapter page (lectures, summary notes / video, practice). */
  boardModule: (exam: string, courseId: string | number, moduleId: string | number, tab?: 'learn' | 'practice') =>
    `/${exam}/learn/${courseId}/${moduleId}${tab ? `?tab=${tab}` : ''}`,
  lecture: (exam: string, courseId: string | number, moduleId: string | number, lectureId: string | number) =>
    `/${exam}/learn/${courseId}/${moduleId}/lecture/${lectureId}`,
  /**
   * The page before a course assessment's test (board): mid-term / final sets, or quiz / unit test details and
   * submissions. `type` is the assessment type (quiz, unit_test, mid_term_exam, final_exam), as in the previous app's URL.
   */
  courseAssessment: (exam: string, courseId: string | number, type: string, assessmentId: string | number) =>
    `/${exam}/learn/${courseId}/assessments/${type}/${assessmentId}`,
  chapterPyqs: (exam: string, courseId: string | number, moduleId: string | number) =>
    `/${exam}/learn/${courseId}/${moduleId}/pyqs`,
  ncertQuestions: (exam: string, courseId: string | number, moduleId: string | number) =>
    `/${exam}/learn/${courseId}/${moduleId}/ncert-questions`,
  courseDetail: (exam: string, courseId: string | number) => `/${exam}/courses/${courseId}`,
  notesView: (exam: string, courseId: string | number, moduleId?: string | number) =>
    `/${exam}/notes/${courseId}${moduleId ? `?module_id=${moduleId}` : ''}`,
  summaryVideo: (exam: string, noteId: string | number) => `/${exam}/notes/video/${noteId}`,
  courses: section('courses'),
  assessments: section('assessments'),
  notes: section('notes'),
  studyPlan: section('study-plan'),
  studyPlanChapters: (exam: string) => `/${exam}/study-plan/chapters`,
  studyPlanCreate: (exam: string) => `/${exam}/study-plan/create`,
  diagnostic: (exam: string) => `/${exam}/diagnostic`,
  diagnosticTest: (exam: string, assessmentId: string | number) => `/${exam}/diagnostic-test/${assessmentId}`,
  diagnosticResult: (exam: string, assessmentId?: string | number) =>
    `/${exam}/diagnostic-result${assessmentId ? `?assessment_id=${assessmentId}` : ''}`,
  /** Review Solutions of a finished diagnostic (competitive exams only). */
  diagnosticSolutions: (exam: string, assessmentId: string | number) =>
    `/${exam}/diagnostic-solutions?assessment_id=${assessmentId}`,
  referAndEarn: section('refer-and-earn'),
  mockTests: section('mock-tests'),
  pyqLibrary: section('pyq-library'),
  dailyPractice: section('daily-practice'),
  customTest: section('custom-test'),
  customTestCreate: (exam: string) => `/${exam}/custom-test/create`,
  // Board paper lists per subject (previous app's mock-sets / pyq-sets URLs).
  mockSets: (exam: string, subjectId: string | number) => `/${exam}/mock-sets/${subjectId}`,
  pyqSets: (exam: string, subjectId: string | number) => `/${exam}/pyq-sets/${subjectId}`,
  /** Syllabus / PYQ trend PDF of a subject of the student's class; without a subject, the subject list. */
  syllabus: (exam: string, subjectId?: string | number) =>
    `/${exam}/syllabus${subjectId ? `?subject_id=${subjectId}` : ''}`,
  pyqTrends: (exam: string, subjectId?: string | number) =>
    `/${exam}/pyq-trends${subjectId ? `?subject_id=${subjectId}` : ''}`,
  doubtSolver: section('doubt-solver'),
  /** Ask Socrates: one step of the solver (start options, ask, question bank, the solving chat). */
  doubtSolverStep: (exam: string, step: 'subject' | 'start' | 'ask' | 'question-bank' | 'chat') =>
    `/${exam}/doubt-solver?step=${step}`,
  /** Dashboard with the Atlas chat open (previous app's `?atlas=1`). */
  atlas: (exam: string) => `/${exam}/dashboard?atlas=1`,
  /** My Account. `?edit=1` is the edit view, so the browser's back button returns to the account view. */
  profile: section('profile'),
  profileEdit: (exam: string) => `/${exam}/profile?edit=1`,
  profileParent: (exam: string) => `/${exam}/profile/parent`,
  profileHelp: (exam: string) => `/${exam}/profile/help`,
  changePassword: (exam: string) => `/${exam}/profile/change-password`,
  requestAccountDelete: (exam: string) => `/${exam}/profile/request-account-delete`,
  /** Every plan of the student across exams (exam-independent). /[exam]/plans and /[exam]/plans/billing redirect here. */
  managePlans: () => '/manage-plans',
  /**
   * The common checkout of every exam (exam-independent, like /manage-plans): `?exam=` preselects the exam (the
   * page's own choice when omitted), `query` keeps the previous app's preselection params (CLASSID, stream_id).
   */
  plansPurchase: (exam?: string | null, query?: Record<string, string | number>) => {
    const params = new URLSearchParams(exam ? { exam } : {});
    for (const [key, value] of Object.entries(query ?? {})) params.set(key, String(value));
    const search = params.toString();
    return `/purchase${search ? `?${search}` : ''}`;
  },

  /** Prepzy Advantage "My Books": the study library, `subjectId` preselects a subject. */
  /** Prepzy Advantage: the student's progress (Figma 14). */
  progress: (exam: string) => `/${exam}/progress`,
  /** Prepzy Advantage: every subject's card (phones reach it from the dashboard's "See all"). */
  subjects: (exam: string) => `/${exam}/subjects`,
  myBooks: (exam: string, subjectId?: string | number) =>
    `/${exam}/my-books${subjectId ? `?subject=${subjectId}` : ''}`,
  /** A book's chapters (Figma 04); `chapterId` opens that chapter's learning journey. */
  myBook: (exam: string, courseId: string | number, chapterId?: string | number) =>
    `/${exam}/my-books/${courseId}${chapterId ? `?chapter=${chapterId}` : ''}`,
  /** A chapter's notes (Figma 05). */
  chapterNotes: (exam: string, courseId: string | number, chapterId: string | number) =>
    `/${exam}/my-books/${courseId}/${chapterId}/notes`,
  /** A chapter's workbook (Figma 06–08); `attemptId` opens that attempt's result, `review` its solutions. */
  chapterWorkbook: (
    exam: string,
    courseId: string | number,
    chapterId: string | number,
    attemptId?: string | number,
    review?: boolean,
  ) =>
    `/${exam}/my-books/${courseId}/${chapterId}/workbook${attemptId ? `?attempt=${attemptId}${review ? '&review=1' : ''}` : ''}`,
  /** "Your Workbook attempts": pick an attempt to see its solutions. */
  chapterWorkbookAttempts: (exam: string, courseId: string | number, chapterId: string | number) =>
    `/${exam}/my-books/${courseId}/${chapterId}/workbook?view=attempts`,
  /** "Your Practice test attempts": pick an attempt to see its solutions. */
  chapterPracticeAttempts: (exam: string, courseId: string | number, chapterId: string | number) =>
    `/${exam}/my-books/${courseId}/${chapterId}/practice?view=attempts`,
  /** A chapter's practice test (Figma 09); `attemptId` opens that attempt's result, `review` its solutions. */
  chapterPractice: (
    exam: string,
    courseId: string | number,
    chapterId: string | number,
    attemptId?: string | number,
    review?: boolean,
  ) =>
    `/${exam}/my-books/${courseId}/${chapterId}/practice${attemptId ? `?attempt=${attemptId}${review ? '&review=1' : ''}` : ''}`,
  /* ---- crash course (category crash-course; features/crash-course) ---- */
  /** The full plan (calendar and by subject). Today is the exam's dashboard. */
  crashPlan: (exam: string) => `/${exam}/plan`,
  /** A chapter of the plan: its four steps over several days. */
  crashChapter: (exam: string, planChapterId: string | number, day?: number) =>
    `/${exam}/chapter/${planChapterId}${day ? `?day=${day}` : ''}`,
  /** A session without a chapter page (papers, subject revision) or opened from a list. */
  crashSession: (exam: string, sessionId: string | number) => `/${exam}/sessions/${sessionId}`,
  /** One task (item) of a session: video, notes, questions. */
  crashItem: (exam: string, sessionId: string | number, itemId: string | number) =>
    `/${exam}/sessions/${sessionId}/items/${itemId}`,
  /** "{Subject} done for today": after the last item of a session. */
  crashSessionDone: (exam: string, sessionId: string | number) => `/${exam}/sessions/${sessionId}/done`,
  /** "Day n done": after the last session of a day. */
  crashDayDone: (exam: string, dayNumber: string | number) => `/${exam}/days/${dayNumber}/done`,
  crashCatchUp: (exam: string) => `/${exam}/catch-up`,
  crashChapterTests: (exam: string) => `/${exam}/chapter-tests`,
  /** Marks covered, streak, tests and what the plan leaves out (the phone bar's "Stats"). */
  crashProgress: (exam: string) => `/${exam}/progress`,
} as const;

export function isSectionKey(value: string): value is SectionKey {
  return (SECTION_KEYS as readonly string[]).includes(value);
}

/** Pages reachable without a session. */
export const PUBLIC_PATHS = ['/login', '/get-started', '/verify-otp', '/exam-selection', '/setup'] as const;

export const isPublicPath = (pathname: string) =>
  PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
