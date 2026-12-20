import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { SolverDiscovery, SyllabusCards } from '@/features/dashboard';
import { LearnScreen } from '@/features/learn/ui';
import { resolveExam } from '@/shared/config/exam-resolver';
import { routes } from '@/shared/config/routes';

export const metadata: Metadata = { title: 'Learn' };

/**
 * /[exam]/learn: the board Learn screen. Other categories have no Learn page (NEET opens its chapters from the
 * dashboard; user, 2026-12-18), so old links go to the dashboard.
 */
export default async function LearnPage({ params }: { params: Promise<{ exam: string }> }) {
  const exam = await resolveExam((await params).exam);
  if (!exam) notFound();
  if (exam.category !== 'board') redirect(routes.dashboard(exam.slug));
  return (
    <LearnScreen
      aside={
        <>
          <SolverDiscovery />
          <SyllabusCards />
        </>
      }
    />
  );
}
