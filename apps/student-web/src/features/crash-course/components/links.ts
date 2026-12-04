import type { ExamConfig } from '@/shared/config/exams';
import { routes } from '@/shared/config/routes';
import type { SessionCard } from '../api';

type Exam = Pick<ExamConfig, 'slug'>;

/** Where a session opens (Day → Chapter → Task): its chapter page, else (papers, subject revision) the session page. */
export const sessionHref = (exam: Exam, session: Pick<SessionCard, 'chapter' | 'sessionId'>) =>
  session.chapter
    ? routes.crashChapter(exam.slug, session.chapter.planChapterId)
    : routes.crashSession(exam.slug, session.sessionId);

/** Continue / Start: straight to the session's next task, else its page. */
export const continueHref = (exam: Exam, session: Pick<SessionCard, 'chapter' | 'sessionId' | 'nextItemId'>) =>
  session.nextItemId ? routes.crashItem(exam.slug, session.sessionId, session.nextItemId) : sessionHref(exam, session);
