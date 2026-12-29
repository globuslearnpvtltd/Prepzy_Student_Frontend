'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useActivePlan } from '@/features/auth';
import type { ExamConfig } from '@/shared/config/exams';
import { routes } from '@/shared/config/routes';
import { ApiError, userMessage } from '@/shared/lib/errors';
import {
  buildSolvePayload,
  shortSubject,
  solverApi,
  type SolvePayload,
  type SolverSubject,
  type BankTab,
  type ConceptCard,
  type SolverMessage,
  type Sources,
  type TutorRequest,
} from './api';
import { useSolver } from './store';

export const solverKeys = {
  books: (exam: string, classId: number | null) => ['doubt-solver', exam, 'books', classId] as const,
  chapters: (bookId: number) => ['doubt-solver', 'chapters', bookId] as const,
  bank: (exam: string, chapterId: number, tab: BankTab) => ['doubt-solver', exam, 'bank', chapterId, tab] as const,
  history: (exam: string, classId: number | null) => ['doubt-solver', exam, 'history', classId] as const,
};

export function useBooks(exam: ExamConfig) {
  const plan = useActivePlan(exam);
  const classId = plan.data?.classId ?? null;
  return useQuery({
    queryKey: solverKeys.books(exam.slug, classId),
    queryFn: () => solverApi.books(exam, classId),
    enabled: exam.category !== 'board' || classId !== null,
    staleTime: 30 * 60_000,
  });
}

export function useChapters(bookId: number | null) {
  return useQuery({
    queryKey: solverKeys.chapters(bookId ?? 0),
    queryFn: () => solverApi.chapters(bookId as number),
    enabled: !!bookId,
    staleTime: 30 * 60_000,
  });
}

export function useBankQuestions(exam: ExamConfig, chapterId: number | null, tab: BankTab) {
  return useQuery({
    queryKey: solverKeys.bank(exam.slug, chapterId ?? 0, tab),
    queryFn: () => solverApi.bankQuestions(exam, chapterId as number, tab),
    enabled: !!chapterId,
    staleTime: 10 * 60_000,
  });
}

export function useDoubtHistory(exam: ExamConfig, enabled: boolean) {
  const plan = useActivePlan(exam);
  const classId = plan.data?.classId ?? null;
  return useQuery({
    queryKey: solverKeys.history(exam.slug, classId),
    queryFn: () => solverApi.history(exam, classId as number),
    enabled: enabled && classId !== null,
  });
}

/**
 * Asking your own doubt (typed, a photo or handwriting): reads the photo, checks the question is about the subject,
 * then hands it to `onSolve`. Used by the solver's Ask step.
 */
export function useAskDoubt(exam: ExamConfig, subject: SolverSubject | null, onSolve: (payload: SolvePayload) => void) {
  const [busy, setBusy] = useState<null | 'reading' | 'checking'>(null);
  const [error, setError] = useState<string | null>(null);
  const subjectName = subject ? shortSubject(subject.title) : 'Subject';
  const ask = async (text: string, image: File | null) => {
    setError(null);
    try {
      let display = text;
      let problem = text;
      let images: string[] = [];
      if (image) {
        setBusy('reading');
        const read = await solverApi.extractQuestion(exam, image);
        if (!read.text && !text) {
          setError("We couldn't read a question in that picture. Please try again or type it.");
          return;
        }
        display = [read.text, text].filter(Boolean).join('\n');
        problem = display;
        const diagrams = read.diagrams.filter((d) => d.description);
        if (diagrams.length)
          problem += `\n\nDiagrams:\n${diagrams.map((d, i) => `Diagram ${i + 1}: ${d.description}`).join('\n')}`;
        images = read.diagrams
          .filter((d) => d.base64)
          .map((d) => (d.base64.startsWith('data:') ? d.base64 : `data:image/png;base64,${d.base64}`));
      }
      setBusy('checking');
      const valid = await solverApi.checkQuestion(exam, subject, problem);
      if (!valid) {
        setError(`This doesn't look like a valid ${subjectName} problem. Please edit the problem.`);
        return;
      }
      onSolve({ problem, display, images });
    } catch (cause) {
      setError(userMessage(cause) || 'Something went wrong. Please try again.');
    } finally {
      setBusy(null);
    }
  };
  return { ask, busy, error, subjectName };
}

