import { dashboardApiBase, type ExamRef } from '@/shared/config/exams';
import { apiClient } from '@/shared/lib/api-client';
import { assertOk } from '@/shared/lib/unwrap';

// Prepzy Advantage · Progress (Figma 14.1 / 14.2): GET {dashboardApiBase}/progress?class_id= → this week in numbers,
// the books (chapters done, accuracy), study time of the last 7 days with the streak, and the chapters that need
// attention.

type Raw = Record<string, unknown>;

export interface ProgressBook {
  courseId: number;
  title: string;
  subjectName: string;
  chaptersDone: number;
  chapterCount: number;
  percent: number;
  /** All-time practice-test accuracy of the book (MCQs and AI-marked written answers; not the workbook), or null. */
  accuracy: number | null;
}

export interface WeakChapter {
  courseId: number;
  moduleId: number;
  subjectName: string;
  chapterTitle: string;
  accuracy: number;
  severity: 'low_accuracy' | 'needs_practice';
}

export interface AdvantageProgress {
  /** The exam's next date (YYYY-MM-DD), or null. */
  examDate: string | null;
  /** False: nothing yet (Figma 14.1). */
  hasActivity: boolean;
  stats: {
    chaptersDone: number;
    chapterCount: number;
    questionsSolved: number;
    accuracy: number | null;
    studyMinutes: number;
  };
  books: ProgressBook[];
  /** The last 7 days, oldest first (today last). */
  week: { days: { day: string; minutes: number }[]; todayMinutes: number; streak: number; streakDayMinutes: number };
  needsAttention: WeakChapter[];
}

const num = (value: unknown): number => {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
};
const orNull = (value: unknown): number | null =>
  value === null || value === undefined || value === '' ? null : num(value);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const list = (value: unknown): Raw[] =>
  Array.isArray(value) ? value.filter((item): item is Raw => !!item && typeof item === 'object') : [];
const obj = (value: unknown): Raw => (value && typeof value === 'object' ? (value as Raw) : {});

export function toProgress(raw: Raw | null | undefined): AdvantageProgress {
  const stats = obj(raw?.stats);
  const week = obj(raw?.week);
  return {
    examDate: text(raw?.exam_date) || null,
    hasActivity: raw?.has_activity === true,
    stats: {
      chaptersDone: num(stats.chapters_done),
      chapterCount: num(stats.chapter_count),
      questionsSolved: num(stats.questions_solved),
      accuracy: orNull(stats.accuracy),
      studyMinutes: num(stats.study_minutes),
    },
    books: list(raw?.subjects).map((book) => ({
      courseId: num(book.course_id),
      title: text(book.title),
      subjectName: text(book.subject_name),
      chaptersDone: num(book.chapters_done),
      chapterCount: num(book.chapter_count),
      percent: Math.min(100, Math.max(0, num(book.percent))),
      accuracy: orNull(book.accuracy),
    })),
    week: {
      days: list(week.days).map((day) => ({ day: text(day.day), minutes: Math.max(0, num(day.minutes)) })),
      todayMinutes: num(week.today_minutes),
      streak: num(week.streak),
      streakDayMinutes: num(week.streak_day_minutes) || 15,
    },
    needsAttention: list(raw?.needs_attention).map((item) => ({
      courseId: num(item.course_id),
      moduleId: num(item.module_id),
      subjectName: text(item.subject_name),
      chapterTitle: text(item.chapter_title),
      accuracy: num(item.accuracy),
      severity: item.severity === 'low_accuracy' ? 'low_accuracy' : 'needs_practice',
    })),
  };
}

/** "0m", "45m", "5h 40m". */
export function formatMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  if (!hours) return `${total}m`;
  return total % 60 ? `${hours}h ${total % 60}m` : `${hours}h`;
}

/** "about 5 months to go" / "12 days to go" / "today" until the exam (null without a future date). */
export function timeToExam(examDate: string | null, now: Date = new Date()): string | null {
  if (!examDate) return null;
  const exam = Date.parse(`${examDate}T00:00:00+05:30`);
  if (!Number.isFinite(exam)) return null;
  const days = Math.ceil((exam - now.getTime()) / 86_400_000);
  if (days < 0) return null;
  if (days === 0) return 'today';
  if (days < 45) return `${days} ${days === 1 ? 'day' : 'days'} to go`;
  const months = Math.round(days / 30.44);
  return `about ${months} months to go`;
}

/** The weekday under a bar ("Wed"), or "Today" for the last day. */
export function dayLabel(day: string, isToday: boolean): string {
  if (isToday) return 'Today';
  const date = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(date);
}

/** A subject's tag: "PHY", "ZOO". */
export const subjectTag = (name: string): string =>
  name
    .replace(/[^a-z]/gi, '')
    .slice(0, 3)
    .toUpperCase() || '—';
/** "PHYSICS" → "Physics". */
export const titleCase = (name: string): string =>
  name.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());

export const progressApi = {
  async get(exam: ExamRef, classId: number | null): Promise<AdvantageProgress> {
    const body = assertOk(
      await apiClient.get<{ success?: boolean; data?: Raw }>(`${dashboardApiBase(exam)}/progress`, {
        params: { class_id: classId },
      }),
    );
    return toProgress(body?.data ?? null);
  },
};
