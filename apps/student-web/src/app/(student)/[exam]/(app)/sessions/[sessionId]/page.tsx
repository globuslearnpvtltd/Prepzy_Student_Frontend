import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SessionScreen } from '@/features/crash-course/ui';
import { resolveExam } from '@/shared/config/exam-resolver';

export const metadata: Metadata = { title: 'Session' };

/** /[exam]/sessions/[sessionId] — a crash course session (papers, subject revision, lists). Crash course exams only. */
export default async function Page({ params }: { params: Promise<{ exam: string; sessionId: string }> }) {
  const { exam: slug, sessionId } = await params;
  if ((await resolveExam(slug))?.category !== 'crash-course') notFound();
  return <SessionScreen sessionId={sessionId} />;
}
