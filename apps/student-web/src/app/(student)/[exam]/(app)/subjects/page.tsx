import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AdvantageAllSubjects, CuetAllSubjects } from '@/features/dashboard';
import { resolveExam } from '@/shared/config/exam-resolver';

export const metadata: Metadata = { title: 'All subjects' };

/** /[exam]/subjects — every subject's card (the dashboard's "See all"): Prepzy Advantage's, or CUET's by exam_slice. */
export default async function SubjectsPage({ params }: { params: Promise<{ exam: string }> }) {
  const { exam: slug } = await params;
  const exam = await resolveExam(slug);
  if (exam?.examSlice.toLowerCase() === 'cuet-ug') return <CuetAllSubjects />;
  if (!exam || exam.category !== 'prepzy-advantage') notFound();
  return <AdvantageAllSubjects />;
}
