'use client';

import { Alert, cx } from '@prepzy/design-system';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { usePickedClass } from '@/features/exam-engine';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import { useIsPhone } from '@/shared/hooks/use-is-phone';
import { ApiError, userMessage } from '@/shared/lib/errors';
import { basedOn, myBooksApi } from '../../api';
import { bookKey } from '../chapters-screen';
import { MaskIcon } from '../kit';
import { LearningPanel } from '../learning-panel';
import { myBooksKey } from '../my-books-screen';
import { notesKey } from '../notes-screen';
import { TopBar, type Crumb } from '../top-bar';
import { practiceApi, type PracticeIntro, type PracticeSession } from '../../practice-api';
import type { AnswerUpdate } from '../../workbook-api';
import { WB } from './parts';
import { AttemptsCard } from './workbook-attempts';
import { WorkbookPlayer, type PlayerOps } from './workbook-player';
import { EvaluatingCard, OverSheet, ResultCard, ReviewView } from './workbook-result';
import {
  bookBar,
  Centered,
  CenteredSkeleton,
  Fact,
  FitToScreen,
  LoadFailed,
  PhonePage,
  PhoneStage,
} from './workbook-screen';

// Prepzy Advantage · a chapter's Practice test (Figma 09): start (09.1) → timed questions (09.2) → evaluating (09.3)
// → ?attempt=ID result (09.4) → &review=1 solutions (09.5). Same player, result and solutions as the workbook, with a
// clock and the status legend instead of the solving modes.

export const practiceKey = (exam: { category: string; examId: number }, courseId: number, moduleId: number) =>
  ['my-books', 'practice', exam.category, exam.examId, courseId, moduleId] as const;

type Phase =
  | { name: 'start' }
  | { name: 'solving'; session: PracticeSession }
  | { name: 'evaluating'; total: number; attemptId: number | null; error: string | null; answers: AnswerUpdate[] };

/** The attempt a time-up save created (409 TIME_UP carries it), or null. */
const timeUpAttempt = (error: unknown): number | null =>
  error instanceof ApiError && error.code === 'TIME_UP'
    ? Number((error.details as { attempt_id?: unknown } | undefined)?.attempt_id) || null
    : null;