/** Exams Socrates knows by their exam_slice (upper-cased) instead of the plan's class. */
const SLICE_AS_CLASS = new Set(['cuet-ug']);

/** The class name sent to Socrates. */
export function useSolverClassName(exam: ExamConfig): string | null {
  const plan = useActivePlan(exam);
  const slice = exam.examSlice.toLowerCase();
  return SLICE_AS_CLASS.has(slice) ? slice.toUpperCase() : (plan.data?.className ?? null);
}

/**
 * Hands a question to Socrates from another page (chapter PYQs, NCERT questions) and opens the chat,
 * as the previous app's "Solve step by step" did.
 */
export function useSolveQuestion(exam: ExamConfig) {
  const router = useRouter();
  const className = useSolverClassName(exam);
  return useCallback(
    (question: Parameters<typeof buildSolvePayload>[0], subjectName?: string | null) => {
      useSolver
        .getState()
        .solve(
          buildSolvePayload(question),
          subjectName ? { id: 0, title: subjectName.toUpperCase() } : undefined,
          className,
        );
      router.push(routes.doubtSolverStep(exam.slug, 'chat'));
    },
    [exam.slug, className, router],
  );
}

export interface ChatEntry extends SolverMessage {
  /** Student message that couldn't be sent (offline): "Not sent. Tap to retry". */
  failed?: boolean;
  /** Socrates' "Couldn't reply" card; `retryFor` is the student message it belongs to. */
  error?: boolean;
  retryFor?: string;
}

const isOffline = (error: unknown) =>
  (typeof navigator !== 'undefined' && !navigator.onLine) || (error instanceof ApiError && error.status === 0);

let entryId = 0;
const newId = () => `m-${Date.now()}-${(entryId += 1)}`;

/**
 * The step-by-step conversation for the store's current question: starts it (or reloads a past doubt),
 * sends answers, loads the concept cards and tracks which card the tutor is on.
 */
