import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProgressScreen as AdvantageProgressScreen } from '@/features/advantage-progress';
import { ProgressScreen as CrashProgressScreen } from '@/features/crash-course/ui';
import { resolveExam } from '@/shared/config/exam-resolver';

export const metadata: Metadata = { title: 'Progress' };

/**
 * /[exam]/progress: one URL, two screens by category.
 * - Prepzy Advantage: the student's progress (Figma 14.1 / 14.2).
 * - Crash course: marks, streak and tests (the phone bar's Stats).
 * Other categories have no progress page.
 */
export default async function ProgressPage({ params }: { params: Promise<{ exam: string }> }) {
  const { exam: slug } = await params;
  const category = (await resolveExam(slug))?.category;
  if (category === 'prepzy-advantage') return <AdvantageProgressScreen />;
  if (category === 'crash-course') return <CrashProgressScreen />;
  notFound();
}
