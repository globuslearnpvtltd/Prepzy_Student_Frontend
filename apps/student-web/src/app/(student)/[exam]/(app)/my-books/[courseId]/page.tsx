import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ChaptersScreen } from '@/features/my-books';
import { resolveExam } from '@/shared/config/exam-resolver';

export const metadata: Metadata = { title: 'Chapters' };

/** /[exam]/my-books/[courseId] — a Prepzy Advantage book's chapters (?chapter= opens one). */
export default async function BookChaptersPage({ params }: { params: Promise<{ exam: string; courseId: string }> }) {
  const { exam: slug, courseId } = await params;
  const exam = await resolveExam(slug);
  const id = Number(courseId);
  if (!exam || exam.category !== 'prepzy-advantage' || !Number.isInteger(id) || id <= 0) notFound();
  return (
    <Suspense>
      <ChaptersScreen courseId={id} />
    </Suspense>
  );
}
