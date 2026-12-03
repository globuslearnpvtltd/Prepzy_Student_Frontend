import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { MyBooksScreen } from '@/features/my-books';
import { resolveExam } from '@/shared/config/exam-resolver';

export const metadata: Metadata = { title: 'My Books' };

/** /[exam]/my-books — Prepzy Advantage's study library (?subject= preselects a subject). */
export default async function MyBooksPage({ params }: { params: Promise<{ exam: string }> }) {
  const exam = await resolveExam((await params).exam);
  if (!exam || exam.category !== 'prepzy-advantage') notFound();
  return (
    <Suspense>
      <MyBooksScreen />
    </Suspense>
  );
}
