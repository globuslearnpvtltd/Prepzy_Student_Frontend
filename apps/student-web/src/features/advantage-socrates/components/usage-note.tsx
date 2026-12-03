'use client';

import { cx } from '@prepzy/design-system';
import { useQuery } from '@tanstack/react-query';
import { usePickedClass } from '@/features/exam-engine';
import { useExam } from '@/shared/hooks/use-exam';
import { socratesApi } from '../api';

/** Shown from this share of the day's Socrates limit (PRD: a quiet counter at 80%). */
const SHOW_FROM = 0.8;

/** The cached usage of the day's Socrates helps; invalidate it after a doubt or a workbook chat starts. */
export const socratesUsageKey = (exam: { category: string; examId: number }) =>
  ['advantage-socrates', exam.category, exam.examId, 'usage'] as const;

/**
 * Prepzy Advantage (LRN-14): a quiet "N of M Socrates helps used today" once 80% of the day's limit is used (Ask
 * Socrates doubts and workbook questions' chats share it; it resets at 5 AM). Nothing below 80%, for an unlimited
 * plan, or while it loads.
 */
export function SocratesUsageNote({ className }: { className?: string }) {
  const exam = useExam();
  const { classId, classPending } = usePickedClass();
  const usage = useQuery({
    queryKey: [...socratesUsageKey(exam), classId],
    queryFn: () => socratesApi.usage(exam, classId),
    enabled: !classPending,
    staleTime: 30_000,
  });
  const data = usage.data;
  if (!data || data.limit === null || data.limit <= 0 || data.used < Math.ceil(data.limit * SHOW_FROM)) return null;
  const done = data.used >= data.limit;
  return (
    <p role="status" className={cx('text-spotlight-caption m-0 text-[12px] leading-4', className)}>
      {done
        ? `All ${data.limit} Socrates helps used today · resets at 5 AM`
        : `${data.used} of ${data.limit} Socrates helps used today · resets at 5 AM`}
    </p>
  );
}
