import { dashboardApiBase, type ExamRef } from '@/shared/config/exams';
import { apiClient } from '@/shared/lib/api-client';
import { assertOk } from '@/shared/lib/unwrap';

// Prepzy Advantage · a chapter's Workbook (Figma 06 Self solve, 07 Solve with AI): the book's 'examples' questions of
// the chapter, at most 40.
// {dashboardApiBase}/books/:courseId/chapters/:moduleId/workbook …; every call carries the class picked in the class
// switcher (?class_id=). Untimed. Questions are MCQs (any number of options can be correct) or written (short / long
// answer: the student types an answer, marked by AI when the attempt is submitted); each is solved in one mode.

type Raw = Record<string, unknown>;
type Envelope<T> = { success?: boolean; data?: T };

export type SolvingMode = 'self' | 'ai';
export const SOLVING_MODES: SolvingMode[] = ['self', 'ai'];
export type QuestionKind = 'mcq' | 'written';

export interface WorkbookIntro {
  subjectName: string;
  bookTitle: string;
  chapter: { moduleId: number; number: number; title: string };
  /** Null while the chapter has no workbook. */
  assessmentId: number | null;
  questionCount: number;
  mcqCount: number;
  writtenCount: number;
  multipleCorrectCount: number;
  inProgress: boolean;
  lastAttempt: { attemptId: number; obtained: number; total: number } | null;
}

export interface WorkbookOption {
  id: number;
  html: string;
  image: string | null;
}

export interface WorkbookSolution {
  correctOptionIds: number[];
  html: string | null;
  image: string | null;
}

export interface WorkbookQuestion {
  id: number;
  number: number;
  kind: QuestionKind;
  html: string;
  image: string | null;
  /** More than one correct option ("select all that apply"). */
  multiple: boolean;
  /** Empty on a written question. */
  options: WorkbookOption[];
  mode: SolvingMode | null;
  selected: number[];
  /** A written question's answer so far, HTML ('' on an MCQ). */
  answerText: string;
  /** The question's marks (a written question's "N Marks" chip), or null. */
  marks: number | null;
  /** A written answer's word limit (300 when the backend sends none). */
  wordLimit: number;
  marked: boolean;
  visited: boolean;
  /** Shown once the question is solved with AI. */
  solution: WorkbookSolution | null;
  /** The Solve with AI conversation with Socrates about this question. */
  aiChat: SocratesTurn[];
}

/** One message of a question's conversation with Socrates (Figma 07.2 "Ask for a hint or a concept"). */
export interface SocratesTurn {
  from: 'student' | 'socrates';
  text: string;
  /** A student's pictures (a photo, or a PDF's pages). */
  images?: string[];
}

/** A message to Socrates: words and/or pictures uploaded first (Ask Socrates' upload: stored URL + what was read). */
export interface SocratesMessage {
  text: string;
  attachments: { url: string; text: string }[];
  /** Local previews of the pictures, shown until the reply comes. */
  previews: string[];
}

const turnsOf = (value: unknown): SocratesTurn[] =>
  (Array.isArray(value) ? value : [])
    .filter((t): t is Raw => !!t && typeof t === 'object')
    .map((t): SocratesTurn => {
      const images = Array.isArray(t.images)
        ? t.images.filter((url): url is string => typeof url === 'string' && !!url)
        : [];
      return {
        from: t.from === 'student' ? 'student' : 'socrates',
        text: typeof t.text === 'string' ? t.text : '',
        ...(images.length && { images }),
      };
    })
    .filter((t) => t.text || t.images?.length);

export interface WorkbookSession {
  chapter: { moduleId: number; number: number; title: string };
  subjectName: string;
  bookTitle: string;
  questions: WorkbookQuestion[];
}

/**
 * A written answer is marked by AI at submit (LRN-07): correct (full marks), partly_correct (some) or incorrect (none);
 * answered = one that couldn't be marked (the marker was down) or from before marking.
 */
export type Verdict = 'correct' | 'partly_correct' | 'incorrect' | 'answered' | 'not_attempted' | 'solved_with_ai';

