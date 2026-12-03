import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AdvantageAllSubjects } from '@/features/dashboard';
import { resolveExam } from '@/shared/config/exam-resolver';

export const metadata: Metadata = { title: 'All subjects' };

/** /[exam]/subjects — a Prepzy Advantage student's subjects (Figma Web + Responsive M · 01.2, the dashboard's "See all"). */
export default async function SubjectsPage({ params }: { params: Promise<{ exam: string }> }) {
  const { exam: slug } = await params;
  const exam = await resolveExam(slug);
  if (!exam || exam.category !== 'prepzy-advantage') notFound();
  return <AdvantageAllSubjects />;
}
