import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProgressScreen } from '@/features/advantage-progress';
import { ProgressScreen as CrashProgressScreen } from '@/features/crash-course/ui';
import { resolveExam } from '@/shared/config/exam-resolver';

export const metadata: Metadata = { title: 'Progress' };

/**
 * /[exam]/progress — Prepzy Advantage: the student's progress (Figma 14.1 / 14.2); crash course: marks, streak and
 * tests (the phone bar's Stats). Other categories have no Progress page.
 */
export default async function ProgressPage({ params }: { params: Promise<{ exam: string }> }) {
  const { exam: slug } = await params;
  const exam = await resolveExam(slug);
  if (exam?.category === 'crash-course') return <CrashProgressScreen />;
  if (!exam || exam.category !== 'prepzy-advantage') notFound();
  return <ProgressScreen />;
}