export interface ReviewQuestion {
  number: number;
  kind: QuestionKind;
  html: string;
  image: string | null;
  multiple: boolean;
  options: (WorkbookOption & { correct: boolean })[];
  selected: number[];
  answerText: string;
  mode: SolvingMode | null;
  verdict: Verdict;
  /** The question's marks and the student's (a written answer: as marked by AI). */
  marks: number;
  marksObtained: number;
  /** The AI's feedback on a marked written answer (HTML), or null. */
  feedbackHtml: string | null;
  solution: { html: string | null; image: string | null };
}

export interface WorkbookResult {
  attemptId: number;
  chapter: { moduleId: number; number: number; title: string };
  subjectName: string;
  bookTitle: string;
  obtained: number;
  total: number;
  correct: number;
  /** Written answers that got some of their marks. */
  partlyCorrect: number;
  incorrect: number;
  /** Written answers that couldn't be marked. */
  answered: number;
  notAttempted: number;
  solvedWithAi: number;
  questions: ReviewQuestion[];
}

/** One question's answer as the backend stores it (Solve with AI has its own call). */
export interface AnswerUpdate {
  questionId: number;
  mode?: 'self' | null;
  selected?: number[];
  /** A written question's answer. */
  answerText?: string;
  marked?: boolean;
  visited?: boolean;
}

