import { dashboardApiBase, type ExamRef } from '@/shared/config/exams';
import { apiClient } from '@/shared/lib/api-client';
import { assertOk } from '@/shared/lib/unwrap';
import {
  toWorkbookAttempts,
  toWorkbookResult,
  toWorkbookSession,
  type AnswerUpdate,
  type WorkbookAttempt,
  type WorkbookResult,
  type WorkbookSession,
} from './workbook-api';

// Prepzy Advantage · a chapter's Practice test (Figma 09.1–09.5): 10 questions drawn from the chapter's end-of-chapter
// questions for every attempt, on a clock (60 s each). Questions, answers and results have the workbook's shapes.
// {dashboardApiBase}/books/:courseId/chapters/:moduleId/practice-test …, with the class picked in the switcher.

type Raw = Record<string, unknown>;
type Envelope<T> = { success?: boolean; data?: T };

export interface PracticeIntro {
  subjectName: string;
  bookTitle: string;
  chapter: { moduleId: number; number: number; title: string };
  /** Null while the chapter has no question bank. */
  assessmentId: number | null;
  questionCount: number;
  /** Every question that can be drawn is an MCQ ("10 MCQs"). */
  mcqOnly: boolean;
  timeLimitSeconds: number;
  inProgress: boolean;
  /** Seconds left of the test in progress. */
  remainingSeconds: number | null;
  lastAttempt: { attemptId: number; obtained: number; total: number } | null;
}

export interface PracticeSession extends WorkbookSession {
  timeLimitSeconds: number;
  remainingSeconds: number;
}

const num = (value: unknown): number => {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
};
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** GET …/practice-test */
export function toPracticeIntro(raw: Raw | null | undefined): PracticeIntro {
  const chapter = (raw?.chapter && typeof raw.chapter === 'object' ? raw.chapter : {}) as Raw;
  const last = raw?.last_attempt && typeof raw.last_attempt === 'object' ? (raw.last_attempt as Raw) : null;
  return {
    subjectName: text(raw?.subject_name),
    bookTitle: text(raw?.book_title),
    chapter: { moduleId: num(chapter.module_id), number: num(chapter.number) || 1, title: text(chapter.title) },
    assessmentId: num(raw?.assessment_id) || null,
    questionCount: num(raw?.question_count),
    mcqOnly: raw?.mcq_only === true,
    timeLimitSeconds: num(raw?.time_limit_seconds),
    inProgress: raw?.in_progress === true,
    remainingSeconds:
      raw?.remaining_seconds === null || raw?.remaining_seconds === undefined ? null : num(raw.remaining_seconds),
    lastAttempt:
      last && num(last.attempt_id)
        ? { attemptId: num(last.attempt_id), obtained: num(last.obtained), total: num(last.total) }
        : null,
  };
}

/** POST …/practice-test/start */
export function toPracticeSession(raw: Raw | null | undefined): PracticeSession {
  return {
    ...toWorkbookSession(raw),
    timeLimitSeconds: num(raw?.time_limit_seconds),
    remainingSeconds: Math.max(0, num(raw?.remaining_seconds)),
  };
}

const base = (exam: ExamRef, courseId: number, moduleId: number) =>
  `${dashboardApiBase(exam)}/books/${courseId}/chapters/${moduleId}/practice-test`;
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

export const practiceApi = {
  async intro(exam: ExamRef, courseId: number, moduleId: number, classId: number | null): Promise<PracticeIntro> {
    const body = assertOk(await apiClient.get<Envelope<Raw>>(base(exam, courseId, moduleId), byClass(classId)));
    return toPracticeIntro(body?.data ?? null);
  },

  async start(exam: ExamRef, courseId: number, moduleId: number, classId: number | null): Promise<PracticeSession> {
    const body = assertOk(
      await apiClient.post<Envelope<Raw>>(`${base(exam, courseId, moduleId)}/start`, {}, byClass(classId)),
    );
    return toPracticeSession(body?.data ?? null);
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
