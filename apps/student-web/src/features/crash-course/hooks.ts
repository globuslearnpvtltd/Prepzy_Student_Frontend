'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext } from 'react';
import { create } from 'zustand';
import { authKeys, useActivePlan } from '@/features/auth';
import type { ExamConfig, ExamRef } from '@/shared/config/exams';
import { crashApi, type ProgressOutcome, type TodayData } from './api';

const STALE = 30_000;

export const crashKeys = {
  all: ['crash'] as const,
  programs: (examId: number) => ['crash', examId, 'programs'] as const,
  program: (examId: number, classId: number) => ['crash', examId, classId] as const,
  today: (examId: number, classId: number) => ['crash', examId, classId, 'today'] as const,
  plan: (examId: number, classId: number) => ['crash', examId, classId, 'plan'] as const,
  day: (examId: number, classId: number, day: number) => ['crash', examId, classId, 'day', day] as const,
  chapter: (examId: number, classId: number, id: string) => ['crash', examId, classId, 'chapter', id] as const,
  session: (examId: number, classId: number, id: string) => ['crash', examId, classId, 'session', id] as const,
  catchUp: (examId: number, classId: number) => ['crash', examId, classId, 'catch-up'] as const,
  chapterTests: (examId: number, classId: number) => ['crash', examId, classId, 'chapter-tests'] as const,
  leftOut: (examId: number, classId: number) => ['crash', examId, classId, 'left-out'] as const,
  questions: (examId: number, classId: number, itemId: string) =>
    ['crash', examId, classId, 'questions', itemId] as const,
  paper: (examId: number, testType: string, setId: number) => ['crash', examId, 'paper', testType, setId] as const,
  quickCheck: (examId: number, classId: number, itemId: number) =>
    ['crash', examId, classId, 'quick-check', itemId] as const,
};

/** The program a student without a plan of the crash exam picked on the plan-choice screen (per exam). */
export const useProgramPick = create<{
  picks: Record<number, number>;
  pick: (examId: number, classId: number) => void;
}>((set) => ({
  picks: {},
  pick: (examId, classId) => set((state) => ({ picks: { ...state.picks, [examId]: classId } })),
}));

export type ProgramState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'pick'; programs: { classId: number; className: string }[] }
  | { status: 'ready'; classId: number; className: string };

/**
 * Which program (crash class) the pages show: the goal switcher's plan of the exam (like the board dashboard), else
 * (no plan yet: before "Start free") the enrolled program, the only one, or the one the student picked.
 */
export function useCrashProgram(exam: ExamConfig): ProgramState {
  const plan = useActivePlan(exam);
  const picked = useProgramPick((state) => state.picks[exam.examId]);
  const needsPrograms = plan.isSuccess && !plan.data;
  const programs = useQuery({
    queryKey: crashKeys.programs(exam.examId),
    queryFn: () => crashApi.programs(exam),
    enabled: needsPrograms,
    staleTime: 5 * 60_000,
  });
  if (plan.isPending) return { status: 'loading' };
  if (plan.data) return { status: 'ready', classId: plan.data.classId, className: plan.data.className };
  if (plan.isError) return { status: 'error', error: plan.error };
  if (programs.isPending) return { status: 'loading' };
  if (programs.isError) return { status: 'error', error: programs.error };
  const list = programs.data;
  const chosen =
    list.find((p) => p.classId === picked) ?? list.find((p) => p.enrolled) ?? (list.length === 1 ? list[0] : undefined);
  if (chosen) return { status: 'ready', classId: chosen.classId, className: chosen.className };
  return { status: 'pick', programs: list };
}

/** What every crash page gets from the gate: the exam, the program and today's data (plan card, sidebar, counts). */
export interface CrashContextValue {
  exam: ExamConfig;
  classId: number;
  className: string;
  today: TodayData;
}

export const CrashContext = createContext<CrashContextValue | null>(null);

export function useCrash(): CrashContextValue {
  const value = useContext(CrashContext);
  if (!value) throw new Error('useCrash must be used inside the crash course gate');
  return value;
}

export function useCrashOptional(): CrashContextValue | null {
  return useContext(CrashContext);
}

export function useToday(exam: ExamRef, classId: number | null) {
  return useQuery({
    queryKey: crashKeys.today(exam.examId, classId ?? 0),
    queryFn: () => crashApi.today(exam, classId!),
    enabled: classId !== null,
    staleTime: STALE,
    // A 404 NOT_ENROLLED is an answer (the gate starts the plan), not a failure to retry.
    retry: false,
  });
}

