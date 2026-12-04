import { dashboardApiBase, type ExamRef } from '@/shared/config/exams';
import { apiClient } from '@/shared/lib/api-client';
import { assertOk } from '@/shared/lib/unwrap';

/**
 * Prepzy Advantage "My Books" (Figma 03.1): the books of the student's plan classes, by subject.
 * GET {dashboardApiBase}/library → { class_name, book_count, subjects: [{ subject_id, subject_name, books: [{ course_id,
 * title, author, image, chapter_count, topic_count }], continue: [{ module_id, chapter_title, course_id, book_title,
 * image, opened_at }] }] }. Empty without an active plan.
 */

/** Query key of the library (My Books, the dashboard's Continue learning). */
export const myBooksKey = (exam: { category: string; examId: number }) =>
  ['my-books', exam.category, exam.examId] as const;

export interface LibraryBook {
  courseId: number;
  title: string;
  /** null until the CMS stores authors; the card leaves the line out. */
  author: string | null;
  image: string | null;
  chapterCount: number;
  topicCount: number;
}

/**
 * "Continue learning" is book-wise: one per book the student has used — the chapter they used last in it (notes,
 * workbook or practice test), newest first.
 */
export interface ContinueChapter {
  moduleId: number;
  chapterTitle: string;
  courseId: number;
  bookTitle: string;
  image: string | null;
  /** When the student last used the chapter (ISO), or null. */
  openedAt: string | null;
}

export interface LibrarySubject {
  id: string;
  name: string;
  books: LibraryBook[];
  /** Empty: no "Continue learning" (03.1); one: the wide card (03.2); more: featured card + rows (03.3). */
  continue: ContinueChapter[];
}

export interface Library {
  /** "Class 10" (the plan classes, title-cased). */
  className: string;
  bookCount: number;
  subjects: LibrarySubject[];
}

type Raw = Record<string, unknown>;
type Envelope<T> = { success?: boolean; data?: T };

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const count = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
};

