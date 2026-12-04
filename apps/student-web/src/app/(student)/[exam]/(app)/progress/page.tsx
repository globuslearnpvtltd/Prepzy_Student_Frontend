import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProgressScreen } from '@/features/crash-course/ui';
import { resolveExam } from '@/shared/config/exam-resolver';

export const metadata: Metadata = { title: 'Progress' };

/** /[exam]/progress — marks, streak and tests (the phone bar's Stats). Crash course exams only. */
export default async function Page({ params }: { params: Promise<{ exam: string }> }) {
  const { exam: slug } = await params;
  if ((await resolveExam(slug))?.category !== 'crash-course') notFound();
  return <ProgressScreen />;
}
