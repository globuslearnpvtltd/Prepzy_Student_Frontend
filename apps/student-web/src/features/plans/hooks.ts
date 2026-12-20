'use client';

import { useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useMemo } from 'react';
import { planName, rememberedExam, type ActivePlan } from '@/features/auth';
import { examDesignFor, findExam, type ExamConfig, type ExamRef } from '@/shared/config/exams';
import { useExamCatalog } from '@/shared/hooks/use-exam-catalog';
import { isPlanCategory, plansApi, type PlanCategory } from './api';
import type { CatalogExam } from './catalog';

const STALE = 5 * 60_000;

export const planKeys = {
  all: ['plans'] as const,
  catalog: (exam: ExamRef, classId?: number | null) =>
    ['plans', 'catalog', exam.category, exam.examId, classId ?? null] as const,
  limits: (exam: ExamRef, classId: number | null = null) =>
    ['plans', 'limits', exam.category, exam.examId, classId] as const,
  coupons: (exam: ExamRef) => ['plans', 'coupons', exam.category, exam.examId] as const,
  quote: (exam: ExamRef, priceId: number, coupon: string | null) =>
    ['plans', 'quote', exam.category, exam.examId, priceId, coupon] as const,
  purchases: (exam: ExamRef) => ['plans', 'purchases', exam.category, exam.examId] as const,
  /** Manage Plans: every exam of the student. */
  overview: () => ['plans', 'overview'] as const,
};

/** An exam that can be bought: its category, slice, name and exam_id from GET /api/v4/exams. */
export interface PlanExam extends ExamRef {
  category: PlanCategory;
  examSlice: string;
  name: string;
  /** The app's route for the exam, when it has pages for it. */
  slug: string | null;
}

const combineCatalogs = (results: UseQueryResult<CatalogExam>[]) => ({
  pending: results.some((result) => result.isPending),
  data: results.map((result) => result.data ?? null),
  errors: results.map((result) => result.error ?? null),
});

/**
 * The purchasable exams of GET /api/v4/exams: every active exam of a plan category (one the app can sell), with the
 * app's route of each when it has pages (an exam_slice that can't be a URL still sells; it just has no route).
 * `others` = the active exams the app can't sell yet (a category without billing support): the purchase page lists
 * them too, as "Plans coming soon", so a new exam never silently disappears.
 */
export function usePlanExams() {
  const examList = useExamCatalog();
  const { exams, others } = useMemo(() => {
    const sellable: PlanExam[] = [];
    const unsellable: { examId: number; name: string; category: string }[] = [];
    for (const entry of examList.data ?? []) {
      if (isPlanCategory(entry.category)) {
        const design = examDesignFor(entry);
        sellable.push({
          examId: entry.examId,
          category: entry.category,
          examSlice: entry.examSlice,
          name: entry.name,
          slug: design?.slug ?? null,
        });
      } else {
        unsellable.push({ examId: entry.examId, name: entry.name, category: entry.category });
      }
    }
    return { exams: sellable, others: unsellable };
  }, [examList.data]);
  return { exams, others, query: examList };
}

/** Does an ?exam= value name this exam? It may be the exam id, its slice or its app route. */
export const namesExam = (value: string, exam: Pick<PlanExam, 'examId' | 'examSlice' | 'slug'>) =>
  value === String(exam.examId) ||
  value === exam.examSlice ||
  value === exam.slug ||
  findExam(value)?.examSlice === exam.examSlice;

/** The ?exam= value that names an exam on the purchase page: its app route, else its slice. */
export const examParamOf = (exam: Pick<PlanExam, 'examSlice' | 'slug'>) => exam.slug ?? exam.examSlice;

/**
 * The exam the common purchase page (/purchase) sells: the one ?exam= names (none when it names no purchasable
 * exam, so the student picks one), else the remembered exam, else the first purchasable exam.
 */
export function pickPlanExam(
  exams: readonly PlanExam[],
  param: string | null,
  remembered: string | null,
): PlanExam | null {
  if (param) return exams.find((exam) => namesExam(param, exam)) ?? null;
  return exams.find((exam) => remembered !== null && exam.slug === remembered) ?? exams[0] ?? null;
}

/** The purchase page's exam, from its URL (shared by the page's header and the checkout). */
export function useCheckoutExam() {
  const examParam = useSearchParams().get('exam');
  const { exams, query } = usePlanExams();
  const remembered = useMemo(() => rememberedExam(), []);
  const exam = useMemo(() => pickPlanExam(exams, examParam, remembered), [exams, examParam, remembered]);
  return { exam, examParam, exams, isPending: query.isPending, isError: query.isError };
}

