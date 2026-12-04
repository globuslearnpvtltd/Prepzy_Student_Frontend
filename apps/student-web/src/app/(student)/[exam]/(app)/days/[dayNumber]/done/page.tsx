import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DayDoneScreen } from '@/features/crash-course/ui';
import { resolveExam } from '@/shared/config/exam-resolver';

export const metadata: Metadata = { title: 'Day done' };

/** /[exam]/days/[dayNumber]/done — "Day n done". Crash course exams only. */
export default async function Page({ params }: { params: Promise<{ exam: string; dayNumber: string }> }) {
  const { exam: slug, dayNumber } = await params;
  if ((await resolveExam(slug))?.category !== 'crash-course') notFound();
  return <DayDoneScreen dayNumber={dayNumber} />;
}
