import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ChapterScreen } from '@/features/crash-course/ui';
import { resolveExam } from '@/shared/config/exam-resolver';

export const metadata: Metadata = { title: 'Chapter' };

/** /[exam]/chapter/[planChapterId] — a crash course chapter: its four steps over several days. Crash course exams only. */
export default async function Page({ params }: { params: Promise<{ exam: string; planChapterId: string }> }) {
  const { exam: slug, planChapterId } = await params;
  if ((await resolveExam(slug))?.category !== 'crash-course') notFound();
  return <ChapterScreen planChapterId={planChapterId} />;
}