export function PracticeScreen({ courseId, moduleId }: { courseId: number; moduleId: number }) {
  const exam = useExam();
  const router = useRouter();
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const { classId, classPending } = usePickedClass();
  const attemptId = Number(params.get('attempt')) || null;
  const reviewing = params.get('review') === '1';
  const listingAttempts = !attemptId && params.get('view') === 'attempts';
  const [phase, setPhase] = useState<Phase>({ name: 'start' });
  // Phones (Figma Web + Responsive M · 09–10): start, attempts, evaluating and the result are bottom sheets.
  const phone = useIsPhone();

  const key = [...practiceKey(exam, courseId, moduleId), classId] as const;
  const intro = useQuery({
    queryKey: key,
    queryFn: () => practiceApi.intro(exam, courseId, moduleId, classId),
    enabled: !classPending,
    staleTime: 10_000,
  });
  const notes = useQuery({
    queryKey: [...notesKey(exam, courseId, moduleId), classId],
    queryFn: () => myBooksApi.notes(exam, courseId, moduleId, classId),
    enabled: !classPending && !attemptId && phase.name === 'start',
    staleTime: 60_000,
  });
  const result = useQuery({
    queryKey: [...key, 'attempt', attemptId],
    queryFn: () => practiceApi.result(exam, courseId, moduleId, classId, attemptId!),
    enabled: !classPending && !!attemptId,
    staleTime: Infinity,
  });
  const attempts = useQuery({
    queryKey: [...key, 'attempts'],
    queryFn: () => practiceApi.attempts(exam, courseId, moduleId, classId),
    enabled: !classPending && listingAttempts,
    staleTime: 30_000,
  });

  const start = useMutation({
    mutationFn: () => practiceApi.start(exam, courseId, moduleId, classId),
    onSuccess: (session) => setPhase({ name: 'solving', session }),
  });

  const refreshProgress = () => {
    void queryClient.invalidateQueries({ queryKey: practiceKey(exam, courseId, moduleId) });
    void queryClient.invalidateQueries({ queryKey: bookKey(exam, courseId) });
    void queryClient.invalidateQueries({ queryKey: myBooksKey(exam) });
    void queryClient.invalidateQueries({ queryKey: notesKey(exam, courseId, moduleId) });
  };

  const showResult = useCallback(
    (id: number) => {
      router.replace(routes.chapterPractice(exam.slug, courseId, moduleId, id));
      setPhase({ name: 'start' });
    },
    [router, exam.slug, courseId, moduleId],
  );

  const submit = (answers: AnswerUpdate[], total: number) => {
    setPhase({ name: 'evaluating', total, attemptId: null, error: null, answers });
    practiceApi.submit(exam, courseId, moduleId, classId, answers).then(
      (id) => {
        refreshProgress();
        setPhase((p) => (p.name === 'evaluating' ? { ...p, attemptId: id } : p));
      },
      async (error: unknown) => {
        // The server already submitted it (time ran out on another request): show that attempt.
        if (
          error instanceof ApiError &&
          (error.code === 'PRACTICE_NOT_STARTED' || error.code === 'ALREADY_SUBMITTED')
        ) {
          refreshProgress();
          const latest = await practiceApi.intro(exam, courseId, moduleId, classId).catch(() => null);
          if (latest?.lastAttempt) {
            setPhase((p) => (p.name === 'evaluating' ? { ...p, attemptId: latest.lastAttempt!.attemptId } : p));
            return;
          }
        }
        setPhase((p) =>
          p.name === 'evaluating'
            ? { ...p, error: userMessage(error, "Couldn't submit your answers. Please try again.") }
            : p,
        );
      },
    );
  };

  const finished = useCallback(() => {
    if (phase.name === 'evaluating' && phase.attemptId) showResult(phase.attemptId);
  }, [phase, showResult]);

  const ops: PlayerOps = {
    save: (answers) =>
      practiceApi.save(exam, courseId, moduleId, classId, answers).catch((error: unknown) => {
        const id = timeUpAttempt(error);
        if (id) {
          refreshProgress();
          showResult(id);
          return;
        }
        throw error;
      }),
    solveWithAi: () => Promise.reject(new Error('The practice test has no Solve with AI.')),
  };

  const info = intro.data;
  const crumbsFor = (data: { subjectName: string; bookTitle: string } | null | undefined): Crumb[] =>
    data
      ? [
          { label: data.subjectName },
          { label: basedOn(data.bookTitle) },
          { label: 'Chapters', href: routes.myBook(exam.slug, courseId, moduleId) },
          { label: 'Notes', href: routes.chapterNotes(exam.slug, courseId, moduleId) },
          { label: 'Workbook', href: routes.chapterWorkbook(exam.slug, courseId, moduleId) },
          { label: 'Practice' },
        ]
      : [{ label: 'Practice' }];

  // ---- "Your Practice test attempts" (?view=attempts) ----
  if (listingAttempts) {
    if (attempts.isPending) return <CenteredSkeleton label="Loading your attempts" />;
    if (attempts.isError || !attempts.data) {
      return (
        <LoadFailed
          crumbs={crumbsFor(info)}
          message={userMessage(attempts.error, "Couldn't load your attempts. Please try again.")}
          retrying={attempts.isFetching}
          onRetry={() => void attempts.refetch()}
        />
      );
    }
    const closeHref = routes.chapterPractice(exam.slug, courseId, moduleId);
    if (phone) {
      return (
        <PhoneStage
          page={notes.data ?? null}
          courseId={courseId}
          bar={bookBar(notes.data ?? info)}
          title="Your Practice test attempts"
          current="practiceTest"
          onClose={() => router.push(closeHref)}
        >
          <AttemptsCard
            sheet
            kind="Practice test"
            attempts={attempts.data}
            reviewHref={(id) => routes.chapterPractice(exam.slug, courseId, moduleId, id, true)}
            closeHref={closeHref}
          />
        </PhoneStage>
      );
    }
    // Same layout as the start screen: the chapter column (learning journey) beside the card.
    return (
      <div className="flex w-full flex-col gap-6">
        <TopBar crumbs={crumbsFor(info)} />
        <div className="flex w-full flex-col gap-6 lg:flex-row lg:items-start">
          {notes.data && (
            <LearningPanel
              page={notes.data}
              current="practiceTest"
              chapterHref={(id) => routes.chapterPractice(exam.slug, courseId, id)}
            />
          )}
          <section className="border-spotlight-tile bg-surface flex min-w-0 flex-1 items-center justify-center rounded-[24px] border p-4 sm:p-6 lg:min-h-[778px]">
            <AttemptsCard
              kind="Practice test"
              attempts={attempts.data}
              reviewHref={(id) => routes.chapterPractice(exam.slug, courseId, moduleId, id, true)}
              closeHref={routes.chapterPractice(exam.slug, courseId, moduleId)}
            />
          </section>
        </div>
      </div>
    );
  }

  // ---- result / solutions (?attempt=) ----
  if (attemptId) {
    if (result.isPending) return <CenteredSkeleton label="Loading your result" />;
    if (result.isError || !result.data)
      return <Alert tone="danger">{userMessage(result.error, "Couldn't load this result. Please try again.")}</Alert>;
    const crumbs = crumbsFor(result.data);
    const reviewHref = routes.chapterPractice(exam.slug, courseId, moduleId, attemptId, true);
    if (reviewing || phone) {
      return (
        <>
          <ReviewView
            result={result.data}
            crumbs={crumbs}
            resultHref={routes.chapterPractice(exam.slug, courseId, moduleId, attemptId)}
            modes={false}
            title="Practice test"
          />
          {/* Phones: "Test Completed!" over the solutions (Figma M · 09.4 / 10.4). */}
          {!reviewing && (
            <OverSheet title="Test completed" onClose={() => router.replace(reviewHref)}>
              <ResultCard
                sheet
                result={result.data}
                reviewHref={reviewHref}
                cancelHref={routes.myBook(exam.slug, courseId, moduleId)}
              />
            </OverSheet>
          )}
        </>
      );
    }
    return (
      <Centered crumbs={crumbs}>
        <ResultCard
          result={result.data}
          reviewHref={reviewHref}
          cancelHref={routes.chapterPractice(exam.slug, courseId, moduleId)}
        />
      </Centered>
    );
  }

  if (phase.name === 'evaluating') {
    const chapter = info?.chapter;
    if (phone) {
      // Figma M · 09.3: in a sheet that stays until the result is ready.
      return (
        <div className="flex w-full flex-col">
          <TopBar crumbs={[]} phone={{ title: 'Practice test', subtitle: chapter?.title ?? null }} />
          <OverSheet title="Evaluating your test">
            <EvaluatingCard
              sheet
              eyebrow={chapter ? `CH ${chapter.number} · ${chapter.title}` : 'Practice test'}
              total={phase.total}
              done={!!phase.attemptId}
              failed={phase.error}
              onFinished={finished}
              onRetry={() => submit(phase.answers, phase.total)}
            />
          </OverSheet>
        </div>
      );
    }
    return (
      <Centered crumbs={crumbsFor(info)}>
        <EvaluatingCard
          eyebrow={chapter ? `CH ${chapter.number} · ${chapter.title}` : 'Practice test'}
          total={phase.total}
          done={!!phase.attemptId}
          failed={phase.error}
          onFinished={finished}
          onRetry={() => submit(phase.answers, phase.total)}
        />
      </Centered>
    );
  }

  if (phase.name === 'solving') {
    return (
      <WorkbookPlayer
        session={phase.session}
        crumbs={crumbsFor(phase.session)}
        ops={ops}
        submitting={false}
        submitError={null}
        timeLeft={phase.session.remainingSeconds}
        onSubmit={(answers) => submit(answers, phase.session.questions.length)}
        // Back → "Yes, leave": the start screen again, fetched fresh so it offers "Continue".
        onExit={() => {
          queryClient.removeQueries({ queryKey: key });
          setPhase({ name: 'start' });
        }}
      />
    );
  }

  // ---- start (Figma 09.1) ----
  if (intro.isPending) return <CenteredSkeleton label="Loading the practice test" />;
  if (intro.isError || !info) {
    return (
      <LoadFailed
        crumbs={crumbsFor(null)}
        message={userMessage(intro.error, "Couldn't load this practice test. Please try again.")}
        retrying={intro.isFetching}
        onRetry={() => void intro.refetch()}
      />
    );
  }
  const startCard = (sheet: boolean) => (
    <StartCard
      sheet={sheet}
      info={info}
      busy={start.isPending}
      error={start.isError ? userMessage(start.error, "Couldn't start the test. Please try again.") : null}
      onStart={() => start.mutate()}
      cancelHref={routes.chapterWorkbook(exam.slug, courseId, moduleId)}
      lastResultHref={
        info.lastAttempt ? routes.chapterPractice(exam.slug, courseId, moduleId, info.lastAttempt.attemptId) : null
      }
      attemptsHref={info.lastAttempt ? routes.chapterPracticeAttempts(exam.slug, courseId, moduleId) : null}
    />
  );
  if (phone) {
    return (
      <PhonePage
        bar={{
          ...bookBar(notes.data ?? info),
          onBack: () => router.push(routes.chapterWorkbook(exam.slug, courseId, moduleId)),
        }}
      >
        {startCard(true)}
      </PhonePage>
    );
  }
  return (
    <div className="flex w-full flex-col gap-6">
      <TopBar crumbs={crumbsFor(info)} />
      <div className="flex w-full flex-col gap-6 lg:flex-row lg:items-start">
        {notes.data && (
          <LearningPanel
            page={notes.data}
            current="practiceTest"
            chapterHref={(id) => routes.chapterPractice(exam.slug, courseId, id)}
          />
        )}
        <section className="border-spotlight-tile bg-surface flex min-w-0 flex-1 items-center justify-center rounded-[24px] border p-4 sm:p-6 lg:min-h-[min(778px,calc(100dvh-262px))]">
          <FitToScreen>{startCard(false)}</FitToScreen>
        </section>
      </div>
    </div>
  );
}

