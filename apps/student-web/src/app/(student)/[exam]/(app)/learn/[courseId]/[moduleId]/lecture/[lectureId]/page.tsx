import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LectureScreen } from '@/features/learn/ui';
import { resolveExam } from '@/shared/config/exam-resolver';
import { isBoardLike } from '@/shared/config/exams';

export const metadata: Metadata = { title: 'Lecture' };

type Params = Promise<{ exam: string; courseId: string; moduleId: string; lectureId: string }>;

/** /[exam]/learn/[courseId]/[moduleId]/lecture/[lectureId] — a board lecture (also a crash course's: header search results). */
export default async function LecturePage({ params }: { params: Params }) {
  const { exam: slug, courseId, moduleId, lectureId } = await params;
  if (!isBoardLike((await resolveExam(slug))?.category)) notFound();
  return <LectureScreen courseId={courseId} moduleId={moduleId} lectureId={lectureId} />;
}