export function useSolverChat(exam: ExamConfig) {
  const plan = useActivePlan(exam);
  const { problem, subject, className, chatId: storedChatId, setChatId, clearProblem } = useSolver();
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [thinking, setThinking] = useState(false);
  const [cards, setCards] = useState<ConceptCard[]>([]);
  const [sources, setSources] = useState<Sources | null>(null);
  const [cardsLoaded, setCardsLoaded] = useState(false);
  const [unlockedUpTo, setUnlockedUpTo] = useState(1);
  const [openCard, setOpenCard] = useState<number | null>(null);
  const [solved, setSolved] = useState(false);
  const [offline, setOffline] = useState(false);
  const chatIdRef = useRef<number | null>(storedChatId);
  const retries = useRef(new Map<string, Omit<TutorRequest, 'chatId'>>());
  const started = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const planClassName = useSolverClassName(exam);
  const classNameToSend = className ?? planClassName;

  const loadCards = useCallback(
    async (request: TutorRequest) => {
      try {
        const result = await solverApi.conceptCards(exam, request);
        if (!mounted.current || chatIdRef.current !== request.chatId) return;
        setCards(result.cards);
        setSources(result.sources);
      } catch {
        // No cards: the deck shows "Concept cards can't be generated".
      } finally {
        if (mounted.current) setCardsLoaded(true);
      }
    },
    [exam],
  );

  const ensureChat = useCallback(async () => {
    if (chatIdRef.current) return chatIdRef.current;
    const id = await solverApi.createChat(exam, {
      subjectId: subject?.id || null,
      classId: plan.data?.classId ?? null,
    });
    chatIdRef.current = id;
    setChatId(id);
    return id;
  }, [exam, subject?.id, plan.data?.classId, setChatId]);

  const turn = useCallback(
    async (request: Omit<TutorRequest, 'chatId'>, messageId: string) => {
      setThinking(true);
      try {
        const isNew = !chatIdRef.current;
        const chatId = await ensureChat();
        if (isNew) void loadCards({ ...request, chatId });
        const reply = await solverApi.ask(exam, { ...request, chatId });
        if (!mounted.current || chatIdRef.current !== chatId) return;
        setMessages((list) => [
          ...list,
          { id: newId(), fromStudent: false, text: reply.text, images: reply.image ? [reply.image] : [] },
        ]);
        if (reply.cardNo !== null) {
          setUnlockedUpTo((n) => Math.max(n, reply.cardNo as number));
          if (!reply.isFirst) setOpenCard(reply.cardNo);
        }
        if (reply.solved) setSolved(true);
      } catch (error) {
        if (!mounted.current) return;
        if (error instanceof ApiError && error.isRateLimited) {
          // The limit dialog explains it; a question that never started goes back to asking.
          if (!chatIdRef.current) clearProblem();
          return;
        }
        if (isOffline(error)) {
          setOffline(true);
          setMessages((list) => list.map((m) => (m.id === messageId ? { ...m, failed: true } : m)));
        } else {
          setMessages((list) => [
            ...list,
            { id: newId(), fromStudent: false, text: '', images: [], error: true, retryFor: messageId },
          ]);
        }
      } finally {
        if (mounted.current) setThinking(false);
      }
    },
    [exam, ensureChat, loadCards, clearProblem],
  );

  // Start the question, or reload a past doubt.
  useEffect(() => {
    if (started.current || !problem || !plan.isFetched) return;
    started.current = true;
    if (storedChatId) {
      chatIdRef.current = storedChatId;
      void solverApi
        .messages(exam, storedChatId)
        .then((rows) => mounted.current && setMessages(rows))
        .catch(() => undefined);
      void loadCards({ chatId: storedChatId, text: problem.problem, className: classNameToSend, subject });
      return;
    }
    const id = newId();
    setMessages([{ id, fromStudent: true, text: problem.display, images: problem.images }]);
    const online = problem.images.filter((src) => /^https?:\/\//i.test(src));
    const request = problem.imagesRead
      ? { text: problem.problem, className: classNameToSend, subject, attachedImageUrls: online }
      : { text: problem.problem, className: classNameToSend, subject, imageUrls: online };
    retries.current.set(id, request);
    void turn(request, id);
  }, [exam, problem, storedChatId, plan.isFetched, classNameToSend, subject, turn, loadCards]);

  useEffect(() => {
    const down = () => setOffline(true);
    const up = () => setOffline(false);
    window.addEventListener('offline', down);
    window.addEventListener('online', up);
    return () => {
      window.removeEventListener('offline', down);
      window.removeEventListener('online', up);
    };
  }, []);

  const send = (text: string, image: File | null) => {
    const trimmed = text.trim();
    // A photo or a handwritten step can go on its own: the backend reads it as text for Socrates.
    if ((!trimmed && !image) || thinking) return;
    const id = newId();
    setMessages((list) => [
      ...list,
      { id, fromStudent: true, text: trimmed, images: image ? [URL.createObjectURL(image)] : [] },
    ]);
    const request = { text: trimmed, className: classNameToSend, subject, images: image ? [image] : undefined };
    retries.current.set(id, request);
    void turn(request, id);
  };

  const retry = (messageId: string) => {
    const request = retries.current.get(messageId);
    if (!request || thinking) return;
    setOffline(false);
    setMessages((list) =>
      list
        .filter((m) => !(m.error && m.retryFor === messageId))
        .map((m) => (m.id === messageId ? { ...m, failed: false } : m)),
    );
    void turn(request, messageId);
  };

  const unlock = (cardNo: number) => {
    setUnlockedUpTo((n) => Math.max(n, cardNo));
    setOpenCard(cardNo);
  };

  const hasReply = messages.some((m) => !m.fromStudent);
  return {
    messages,
    thinking,
    /** Before Socrates' first reply: the "planning" screen. */
    planning: !hasReply && !messages.some((m) => m.failed || m.error),
    cards,
    sources,
    cardsLoaded,
    cardsUnavailable: cardsLoaded && cards.length === 0,
    unlockedUpTo,
    openCard,
    setOpenCard,
    unlock,
    solved,
    offline,
    send,
    retry,
    canRetry: (messageId: string) => retries.current.has(messageId),
  };
}
