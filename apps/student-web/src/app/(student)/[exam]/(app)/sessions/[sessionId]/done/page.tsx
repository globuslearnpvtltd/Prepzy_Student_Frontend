import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SessionDoneScreen } from '@/features/crash-course/ui';
import { resolveExam } from '@/shared/config/exam-resolver';

export const metadata: Metadata = { title: 'Session done' };

/** /[exam]/sessions/[sessionId]/done — "{Subject} done for today". Crash course exams only. */
export default async function Page({ params }: { params: Promise<{ exam: string; sessionId: string }> }) {
  const { exam: slug, sessionId } = await params;
  if ((await resolveExam(slug))?.category !== 'crash-course') notFound();
  return <SessionDoneScreen sessionId={sessionId} />;
}