/** "MATHEMATICS" → "Mathematics", "CLASS 10" → "Class 10"; mixed-case names stay as written. */
export const displayName = (name: string): string =>
  /[a-z]/.test(name)
    ? name
    : name
        .toLowerCase()
        .replace(/(^|[\s·(/-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());

/**
 * How a book's name is shown on Prepzy Advantage pages: "Based on HC Verma 11" (the content is based on the book, not
 * the book itself). Empty stays empty; a name already saying it isn't doubled.
 */
export const basedOn = (title: string): string => {
  const name = title.trim();
  return !name || /^based on\b/i.test(name) ? name : `Based on ${name}`;
};

export function toLibrary(raw: Raw | null | undefined): Library {
  const subjects = (Array.isArray(raw?.subjects) ? (raw.subjects as Raw[]) : [])
    .map((subject) => ({
      id: String(subject.subject_id ?? ''),
      name: displayName(text(subject.subject_name)),
      books: (Array.isArray(subject.books) ? (subject.books as Raw[]) : [])
        .map((book) => ({
          courseId: Number(book.course_id),
          title: text(book.title),
          author: text(book.author) || null,
          image: text(book.image) || null,
          chapterCount: count(book.chapter_count),
          topicCount: count(book.topic_count),
        }))
        .filter((book) => Number.isFinite(book.courseId) && book.courseId > 0 && book.title),
      continue: (Array.isArray(subject.continue) ? (subject.continue as Raw[]) : [])
        .map((chapter) => ({
          moduleId: Number(chapter.module_id),
          chapterTitle: text(chapter.chapter_title),
          courseId: Number(chapter.course_id),
          bookTitle: text(chapter.book_title),
          image: text(chapter.image) || null,
          openedAt: text(chapter.opened_at) || null,
        }))
        .filter((chapter) => Number.isFinite(chapter.moduleId) && chapter.moduleId > 0 && chapter.chapterTitle)
        .slice(0, 3),
    }))
    .filter((subject) => subject.id && subject.name && subject.books.length);
  return {
    className: displayName(text(raw?.class_name)),
    bookCount: subjects.reduce((total, subject) => total + subject.books.length, 0),
    subjects,
  };
}

/** A chapter's learning-journey step (Figma 04.2): Notes → Workbook → Practice test. */
export type StepStatus = 'not_started' | 'in_progress' | 'completed';
export const JOURNEY_STEPS = ['notes', 'workbook', 'practiceTest'] as const;
export type JourneyStep = (typeof JOURNEY_STEPS)[number];

export interface BookChapter {
  moduleId: number;
  /** 1, 2, 3 … in the book's order. */
  number: number;
  title: string;
  status: StepStatus;
  steps: Record<JourneyStep, StepStatus>;
}

/**
 * The book's learning items: every chapter's Notes, Workbook and Practice test. `left` = the items not completed yet
 * (in-progress ones included).
 */
export function bookItems(book: Pick<BookDetail, 'chapters'>) {
  const statuses = book.chapters.flatMap((chapter) => JOURNEY_STEPS.map((step) => chapter.steps[step]));
  const done = statuses.filter((status) => status === 'completed').length;
  const inProgress = statuses.filter((status) => status === 'in_progress').length;
  return {
    total: statuses.length,
    done,
    inProgress,
    left: statuses.length - done,
    percent: statuses.length ? Math.round((done / statuses.length) * 100) : 0,
  };
}

export interface BookDetail {
  courseId: number;
  title: string;
  author: string | null;
  image: string | null;
  subjectId: string;
  subjectName: string;
  chapters: BookChapter[];
}

const status = (value: unknown): StepStatus =>
  value === 'completed' || value === 'in_progress' ? value : 'not_started';

/**
 * GET {dashboardApiBase}/books/:courseId → { course_id, title, author, image, subject_id, subject_name, class_name,
 * chapters: [{ module_id, number, title, topic_count, status, steps: { notes, workbook, practice_test } }] }.
 */
const toChapter = (chapter: Raw, index: number): BookChapter => {
  const steps = (chapter.steps && typeof chapter.steps === 'object' ? chapter.steps : {}) as Raw;
  return {
    moduleId: Number(chapter.module_id),
    number: count(chapter.number) || index + 1,
    title: text(chapter.title),
    status: status(chapter.status),
    steps: { notes: status(steps.notes), workbook: status(steps.workbook), practiceTest: status(steps.practice_test) },
  };
};
const validChapter = (chapter: BookChapter) =>
  Number.isFinite(chapter.moduleId) && chapter.moduleId > 0 && !!chapter.title;

export function toBookDetail(raw: Raw | null | undefined, courseId: number): BookDetail {
  const chapters = (Array.isArray(raw?.chapters) ? (raw.chapters as Raw[]) : []).map(toChapter).filter(validChapter);
  return {
    courseId,
    title: text(raw?.title),
    author: text(raw?.author) || null,
    image: text(raw?.image) || null,
    subjectId: String(raw?.subject_id ?? ''),
    subjectName: displayName(text(raw?.subject_name)),
    chapters,
  };
}

/** A topic of a chapter's notes (one of its lectures) and whether the student has read it. */
export interface NotesTopic {
  lectureId: number;
  title: string;
  read: boolean;
}

/** A chapter's notes page (Figma 05). */
export interface NotesPage {
  courseId: number;
  bookTitle: string;
  subjectId: string;
  subjectName: string;
  chapter: BookChapter;
  /** The book's chapters, for "Change chapter". */
  chapters: { moduleId: number; number: number; title: string }[];
  topics: NotesTopic[];
  /** The chapter's notes document, or null until it is published. */
  html: string | null;
}

/**
 * GET {dashboardApiBase}/books/:courseId/chapters/:moduleId/notes → { book: { course_id, title, subject_id,
 * subject_name }, chapter, chapters: [{ module_id, number, title }], topics: [{ lecture_id, title, completed }],
 * notes_html }. POST …/notes/read answers the same.
 */
export function toNotesPage(raw: Raw | null | undefined, courseId: number, moduleId: number): NotesPage {
  const book = (raw?.book && typeof raw.book === 'object' ? raw.book : {}) as Raw;
  const chapter = toChapter(
    (raw?.chapter && typeof raw.chapter === 'object' ? raw.chapter : { module_id: moduleId }) as Raw,
    0,
  );
  return {
    courseId,
    bookTitle: text(book.title),
    subjectId: String(book.subject_id ?? ''),
    subjectName: displayName(text(book.subject_name)),
    chapter,
    chapters: (Array.isArray(raw?.chapters) ? (raw.chapters as Raw[]) : [])
      .map((item, index) => ({
        moduleId: Number(item.module_id),
        number: count(item.number) || index + 1,
        title: text(item.title),
      }))
      .filter((item) => Number.isFinite(item.moduleId) && item.moduleId > 0 && item.title),
    topics: (Array.isArray(raw?.topics) ? (raw.topics as Raw[]) : [])
      .map((topic) => ({
        lectureId: Number(topic.lecture_id),
        title: text(topic.title),
        read: topic.completed === true || topic.completed === 1,
      }))
      .filter((topic) => Number.isFinite(topic.lectureId) && topic.lectureId > 0 && topic.title),
    html: typeof raw?.notes_html === 'string' && raw.notes_html.trim() ? raw.notes_html : null,
  };
}

/** `classId` on every call: the class picked in the class switcher (null: every plan class). */
const byClass = (classId: number | null) => ({ params: { class_id: classId } });

export const myBooksApi = {
  async notes(exam: ExamRef, courseId: number, moduleId: number, classId: number | null = null): Promise<NotesPage> {
    const body = assertOk(
      await apiClient.get<Envelope<Raw>>(
        `${dashboardApiBase(exam)}/books/${courseId}/chapters/${moduleId}/notes`,
        byClass(classId),
      ),
    );
    return toNotesPage(body?.data ?? null, courseId, moduleId);
  },

  /** Marks topics as read (all the chapter's when `lectureIds` is empty); answers the page after marking. */
  async markNotesRead(
    exam: ExamRef,
    courseId: number,
    moduleId: number,
    lectureIds: number[] = [],
    classId: number | null = null,
  ): Promise<NotesPage> {
    const body = assertOk(
      await apiClient.post<Envelope<Raw>>(
        `${dashboardApiBase(exam)}/books/${courseId}/chapters/${moduleId}/notes/read`,
        { lecture_ids: lectureIds },
        byClass(classId),
      ),
    );
    return toNotesPage(body?.data ?? null, courseId, moduleId);
  },

  async library(exam: ExamRef, classId: number | null = null): Promise<Library> {
    const body = assertOk(await apiClient.get<Envelope<Raw>>(`${dashboardApiBase(exam)}/library`, byClass(classId)));
    return toLibrary(body?.data ?? null);
  },

  async book(exam: ExamRef, courseId: number, classId: number | null = null): Promise<BookDetail> {
    const body = assertOk(
      await apiClient.get<Envelope<Raw>>(`${dashboardApiBase(exam)}/books/${courseId}`, byClass(classId)),
    );
    return toBookDetail(body?.data ?? null, courseId);
  },
};
