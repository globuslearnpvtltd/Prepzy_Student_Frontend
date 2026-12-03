import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProgressScreen } from '@/features/advantage-progress';
import { resolveExam } from '@/shared/config/exam-resolver';

export const metadata: Metadata = { title: 'Progress' };

/** /[exam]/progress — a Prepzy Advantage student's progress (Figma 14.1 / 14.2). */
export default async function ProgressPage({ params }: { params: Promise<{ exam: string }> }) {
  const { exam: slug } = await params;
  const exam = await resolveExam(slug);
  if (!exam || exam.category !== 'prepzy-advantage') notFound();
  return <ProgressScreen />;
}