/** Whether an answer (HTML) says anything: text once the tags are gone, or a photo. */
export const hasAnswerContent = (html: string): boolean =>
  /<img\b/i.test(html) ||
  html
    .replace(/<[^>]*>/g, ' ')
    // A non-breaking space (named or numeric entity) is blank.
    .replace(/&nbsp;|&#(?:160|xa0);/gi, ' ')
    .trim().length > 0;

/**
 * A question counts as answered once an option is picked or an answer written — in Solve with AI mode too: those
 * answers are scored like Self solve ones, so a question solved with AI but left unanswered gets no marks.
 */
export const isAnswered = (q: Pick<WorkbookQuestion, 'kind' | 'mode' | 'selected' | 'answerText'>): boolean =>
  q.kind === 'written' ? hasAnswerContent(q.answerText) : q.selected.length > 0;

export const DEFAULT_WORD_LIMIT = 300;

const text = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';
const num = (value: unknown): number => {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
};
const nullableText = (value: unknown): string | null => text(value) || null;
const ids = (value: unknown): number[] => (Array.isArray(value) ? value.map(num).filter((id) => id > 0) : []);
const list = (value: unknown): Raw[] =>
  Array.isArray(value) ? value.filter((item): item is Raw => !!item && typeof item === 'object') : [];
const mode = (value: unknown): SolvingMode | null =>
  SOLVING_MODES.includes(value as SolvingMode) ? (value as SolvingMode) : null;
/** Raw text (whitespace kept): the student's own written answer. */
const rawText = (value: unknown): string => (typeof value === 'string' ? value : '');

const chapterOf = (raw: Raw | null | undefined) => {
  const chapter = (raw?.chapter && typeof raw.chapter === 'object' ? raw.chapter : {}) as Raw;
  return { moduleId: num(chapter.module_id), number: num(chapter.number) || 1, title: text(chapter.title) };
};

const optionOf = (raw: Raw): WorkbookOption => ({
  id: num(raw.option_id),
  html: text(raw.html),
  image: nullableText(raw.image),
});

export const toSolution = (raw: Raw | null | undefined): WorkbookSolution | null =>
  raw
    ? {
        correctOptionIds: ids(raw.correct_option_ids),
        html: nullableText(raw.explanation_html),
        image: nullableText(raw.explanation_image),
      }
    : null;

/** GET …/workbook */
export function toWorkbookIntro(raw: Raw | null | undefined): WorkbookIntro {
  const last = raw?.last_attempt && typeof raw.last_attempt === 'object' ? (raw.last_attempt as Raw) : null;
  return {
    subjectName: text(raw?.subject_name),
    bookTitle: text(raw?.book_title),
    chapter: chapterOf(raw),
    assessmentId: num(raw?.assessment_id) || null,
    questionCount: num(raw?.question_count),
    // Older responses had no split: every question was an MCQ.
    mcqCount: raw?.mcq_count === undefined ? num(raw?.question_count) : num(raw?.mcq_count),
    writtenCount: num(raw?.written_count),
    multipleCorrectCount: num(raw?.multiple_correct_count),
    inProgress: raw?.in_progress === true,
    lastAttempt:
      last && num(last.attempt_id)
        ? { attemptId: num(last.attempt_id), obtained: num(last.obtained), total: num(last.total) }
        : null,
  };
}

/** POST …/workbook/start */
export function toWorkbookSession(raw: Raw | null | undefined): WorkbookSession {
  return {
    chapter: chapterOf(raw),
    subjectName: text(raw?.subject_name),
    bookTitle: text(raw?.book_title),
    questions: list(raw?.questions)
      .map((q, i): WorkbookQuestion => {
        const kind: QuestionKind = q.kind === 'written' ? 'written' : 'mcq';
        return {
          id: num(q.question_id),
          number: num(q.number) || i + 1,
          kind,
          html: text(q.html),
          image: nullableText(q.image),
          multiple: kind === 'mcq' && q.multiple === true,
          options:
            kind === 'mcq'
              ? list(q.options)
                  .map(optionOf)
                  .filter((option) => option.id > 0)
              : [],
          mode: mode(q.mode),
          selected: kind === 'mcq' ? ids(q.selected_option_ids) : [],
          answerText: kind === 'written' ? rawText(q.answer_text) : '',
          marks: num(q.marks) || null,
          wordLimit: num(q.word_limit) || DEFAULT_WORD_LIMIT,
          marked: q.marked === true,
          visited: q.visited === true,
          solution: toSolution(q.solution && typeof q.solution === 'object' ? (q.solution as Raw) : null),
          aiChat: turnsOf(q.ai_chat),
        };
      })
      // An MCQ needs its options; a written question has none.
      .filter((q) => q.id > 0 && (q.kind === 'written' || q.options.length > 0)),
  };
}

const VERDICTS: Verdict[] = ['correct', 'partly_correct', 'incorrect', 'answered', 'not_attempted', 'solved_with_ai'];

/** GET …/workbook/attempts/:attemptId */
export function toWorkbookResult(raw: Raw | null | undefined): WorkbookResult {
  return {
    attemptId: num(raw?.attempt_id),
    chapter: chapterOf(raw),
    subjectName: text(raw?.subject_name),
    bookTitle: text(raw?.book_title),
    obtained: num(raw?.obtained),
    total: num(raw?.total),
    correct: num(raw?.correct),
    partlyCorrect: num(raw?.partly_correct),
    incorrect: num(raw?.incorrect),
    answered: num(raw?.answered),
    notAttempted: num(raw?.not_attempted),
    solvedWithAi: num(raw?.solved_with_ai),
    questions: list(raw?.questions).map((q, i) => {
      const options = list(q.options).map((option) => ({ ...optionOf(option), correct: option.is_correct === true }));
      const kind: QuestionKind =
        q.kind === 'written' || (q.kind === undefined && options.length === 0) ? 'written' : 'mcq';
      return {
        number: num(q.number) || i + 1,
        kind,
        html: text(q.html),
        image: nullableText(q.image),
        multiple: q.multiple === true,
        options,
        selected: ids(q.selected_option_ids),
        answerText: rawText(q.answer_text),
        mode: mode(q.mode),
        verdict: VERDICTS.includes(q.verdict as Verdict) ? (q.verdict as Verdict) : 'not_attempted',
        marks: num(q.marks),
        marksObtained: num(q.marks_obtained),
        feedbackHtml: nullableText(q.answer_feedback_html),
        solution: { html: nullableText(q.explanation_html), image: nullableText(q.explanation_image) },
      };
    }),
  };
}

/** One submitted attempt in "Your Workbook attempts" (newest first). */
export interface WorkbookAttempt {
  attemptId: number;
  number: number;
  attemptedAt: string | null;
  obtained: number;
  total: number;
}

/** GET …/workbook/attempts */
export function toWorkbookAttempts(raw: Raw | null | undefined): {
  chapter: { moduleId: number; number: number; title: string };
  attempts: WorkbookAttempt[];
} {
  return {
    chapter: chapterOf(raw),
    attempts: list(raw?.attempts)
      .map((a, i, all) => ({
        attemptId: num(a.attempt_id),
        number: num(a.attempt_number) || all.length - i,
        attemptedAt: nullableText(a.attempted_at),
        obtained: num(a.obtained),
        total: num(a.total),
      }))
      .filter((a) => a.attemptId > 0),
  };
}

const base = (exam: ExamRef, courseId: number, moduleId: number) =>
  `${dashboardApiBase(exam)}/books/${courseId}/chapters/${moduleId}/workbook`;
const byClass = (classId: number | null) => ({ params: { class_id: classId } });
const toBody = (answers: AnswerUpdate[]) => ({
  answers: answers.map((a) => ({
    question_id: a.questionId,
    ...(a.mode !== undefined && { mode: a.mode }),
    ...(a.selected !== undefined && { selected_option_ids: a.selected }),
    ...(a.answerText !== undefined && { answer_text: a.answerText }),
    ...(a.marked !== undefined && { marked: a.marked }),
    ...(a.visited !== undefined && { visited: a.visited }),
  })),
});

export const workbookApi = {
  async intro(exam: ExamRef, courseId: number, moduleId: number, classId: number | null): Promise<WorkbookIntro> {
    const body = assertOk(await apiClient.get<Envelope<Raw>>(base(exam, courseId, moduleId), byClass(classId)));
    return toWorkbookIntro(body?.data ?? null);
  },

  async start(exam: ExamRef, courseId: number, moduleId: number, classId: number | null): Promise<WorkbookSession> {
    const body = assertOk(
      await apiClient.post<Envelope<Raw>>(`${base(exam, courseId, moduleId)}/start`, {}, byClass(classId)),
    );
    return toWorkbookSession(body?.data ?? null);
  },

  async save(
    exam: ExamRef,
    courseId: number,
    moduleId: number,
    classId: number | null,
    answers: AnswerUpdate[],
  ): Promise<void> {
    assertOk(
      await apiClient.put<Envelope<unknown>>(
        `${base(exam, courseId, moduleId)}/session`,
        toBody(answers),
        byClass(classId),
      ),
    );
  },

  async solveWithAi(
    exam: ExamRef,
    courseId: number,
    moduleId: number,
    classId: number | null,
    questionId: number,
  ): Promise<WorkbookSolution> {
    const body = assertOk(
      await apiClient.post<Envelope<Raw>>(
        `${base(exam, courseId, moduleId)}/questions/${questionId}/solve-with-ai`,
        {},
        byClass(classId),
      ),
    );
    return toSolution(body?.data ?? {}) ?? { correctOptionIds: [], html: null, image: null };
  },

  /** A message to Socrates about a question solved with AI; returns the whole conversation. Socrates can take a while. */
  async askSocrates(
    exam: ExamRef,
    courseId: number,
    moduleId: number,
    classId: number | null,
    questionId: number,
    message: string,
    attachments: { url: string; text: string }[] = [],
  ): Promise<SocratesTurn[]> {
    const body = assertOk(
      await apiClient.post<Envelope<Raw>>(
        `${base(exam, courseId, moduleId)}/questions/${questionId}/ask`,
        { message, attachments },
        { ...byClass(classId), timeout: 100_000 },
      ),
    );
    return turnsOf(body?.data?.ai_chat);
  },

  async submit(
    exam: ExamRef,
    courseId: number,
    moduleId: number,
    classId: number | null,
    answers: AnswerUpdate[],
  ): Promise<number> {
    const body = assertOk(
      await apiClient.post<Envelope<Raw>>(
        `${base(exam, courseId, moduleId)}/submit`,
        toBody(answers),
        byClass(classId),
      ),
    );
    return num(body?.data?.attempt_id);
  },

  async attempts(
    exam: ExamRef,
    courseId: number,
    moduleId: number,
    classId: number | null,
  ): Promise<WorkbookAttempt[]> {
    const body = assertOk(
      await apiClient.get<Envelope<Raw>>(`${base(exam, courseId, moduleId)}/attempts`, byClass(classId)),
    );
    return toWorkbookAttempts(body?.data ?? null).attempts;
  },

  async result(
    exam: ExamRef,
    courseId: number,
    moduleId: number,
    classId: number | null,
    attemptId: number,
  ): Promise<WorkbookResult> {
    const body = assertOk(
      await apiClient.get<Envelope<Raw>>(`${base(exam, courseId, moduleId)}/attempts/${attemptId}`, byClass(classId)),
    );
    return toWorkbookResult(body?.data ?? null);
  },
};
