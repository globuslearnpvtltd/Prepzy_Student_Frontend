import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { NotesScreen } from '@/features/my-books';
import { resolveExam } from '@/shared/config/exam-resolver';

export const metadata: Metadata = { title: 'Notes' };

/** /[exam]/my-books/[courseId]/[chapterId]/notes — a Prepzy Advantage chapter's notes. */
export default async function ChapterNotesPage({ params }: { params: Promise<{ exam: string; courseId: string; chapterId: string }> }) {
  const { exam: slug, courseId, chapterId } = await params;
  const exam = await resolveExam(slug);
  const course = Number(courseId);
  const chapter = Number(chapterId);
  if (!exam || exam.category !== 'prepzy-advantage' || !Number.isInteger(course) || course <= 0 || !Number.isInteger(chapter) || chapter <= 0) notFound();
  return <NotesScreen courseId={course} moduleId={chapter} />;
}