/** "Ready to Start Your Test?" (Figma 09.1). */
function StartCard({
  info,
  busy,
  error,
  onStart,
  cancelHref,
  lastResultHref,
  attemptsHref,
  sheet = false,
}: {
  info: PracticeIntro;
  busy: boolean;
  error: string | null;
  onStart: () => void;
  cancelHref: string;
  lastResultHref: string | null;
  /** "Your Practice test attempts". */
  attemptsHref: string | null;
  /** Phones: the content of a bottom sheet (Figma M · 09.1, 10.1 "Already attempted"). */
  sheet?: boolean;
}) {
  const ready = info.assessmentId !== null && info.questionCount > 0;
  // Taken before and nothing in progress: "Try Again" draws a new test, "View Attempts" lists the past ones.
  const retake = !info.inProgress && !!info.lastAttempt && !!attemptsHref;
  const minutes = Math.max(
    1,
    Math.round(
      (info.inProgress && info.remainingSeconds !== null ? info.remainingSeconds : info.timeLimitSeconds) / 60,
    ),
  );
  // Phones word the retake as Figma M · 10.1.
  const proceed = sheet && retake;
  return (
    <div
      className={cx(
        'bg-surface flex w-full flex-col items-center',
        sheet
          ? 'gap-3.5 px-4 pt-3 pb-5'
          : 'border-spotlight-tile max-w-[512px] gap-4 rounded-[32px] border p-6 shadow-[0_20px_12.5px_rgba(0,0,0,0.1),0_8px_5px_rgba(0,0,0,0.1)] sm:p-10',
      )}
    >
      <p className="text-accent-400 m-0 text-[12px] font-semibold tracking-[1px] uppercase">
        {proceed ? 'Practice test · Already attempted' : 'Step 3 of 3 · Practice test'}
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element -- static illustration */}
      <img
        src={`${WB}/practice-start.svg`}
        alt=""
        aria-hidden
        width={220}
        height={140}
        className={sheet ? 'h-[120px] w-[190px]' : 'h-[140px] w-[220px]'}
      />
      <div className="flex flex-col items-center gap-2 text-center">
        <h1 className="m-0 text-[22px] leading-8 font-bold text-neutral-900 sm:text-[24px]">
          {proceed
            ? 'How would you like to proceed?'
            : info.inProgress
              ? 'Continue Your Test?'
              : 'Ready to Start Your Test?'}
        </h1>
        <p
          className={cx(
            'text-spotlight-text m-0 max-w-[430px]',
            sheet ? 'text-[15px] leading-[23px]' : 'text-[16px] leading-[26px]',
          )}
        >
          {proceed ? (
            <>
              Continue building your understanding with more practice or revisit your previous work to see how far
              you&apos;ve come.
            </>
          ) : ready ? (
            <>
              Practice questions on <span className="font-semibold">{info.chapter.title}</span> to lock in what you
              read.
            </>
          ) : (
            <>This chapter&apos;s practice test isn&apos;t ready yet. Check back soon.</>
          )}
        </p>
      </div>
      {ready && !proceed && (
        <dl className={cx('m-0 grid w-full grid-cols-2', sheet ? 'gap-3' : 'gap-4')}>
          <Fact
            label="Questions"
            value={
              info.mcqOnly
                ? `${info.questionCount} MCQ${info.questionCount === 1 ? '' : 's'}`
                : String(info.questionCount)
            }
          />
          <Fact label={info.inProgress ? 'Time left' : 'Time limit'} value={`${minutes} min`} />
        </dl>
      )}
      {/* {ready && !proceed && !info.mcqOnly && !info.inProgress && (
        <p className="text-spotlight-muted m-0 text-center text-[12px]">
          A new set of questions every time; written answers aren&apos;t marked automatically.
        </p>
      )} */}
      <div className="flex w-full flex-col items-center gap-3">
        <button
          type="button"
          onClick={onStart}
          // FitToScreen keeps this button in view when the page opens.
          data-fit-anchor
          disabled={!ready || busy}
          className={cx(
            'bg-brand-700 text-on-brand hover:bg-brand-800 flex w-full items-center justify-center gap-1 px-6 text-[16px] font-bold disabled:cursor-not-allowed disabled:opacity-60',
            sheet ? 'h-[52px] rounded-[14px]' : 'h-14 rounded-[16px]',
          )}
        >
          {busy
            ? 'Starting…'
            : info.inProgress
              ? 'Continue Test'
              : proceed
                ? 'Retake Test'
                : retake
                  ? 'Try Again'
                  : 'Start Test'}
          <MaskIcon src="/illustrations/prepzy-advantage/icon-cta-arrow.svg" size={18} />
        </button>
        <Link
          href={retake ? attemptsHref! : cancelHref}
          className={cx(
            'border-spotlight-tile flex w-full items-center justify-center border text-[15px] font-semibold text-neutral-900 hover:bg-neutral-50',
            sheet ? 'h-[52px] rounded-[14px]' : 'h-[54px] rounded-[16px] shadow-[0_10px_10px_rgba(166,90,10,0.22)]',
          )}
        >
          {proceed ? 'Review Attempts' : retake ? 'View Attempts' : 'Cancel'}
        </Link>
        {error && (
          <p role="alert" className="text-spotlight-wrong m-0 text-[13px]">
            {error}
          </p>
        )}
        <p className={cx('text-spotlight-caption m-0 text-center text-[12px] leading-4', proceed && 'hidden')}>
          You can retake this test anytime.
          {lastResultHref && info.lastAttempt && (
            <>
              {' '}
              Last score {info.lastAttempt.obtained}/{info.lastAttempt.total} ·{' '}
              <Link href={lastResultHref} className="text-brand-700 font-semibold hover:underline">
                See result
              </Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
