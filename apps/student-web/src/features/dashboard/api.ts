import { dashboardApiBase, type ExamRef } from '@/shared/config/exams';
import type { TestTypeKey } from '@/shared/config/exams';
import { apiClient } from '@/shared/lib/api-client';
import { assertOk } from '@/shared/lib/unwrap';

type Envelope<T> = { success?: boolean; message?: string; data?: T };

export interface DayActivity {
  day: string;
  hours: number;
}

export interface SubjectScore {
  subject: string;
  thisAttempt: number;
  lastAttempt: number;
}

export interface SubjectOverview {
  id: string;
  name: string;
  /** "Books" on the subject card. */
  courseCount: number;
  chapterCount: number;
}

export interface SubjectProgress {
  id: string;
  name: string;
  completed: number;
  total: number;
  percent: number;
  courseId: string | null;
}

export interface ContinueCourse {
  courseId: string;
  name: string;
  className: string;
  subjectName: string;
  image: string | null;
  percent: number;
}

/** Prepzy Advantage offered to a board student for their class (the "New on Prepzy" popup). */
export interface AdvantageOffer {
  /** The Advantage exam's slug (its exam_slice), for the purchase page link. */
  examSlug: string;
  classId: number;
  classTitle: string;
  streamName: string | null;
  /** The class is shared from another board (JAC on CBSE classes): "Works with any board, including …". */
  otherBoard: boolean;
  subjects: { id: string; name: string; books: string[] }[];
  plan: { durationMonths: number; price: number; validTill: string | null };
}

/** Backend exam types of unfinished board papers. */
export type BoardExamKind = 'mock' | 'pyq' | 'mid_term' | 'final';

export interface ContinueTest {
  kind: BoardExamKind | 'other';
  /** Test type in the exam engine for this kind (the widget checks the exam supports it). */
  testType: TestTypeKey | null;
  setId: string;
  setNumber: string;
  className: string;
  percent: number;
}

export interface ReferralSummary {
  balance: number;
  friendCount: number;
  tier: 'free' | 'paid';
}

const toNumber = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const text = (value: unknown) =>
  typeof value === 'string' && value.trim() && !/^(null|undefined)$/.test(value.trim()) ? value : null;

/** Accepts `{ Mon: 1.5, … }` or `[{ day, hours }]`. */
export function toActivity(raw: unknown): DayActivity[] {
  if (Array.isArray(raw)) {
    return raw.map((item: { day?: string; hours?: unknown }) => ({
      day: String(item.day ?? ''),
      hours: toNumber(item.hours),
    }));
  }
  if (raw && typeof raw === 'object') {
    return Object.entries(raw as Record<string, unknown>).map(([day, hours]) => ({ day, hours: toNumber(hours) }));
  }
  return [];
}

/** 1.5 → "1h 30m" */
export function formatHours(hours: number): string {
  let h = Math.floor(hours);
  let m = Math.round((hours - h) * 60);
  if (m === 60) {
    h += 1;
    m = 0;
  }
  return `${h}h ${m}m`;
}

/** Average hours per day of the week, as the previous dashboard showed it. */
export function weeklyAverage(days: DayActivity[]): number {
  return days.length ? days.reduce((sum, d) => sum + d.hours, 0) / days.length : 0;
}

const ENGINE_TYPES: Record<BoardExamKind, TestTypeKey> = { mock: 'mock', pyq: 'pyq', mid_term: 'mid', final: 'final' };
const KINDS = Object.keys(ENGINE_TYPES) as BoardExamKind[];

/** A board PYQ paper teased to students without a plan ("Get Ready For Your Exams"). */
export interface PyqTeaser {
  title: string;
  className: string;
  year: number;
  subjectId: string;
  image: string | null;
}

