import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { AskSocratesScreen } from '@/features/advantage-socrates';
import { resolveExam } from '@/shared/config/exam-resolver';

export const metadata: Metadata = { title: 'Ask Socrates' };

/** /[exam]/ask-socrates[?doubt=ID] — a Prepzy Advantage student's doubts, answered by Socrates (Figma 13). */
export default async function AskSocratesPage({ params }: { params: Promise<{ exam: string }> }) {
  const { exam: slug } = await params;
  const exam = await resolveExam(slug);
  if (!exam || exam.category !== 'prepzy-advantage') notFound();
  return (
    <Suspense fallback={null}>
      <AskSocratesScreen />
    </Suspense>
  );
}
