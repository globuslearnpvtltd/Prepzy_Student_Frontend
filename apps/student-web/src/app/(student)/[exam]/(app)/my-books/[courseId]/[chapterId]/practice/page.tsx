import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PracticeScreen } from '@/features/my-books';
import { resolveExam } from '@/shared/config/exam-resolver';

export const metadata: Metadata = { title: 'Practice test' };

/** /[exam]/my-books/[courseId]/[chapterId]/practice — a Prepzy Advantage chapter's practice test (?attempt= its result). */
export default async function ChapterPracticePage({ params }: { params: Promise<{ exam: string; courseId: string; chapterId: string }> }) {
  const { exam: slug, courseId, chapterId } = await params;
  const exam = await resolveExam(slug);
  const course = Number(courseId);
  const chapter = Number(chapterId);
  if (!exam || exam.category !== 'prepzy-advantage' || !Number.isInteger(course) || course <= 0 || !Number.isInteger(chapter) || chapter <= 0) notFound();
  return <PracticeScreen courseId={course} moduleId={chapter} />;
}
