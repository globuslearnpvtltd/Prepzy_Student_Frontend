import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ItemScreen } from '@/features/crash-course/ui';
import { resolveExam } from '@/shared/config/exam-resolver';

export const metadata: Metadata = { title: 'Task' };

/** /[exam]/sessions/[sessionId]/items/[itemId] — one task: video, notes, questions, test or paper. Crash course exams only. */
export default async function Page({
  params,
}: {
  params: Promise<{ exam: string; sessionId: string; itemId: string }>;
}) {
  const { exam: slug, sessionId, itemId } = await params;
  if ((await resolveExam(slug))?.category !== 'crash-course') notFound();
  return <ItemScreen sessionId={sessionId} itemId={itemId} />;
}