/**
 * Catalogs of every purchasable exam (the checkout lets the student switch exam). Exams, ids and names come from
 * GET /api/v4/exams, filtered to the plan categories, so a new exam in the DB shows up without a code change. It
 * errors when the exam list or the `primary` exam's catalog fails; another exam's failure just leaves that exam out
 * (its card is disabled).
 */
export function useCatalogs(primary: ExamRef | null) {
  const { exams, others, query: examList } = usePlanExams();
  const catalogs = useQueries({
    queries: exams.map((exam) => ({
      queryKey: planKeys.catalog(exam),
      queryFn: () => plansApi.catalog(exam),
      staleTime: STALE,
    })),
    combine: combineCatalogs,
  });
  const primaryIndex = primary
    ? exams.findIndex((exam) => exam.examId === primary.examId && exam.category === primary.category)
    : -1;
  const error = examList.error ?? (primaryIndex >= 0 ? catalogs.errors[primaryIndex] : null) ?? null;
  const settled = examList.isSuccess && !catalogs.pending;
  const data = useMemo<CatalogExam[] | undefined>(
    () =>
      settled
        ? catalogs.data.flatMap((catalog, index) =>
            catalog
              ? [
                  {
                    ...catalog,
                    examKey: exams[index]!.examSlice,
                    title: catalog.title || exams[index]!.name,
                    category: exams[index]!.category,
                    slug: catalog.slug ?? exams[index]!.slug,
                  },
                ]
              : [],
          )
        : undefined,
    [settled, catalogs.data, exams],
  );
  return { data, exams, others, isPending: !error && !settled, isError: !!error, error };
}

/** Limits only fill the comparison table, so a failure just leaves the price rows. */
/**
 * The exam's feature limits; with the class on screen, board exams leave out the features that class has no content
 * for (PYQ papers / trends). The previous class's list (same exam only) stays while the next one loads.
 */
export const useFeatureLimits = (exam: ExamRef | null, classId: number | null = null) =>
  useQuery({
    queryKey: exam ? planKeys.limits(exam, classId) : ['plans', 'limits', 'none'],
    queryFn: () => plansApi.featureLimits(exam!, classId),
    enabled: !!exam,
    staleTime: STALE,
    placeholderData: (previous, query) =>
      exam && query?.queryKey[2] === exam.category && query.queryKey[3] === exam.examId ? previous : undefined,
  });

export const useCoupons = (exam: ExamRef | null) =>
  useQuery({
    queryKey: exam ? planKeys.coupons(exam) : ['plans', 'coupons', 'none'],
    queryFn: () => plansApi.coupons(exam!),
    enabled: !!exam,
  });

/** Shared by useQuote and the coupon "Apply" (which fetches the same key). */
export const quoteQuery = (exam: ExamRef, priceId: number, coupon: string | null) => ({
  queryKey: planKeys.quote(exam, priceId, coupon),
  queryFn: () => plansApi.quote(exam, priceId, coupon),
  staleTime: 60_000,
  retry: false,
});

/** The server's bill for a paid price; idle while there's nothing to price. */
export function useQuote(exam: ExamRef | null, priceId: number | null, coupon: string | null) {
  return useQuery({
    ...quoteQuery(exam ?? { category: 'board', examId: 0 }, priceId ?? 0, coupon),
    enabled: !!exam && priceId !== null,
  });
}

/**
 * The name of the student's active plan: the API's `display_name` of its purchase (GET /purchases), else the name composed by the same rule from the active plan and the backend exam list.
 */
export function useActivePlanName(exam: ExamConfig, plan: ActivePlan | null | undefined): string | null {
  const catalog = useExamCatalog();
  const purchases = useQuery({
    queryKey: planKeys.purchases(exam),
    queryFn: () => plansApi.purchases(exam),
    enabled: !!plan && isPlanCategory(exam.category),
    staleTime: STALE,
  });
  if (!plan) return null;
  // The purchase of this plan and length: the active one, else the pending one, else the latest.
  const own = (purchases.data ?? []).filter(
    (purchase) =>
      purchase.planId === plan.planId && purchase.durationMonths === plan.durationMonths && purchase.displayName,
  );
  const purchase = own.find((p) => p.status === 'active') ?? own.find((p) => p.status === 'pending') ?? own[0];
  return purchase?.displayName ?? planName(plan, exam, catalog.data);
}
