'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTestContext } from '@/features/exam-engine';
import type { ExamRef } from '@/shared/config/exams';
import { studyPlanApi, type PlanTask, type TaskStatus } from './api';

type PlanExam = ExamRef | null;

/** Every key names the exam: exams can share a class, and each has its own plan. */
export const studyPlanKeys = {
  all: ['study-plan'] as const,
  plan: (exam: PlanExam, classId: number | null) => ['study-plan', 'plan', exam?.examId ?? null, classId] as const,
  day: (planId: number | null, date: string) => ['study-plan', 'day', planId, date] as const,
  status: (exam: PlanExam, classId: number | null) => ['study-plan', 'status', exam?.examId ?? null, classId] as const,
  journey: (exam: PlanExam, classId: number | null) => ['study-plan', 'journey', exam?.examId ?? null, classId] as const,
  syllabus: (classId: number | null, examId: number) => ['study-plan', 'syllabus', classId, examId] as const,
};

/** Exam + class (from the class switcher) every study plan / diagnostic API needs. */
export function useClassContext() {
  const { context, isPending } = useTestContext();
  return { exam: context?.exam ?? null, classId: context?.classId ?? null, isPending };
}

export function usePlan(exam: PlanExam, classId: number | null) {
  return useQuery({ queryKey: studyPlanKeys.plan(exam, classId), queryFn: () => studyPlanApi.plan(exam!, classId!), enabled: !!exam && !!classId });
}

export function useDayTasks(exam: PlanExam, planId: number | null, date: string) {
  return useQuery({ queryKey: studyPlanKeys.day(planId, date), queryFn: () => studyPlanApi.day(exam!, planId!, date), enabled: !!exam && !!planId });
}

export function usePlanStatus(exam: PlanExam, classId: number | null) {
  return useQuery({ queryKey: studyPlanKeys.status(exam, classId), queryFn: () => studyPlanApi.status(exam!, classId!), enabled: !!exam && !!classId });
}

export function useJourney(exam: PlanExam, classId: number | null) {
  return useQuery({ queryKey: studyPlanKeys.journey(exam, classId), queryFn: () => studyPlanApi.journey(exam!, classId!), enabled: !!exam && !!classId });
}

/** The dashboard journey card of the current class (shared by the card and the dashboard hero row). */
export function useDashboardJourney() {
  const { exam, classId } = useClassContext();
  return useJourney(exam, classId);
}

/** Chapters of the class. The exam's category comes from the class context (callers pass that context's exam id). */
export function useSyllabus(classId: number | null, examId: number) {
  const { exam } = useClassContext();
  const ref = exam && exam.examId === examId ? { category: exam.category, examId } : null;
  return useQuery({
    queryKey: studyPlanKeys.syllabus(classId, examId),
    queryFn: () => studyPlanApi.syllabus(classId!, ref!),
    enabled: !!classId && !!ref,
  });
}

/** Ticks a task (optimistically), then refreshes the calendar counts. */
export function useSetTask(exam: PlanExam, classId: number | null, planId: number | null, date: string) {
  const queryClient = useQueryClient();
  const key = studyPlanKeys.day(planId, date);
  return useMutation({
    mutationFn: ({ taskId, status }: { taskId: number; status: TaskStatus }) => studyPlanApi.setTask(exam!, taskId, status),
    onMutate: ({ taskId, status }) => {
      queryClient.setQueryData<PlanTask[]>(key, (tasks) =>
        tasks?.map((t) =>
          t.id === taskId ? { ...t, status, isCompleted: status === 'completed', isStarted: t.isStarted || status !== 'todo' } : t,
        ),
      );
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: key }),
        queryClient.invalidateQueries({ queryKey: studyPlanKeys.plan(exam, classId) }),
      ]),
  });
}

export function useCompleteDay(exam: PlanExam, classId: number | null, planId: number | null, date: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dayId: number) => studyPlanApi.completeDay(exam!, dayId),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: studyPlanKeys.day(planId, date) }),
        queryClient.invalidateQueries({ queryKey: studyPlanKeys.plan(exam, classId) }),
      ]),
  });
}