/**
 * Starts the program on Basic (the plan on sale today unless a duration is given), then reloads everything the
 * student's plans decide (goal switcher, pages).
 */
export function useEnrol(exam: ExamRef, classId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (durationMonths?: number) => crashApi.enrol(exam, classId, durationMonths),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: crashKeys.all }),
        queryClient.invalidateQueries({ queryKey: authKeys.purchasedExams }),
        queryClient.invalidateQueries({ queryKey: authKeys.plans(exam.examId) }),
      ]);
    },
  });
}

/** The full plan (calendar, by subject); `enabled` false until a screen needs it (the week strip's arrows). */
export function usePlan(enabled = true) {
  const { exam, classId } = useCrash();
  return useQuery({
    queryKey: crashKeys.plan(exam.examId, classId),
    queryFn: () => crashApi.plan(exam, classId),
    staleTime: STALE,
    enabled,
  });
}

export function useDay(dayNumber: number | null) {
  const { exam, classId } = useCrash();
  return useQuery({
    queryKey: crashKeys.day(exam.examId, classId, dayNumber ?? 0),
    queryFn: () => crashApi.day(exam, classId, dayNumber!),
    enabled: dayNumber !== null && dayNumber > 0,
    staleTime: STALE,
  });
}

/** Chapter and session pages re-read their progress whenever they open (states change from other screens). */
const FRESH = { staleTime: 0, refetchOnMount: 'always' as const };

export function useChapter(planChapterId: string) {
  const { exam, classId } = useCrash();
  return useQuery({
    queryKey: crashKeys.chapter(exam.examId, classId, planChapterId),
    queryFn: () => crashApi.chapter(exam, classId, planChapterId),
    ...FRESH,
  });
}

export function useSession(sessionId: string) {
  const { exam, classId } = useCrash();
  return useQuery({
    queryKey: crashKeys.session(exam.examId, classId, sessionId),
    queryFn: () => crashApi.session(exam, classId, sessionId),
    ...FRESH,
  });
}

export function useCatchUp() {
  const { exam, classId } = useCrash();
  return useQuery({
    queryKey: crashKeys.catchUp(exam.examId, classId),
    queryFn: () => crashApi.catchUp(exam, classId),
    ...FRESH,
  });
}

export function useChapterTests() {
  const { exam, classId } = useCrash();
  return useQuery({
    queryKey: crashKeys.chapterTests(exam.examId, classId),
    queryFn: () => crashApi.chapterTests(exam, classId),
    ...FRESH,
  });
}

export function useLeftOut(enabled = true) {
  const { exam, classId } = useCrash();
  return useQuery({
    queryKey: crashKeys.leftOut(exam.examId, classId),
    queryFn: () => crashApi.leftOut(exam, classId),
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function useQuestions(itemId: string) {
  const { exam, classId } = useCrash();
  return useQuery({
    queryKey: crashKeys.questions(exam.examId, classId, itemId),
    queryFn: () => crashApi.questions(exam, classId, itemId),
    ...FRESH,
  });
}

/** "Before you start": a test / paper's time, questions, marks and sections (null target: nothing to load). */
export function usePaperOverview(target: { type: string; id: number } | null) {
  const { exam } = useCrash();
  return useQuery({
    queryKey: crashKeys.paper(exam.examId, target?.type ?? '', target?.id ?? 0),
    queryFn: () => crashApi.paperOverview(exam, target!.type, target!.id),
    enabled: target !== null,
  });
}

/** Every crash query of the program is stale after progress (today, sessions, chapter, plan, lists). */
export function useInvalidateProgram() {
  const queryClient = useQueryClient();
  const { exam, classId } = useCrash();
  return () => queryClient.invalidateQueries({ queryKey: crashKeys.program(exam.examId, classId) });
}

/** POST …/items/:id/progress (videos when they end, notes "Done reading"). */
export function useItemProgress(onDone?: (outcome: ProgressOutcome) => void) {
  const { exam, classId } = useCrash();
  const invalidate = useInvalidateProgram();
  return useMutation({
    mutationFn: ({ itemId, status }: { itemId: number; status: 'in_progress' | 'completed' }) =>
      crashApi.progress(exam, classId, itemId, status),
    onSuccess: (outcome) => {
      void invalidate();
      onDone?.(outcome);
    },
  });
}