export const dashboardApi = {
  async pyqTeasers(exam: ExamRef): Promise<PyqTeaser[]> {
    type Raw = { year?: unknown; subject?: unknown; title?: unknown; image?: unknown; class?: unknown };
    const body = assertOk(await apiClient.get<Envelope<{ pyq?: Raw[] }>>(`${dashboardApiBase(exam)}/pyq-subjects`));
    return (body.data?.pyq ?? []).map((p) => ({
      title: text(p.title) ?? '',
      className: text(p.class) ?? '',
      year: toNumber(p.year),
      subjectId: p.subject === null || p.subject === undefined ? '' : String(p.subject),
      image: text(p.image),
    }));
  },

  async boardOverview(exam: ExamRef, classId: number): Promise<{ activity: DayActivity[] }> {
    type Raw = { week_activity?: unknown };
    const body = assertOk(
      await apiClient.get<Envelope<Raw>>(`${dashboardApiBase(exam)}/overview`, {
        params: { class_id: classId },
      }),
    );
    return { activity: toActivity(body.data?.week_activity) };
  },

  async competitiveActivity(exam: ExamRef, classId: number): Promise<DayActivity[]> {
    const body = assertOk(
      await apiClient.get<Envelope<unknown>>(`${dashboardApiBase(exam)}/weekly-activity`, {
        params: { class_id: classId },
      }),
    );
    return toActivity(body.data);
  },

  async subjectScores(exam: ExamRef, classId: number): Promise<{ overall: number; subjects: SubjectScore[] }> {
    const body = assertOk(
      await apiClient.get<Envelope<{ overall_percent?: unknown; result_data?: SubjectScore[] }>>(
        `${dashboardApiBase(exam)}/classes/${classId}/subject-scores`,
      ),
    );
    return {
      overall: Math.floor(toNumber(body.data?.overall_percent)),
      subjects: (body.data?.result_data ?? []).map((s) => ({
        subject: s.subject,
        thisAttempt: toNumber(s.thisAttempt),
        lastAttempt: toNumber(s.lastAttempt),
      })),
    };
  },

  async boardSubjects(exam: ExamRef, classId: number): Promise<SubjectOverview[]> {
    type Raw = { subject_id: number | string; subject_name: string; course_count?: unknown; module_count?: unknown };
    const body = assertOk(
      await apiClient.get<Envelope<{ subjects?: Raw[] }>>(`${dashboardApiBase(exam)}/classes/${classId}/subjects`),
    );
    return (body.data?.subjects ?? []).map((s) => ({
      id: String(s.subject_id),
      name: s.subject_name,
      courseCount: toNumber(s.course_count),
      chapterCount: toNumber(s.module_count),
    }));
  },

  /**
   * Prepzy Advantage: subjects of the class picked in the class switcher ("N Books · N Chapters"); every plan class's
   * when `classId` is null. Empty without a plan.
   */
  async advantageSubjects(exam: ExamRef, classId: number | null = null): Promise<SubjectOverview[]> {
    type Raw = { subject_id: number | string; subject_name?: string; book_count?: unknown; chapter_count?: unknown };
    const body = assertOk(
      await apiClient.get<Envelope<{ subjects?: Raw[] }>>(`${dashboardApiBase(exam)}/subjects`, {
        params: { class_id: classId },
      }),
    );
    return (body.data?.subjects ?? [])
      .map((s) => ({
        id: String(s.subject_id),
        name: (s.subject_name ?? '').trim(),
        courseCount: toNumber(s.book_count),
        chapterCount: toNumber(s.chapter_count),
      }))
      .filter((s) => s.name);
  },

  async continueCourses(exam: ExamRef, classId: number): Promise<ContinueCourse[]> {
    type Raw = {
      course_id: number | string;
      course_name?: string;
      class_name?: string;
      subject_name?: string;
      image?: string | null;
      progress_percentage?: unknown;
    };
    const body = assertOk(
      await apiClient.get<Envelope<{ courses?: Raw[] }>>(
        `${dashboardApiBase(exam)}/classes/${classId}/continue-courses`,
      ),
    );
    return (body.data?.courses ?? []).map((c) => ({
      courseId: String(c.course_id),
      name: c.course_name ?? '',
      className: c.class_name ?? '',
      subjectName: c.subject_name ?? '',
      image: text(c.image),
      percent: Math.round(toNumber(c.progress_percentage)),
    }));
  },

  /** Board papers the student started but hasn't submitted (backend returns the latest 4). */
  async continueTests(exam: ExamRef, classId: number): Promise<ContinueTest[]> {
    type Raw = {
      set_id: number | string;
      set_number?: unknown;
      exam_type?: string;
      progress_percentage?: unknown;
      class_name?: string;
    };
    const body = assertOk(
      await apiClient.get<Envelope<{ exams?: Raw[] } | Raw[]>>(
        `${dashboardApiBase(exam)}/classes/${classId}/continue-exams`,
      ),
    );
    const data = body.data;
    const rows = Array.isArray(data) ? data : (data?.exams ?? []);
    return rows.map((row) => {
      const kind = KINDS.find((k) => k === row.exam_type);
      return {
        kind: kind ?? 'other',
        testType: kind ? ENGINE_TYPES[kind] : null,
        setId: String(row.set_id),
        setNumber: String(row.set_number ?? row.set_id),
        className: row.class_name ?? '',
        percent: Math.round(toNumber(row.progress_percentage)),
      };
    });
  },

  async competitiveProgress(exam: ExamRef, classId: number): Promise<SubjectProgress[]> {
    type Raw = {
      subject_id?: unknown;
      subject_name: string;
      completed_chapters?: unknown;
      total_chapters?: unknown;
      progress_percentage?: unknown;
      course_ids?: unknown;
    };
    const body = assertOk(
      await apiClient.get<Envelope<Raw[]>>(`${dashboardApiBase(exam)}/subject-progress`, {
        params: { class_id: classId },
      }),
    );
    return (body.data ?? []).map((s) => {
      let ids = s.course_ids;
      if (typeof ids === 'string') {
        try {
          ids = JSON.parse(ids);
        } catch {
          ids = [];
        }
      }
      const first: unknown = Array.isArray(ids) ? ids[0] : undefined;
      return {
        id: String(s.subject_id ?? ''),
        name: s.subject_name.replace(/^NEET[-\s]*/i, ''),
        completed: toNumber(s.completed_chapters),
        total: toNumber(s.total_chapters),
        percent: Math.round(toNumber(s.progress_percentage)),
        courseId: first === undefined || first === null ? null : String(first),
      };
    });
  },

  /** Null when there's no referral summary (the teaser card is hidden, as before). */
  async referralSummary(): Promise<ReferralSummary | null> {
    const body =
      await apiClient.get<Envelope<{ balance?: unknown; friendCount?: unknown; tier?: string }>>('/api/v4/referral/me');
    if (!body?.success || !body.data || Array.isArray(body.data)) return null;
    return {
      balance: toNumber(body.data.balance),
      friendCount: toNumber(body.data.friendCount),
      tier: body.data.tier === 'paid' ? 'paid' : 'free',
    };
  },

  /**
   * Board dashboard "New on Prepzy" popup: Prepzy Advantage for this class, or null when the backend has nothing to
   * offer (no live paid Advantage plan for the class, no books, or the student already owns it).
   */
  async advantageOffer(exam: ExamRef, classId: number): Promise<AdvantageOffer | null> {
    type Raw = {
      exam?: { exam_slice?: unknown };
      class?: { class_id?: unknown; class_title?: unknown; stream_name?: unknown };
      other_board?: unknown;
      subjects?: { subject_id?: unknown; subject_name?: unknown; books?: { course_id?: unknown; title?: unknown }[] }[];
      plan?: { duration_months?: unknown; price?: unknown; valid_till?: unknown };
    };
    const body = assertOk(
      await apiClient.get<Envelope<Raw | null>>(`${dashboardApiBase(exam)}/classes/${classId}/advantage-offer`),
    );
    const data = body.data;
    const examSlug = text(data?.exam?.exam_slice);
    const subjects = (data?.subjects ?? [])
      .map((s) => ({
        id: String(s.subject_id ?? ''),
        name: text(s.subject_name) ?? '',
        books: (s.books ?? []).map((b) => text(b.title)?.trim() ?? '').filter(Boolean),
      }))
      .filter((s) => s.name && s.books.length);
    if (!data || !examSlug || !data.plan || !subjects.length) return null;
    const validTill = text(data.plan.valid_till);
    return {
      examSlug,
      classId: toNumber(data.class?.class_id) || classId,
      classTitle: text(data.class?.class_title) ?? '',
      streamName: text(data.class?.stream_name),
      otherBoard: data.other_board === true,
      subjects,
      plan: {
        durationMonths: toNumber(data.plan.duration_months),
        price: toNumber(data.plan.price),
        validTill: validTill && !Number.isNaN(new Date(validTill).getTime()) ? validTill : null,
      },
    };
  },
};
