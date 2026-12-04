import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FullPlanScreen } from '@/features/crash-course/ui';
import { resolveExam } from '@/shared/config/exam-resolver';

export const metadata: Metadata = { title: 'Full calendar' };

/** /[exam]/plan — the crash course full calendar (the only one; no modal). Crash course exams only. */
export default async function Page({ params }: { params: Promise<{ exam: string }> }) {
  const { exam: slug } = await params;
  if ((await resolveExam(slug))?.category !== 'crash-course') notFound();
  return <FullPlanScreen />;
}
