'use client';

import { Alert, Dialog, DialogContent, DialogTitle, Skeleton, cx } from '@prepzy/design-system';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { usePickedClass } from '@/features/exam-engine';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import { useIsPhone } from '@/shared/hooks/use-is-phone';
import { userMessage } from '@/shared/lib/errors';
import { basedOn, myBooksApi, type JourneyStep, type NotesPage } from '../../api';
import { bookKey } from '../chapters-screen';
import { bottomSheet, MaskIcon, SheetGrip } from '../kit';
import { LearningPanel } from '../learning-panel';
import { myBooksKey } from '../my-books-screen';
import { ChapterCard } from '../notes-phone';
import { notesKey } from '../notes-screen';
import { TopBar, type Crumb, type PhoneBar } from '../top-bar';
import { workbookApi, type AnswerUpdate, type WorkbookIntro, type WorkbookSession } from '../../workbook-api';
import { WB } from './parts';
import { AttemptsCard } from './workbook-attempts';
import { WorkbookPlayer, type PlayerOps } from './workbook-player';
import { CompleteSheet, EvaluatingCard, ResultCard, ReviewView } from './workbook-result';

// Prepzy Advantage · a chapter's Workbook (Figma 06 Self solve, 07 Solve with AI):
//   start (06.1) → solving (06.2–08.3) → evaluating (06.5) → ?attempt=ID result (06.9) → &review=1 solutions (06.10).

export const workbookKey = (exam: { category: string; examId: number }, courseId: number, moduleId: number) =>
  ['my-books', 'workbook', exam.category, exam.examId, courseId, moduleId] as const;

type Phase =
  | { name: 'start' }
  | { name: 'solving'; session: WorkbookSession }
  | { name: 'evaluating'; total: number; attemptId: number | null; error: string | null; answers: AnswerUpdate[] };

export function WorkbookScreen({ courseId, moduleId }: { courseId: number; moduleId: number }) {
  const exam = useExam();
  const router = useRouter();
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const { classId, classPending } = usePickedClass();
  const attemptId = Number(params.get('attempt')) || null;
  const reviewing = params.get('review') === '1';
  const listingAttempts = !attemptId && params.get('view') === 'attempts';
  const [phase, setPhase] = useState<Phase>({ name: 'start' });
  // Phones (Figma Web + Responsive M · 06–08): the start screen is a full page, the attempts a bottom sheet.
  const phone = useIsPhone();

  const key = [...workbookKey(exam, courseId, moduleId), classId] as const;
  const intro = useQuery({
    queryKey: key,
    queryFn: () => workbookApi.intro(exam, courseId, moduleId, classId),
    enabled: !classPending,
    staleTime: 30_000,
  });
  // The chapter column (card + learning journey) is the notes page's.
  const notes = useQuery({
    queryKey: [...notesKey(exam, courseId, moduleId), classId],
    queryFn: () => myBooksApi.notes(exam, courseId, moduleId, classId),
    enabled: !classPending && !attemptId && phase.name === 'start',
    staleTime: 60_000,
  });
  const result = useQuery({
    queryKey: [...key, 'attempt', attemptId],
    queryFn: () => workbookApi.result(exam, courseId, moduleId, classId, attemptId!),
    enabled: !classPending && !!attemptId,
    staleTime: Infinity,
  });
  const attempts = useQuery({
    queryKey: [...key, 'attempts'],
    queryFn: () => workbookApi.attempts(exam, courseId, moduleId, classId),
    enabled: !classPending && listingAttempts,
    staleTime: 30_000,
  });

  const start = useMutation({
    mutationFn: () => workbookApi.start(exam, courseId, moduleId, classId),
    onSuccess: (session) => setPhase({ name: 'solving', session }),
  });

  const refreshProgress = () => {
    void queryClient.invalidateQueries({ queryKey: workbookKey(exam, courseId, moduleId) });
    void queryClient.invalidateQueries({ queryKey: bookKey(exam, courseId) });
    void queryClient.invalidateQueries({ queryKey: myBooksKey(exam) });
    void queryClient.invalidateQueries({ queryKey: notesKey(exam, courseId, moduleId) });
  };

  const submit = (answers: AnswerUpdate[], total: number) => {
    setPhase({ name: 'evaluating', total, attemptId: null, error: null, answers });
    workbookApi.submit(exam, courseId, moduleId, classId, answers).then(
      (id) => {
        refreshProgress();
        setPhase((p) => (p.name === 'evaluating' ? { ...p, attemptId: id } : p));
      },
      (error: unknown) =>
        setPhase((p) =>
          p.name === 'evaluating'
            ? { ...p, error: userMessage(error, "Couldn't submit your answers. Please try again.") }
            : p,
        ),
    );
  };

  const finished = useCallback(() => {
    if (phase.name === 'evaluating' && phase.attemptId) {
      router.replace(routes.chapterWorkbook(exam.slug, courseId, moduleId, phase.attemptId));
      setPhase({ name: 'start' });
    }
  }, [phase, router, exam.slug, courseId, moduleId]);

  const ops: PlayerOps = {
    save: (answers) => workbookApi.save(exam, courseId, moduleId, classId, answers),
    solveWithAi: (questionId) => workbookApi.solveWithAi(exam, courseId, moduleId, classId, questionId),
    askSocrates: (questionId, message) =>
      workbookApi.askSocrates(exam, courseId, moduleId, classId, questionId, message.text, message.attachments),
  };

  const info = intro.data;
  const crumbsFor = (data: { subjectName: string; bookTitle: string } | null | undefined): Crumb[] =>
    data
      ? [
          { label: data.subjectName },
          { label: basedOn(data.bookTitle) },
          { label: 'Chapters', href: routes.myBook(exam.slug, courseId, moduleId) },
          { label: 'Notes', href: routes.chapterNotes(exam.slug, courseId, moduleId) },
          { label: 'Workbook' },
        ]
      : [{ label: 'Workbook' }];

  // ---- "Your Workbook attempts" (?view=attempts) ----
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
    const closeHref = routes.chapterWorkbook(exam.slug, courseId, moduleId);
    if (phone) {
      return (
        <PhoneStage
          page={notes.data ?? null}
          courseId={courseId}
          bar={bookBar(notes.data ?? info)}
          title="Your Workbook attempts"
          onClose={() => router.push(closeHref)}
        >
          <AttemptsCard
            sheet
            attempts={attempts.data}
            reviewHref={(id) => routes.chapterWorkbook(exam.slug, courseId, moduleId, id, true)}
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
              current="workbook"
              chapterHref={(id) => routes.chapterWorkbook(exam.slug, courseId, id)}
            />
          )}
          <section className="border-spotlight-tile bg-surface flex min-w-0 flex-1 items-center justify-center rounded-[24px] border p-4 sm:p-6 lg:min-h-[778px]">
            <AttemptsCard
              attempts={attempts.data}
              reviewHref={(id) => routes.chapterWorkbook(exam.slug, courseId, moduleId, id, true)}
              closeHref={routes.chapterWorkbook(exam.slug, courseId, moduleId)}
            />
          </section>
        </div>
      </div>
    );
  }

  // ---- result / solutions (?attempt=) ----
  if (attemptId) {
    if (result.isPending) return <CenteredSkeleton label="Loading your result" />;
    if (result.isError || !result.data) {
      return <Alert tone="danger">{userMessage(result.error, "Couldn't load this result. Please try again.")}</Alert>;
    }
    const crumbs = crumbsFor(result.data);
    const reviewHref = routes.chapterWorkbook(exam.slug, courseId, moduleId, attemptId, true);
    if (reviewing || phone) {
      return (
        <>
          <ReviewView
            result={result.data}
            crumbs={crumbs}
            resultHref={routes.chapterWorkbook(exam.slug, courseId, moduleId, attemptId)}
          />
          {/* Phones: "Workbook complete" over the solutions (Figma M · 06.9). */}
          {!reviewing && (
            <CompleteSheet
              onClose={() => router.replace(reviewHref)}
              nextHref={routes.chapterPractice(exam.slug, courseId, moduleId)}
              reviewHref={reviewHref}
            />
          )}
        </>
      );
    }
    return (
      <Centered crumbs={crumbs}>
        <ResultCard
          result={result.data}
          reviewHref={reviewHref}
          cancelHref={routes.chapterWorkbook(exam.slug, courseId, moduleId)}
        />
      </Centered>
    );
  }

  if (phase.name === 'evaluating') {
    const chapter = info?.chapter;
    return (
      <Centered
        crumbs={crumbsFor(info)}
        phone={chapter ? { title: 'Workbook', subtitle: chapter.title } : { title: 'Workbook' }}
      >
        <EvaluatingCard
          eyebrow={chapter ? `CH ${chapter.number} · ${chapter.title}` : 'Workbook'}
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
        onSubmit={(answers) => submit(answers, phase.session.questions.length)}
        // Back → "Yes, leave": the start screen again, fetched fresh so it offers "Continue".
        onExit={() => {
          queryClient.removeQueries({ queryKey: key });
          setPhase({ name: 'start' });
        }}
      />
    );
  }

  // ---- start (Figma 06.1) ----
  if (intro.isPending) return <CenteredSkeleton label="Loading the workbook" />;
  if (intro.isError || !info) {
    return (
      <LoadFailed
        crumbs={crumbsFor(null)}
        message={userMessage(intro.error, "Couldn't load this workbook. Please try again.")}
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
      error={start.isError ? userMessage(start.error, "Couldn't start the workbook. Please try again.") : null}
      onStart={() => start.mutate()}
      cancelHref={routes.chapterNotes(exam.slug, courseId, moduleId)}
      // lastResultHref={
      //   info.lastAttempt ? routes.chapterWorkbook(exam.slug, courseId, moduleId, info.lastAttempt.attemptId) : null
      // }
      attemptsHref={info.lastAttempt ? routes.chapterWorkbookAttempts(exam.slug, courseId, moduleId) : null}
    />
  );
  if (phone) {
    return (
      <PhonePage
        bar={{
          ...bookBar(notes.data ?? info),
          onBack: () => router.push(routes.chapterNotes(exam.slug, courseId, moduleId)),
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
            current="workbook"
            chapterHref={(id) => routes.chapterWorkbook(exam.slug, courseId, id)}
          />
        )}
        <section className="border-spotlight-tile bg-surface flex min-w-0 flex-1 items-center justify-center rounded-[24px] border p-4 sm:p-6 lg:min-h-[min(778px,calc(100dvh-262px))]">
          <FitToScreen>{startCard(false)}</FitToScreen>
        </section>
      </div>
    </div>
  );
}

/** "Ready to Start Your Workbook?" (Figma 06.1). */
function StartCard({
  info,
  busy,
  error,
  onStart,
  cancelHref,
  // lastResultHref,
  attemptsHref,
  sheet = false,
}: {
  info: WorkbookIntro;
  busy: boolean;
  error: string | null;
  onStart: () => void;
  cancelHref: string;
  // lastResultHref: string | null;
  /** "Your Workbook attempts". */
  attemptsHref: string | null;
  /** Phones: the content of a bottom sheet (Figma M · 06.1, 08.1 "Already attempted"). */
  sheet?: boolean;
}) {
  const ready = info.assessmentId !== null && info.questionCount > 0;
  // Submitted before and nothing in progress: "Try Again" starts a fresh attempt, "View Attempts" lists the past ones.
  const retake = !info.inProgress && !!info.lastAttempt && !!attemptsHref;
  // Phones word the retake as Figma M · 08.1.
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
        {proceed ? 'Workbook · Already attempted' : 'Step 2 of 3 · Workbook'}
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element -- static illustration */}
      <img
        src={`${WB}/start.svg`}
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
              ? 'Continue Your Workbook?'
              : 'Ready to Start Your Workbook?'}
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
            <>This chapter&apos;s workbook isn&apos;t ready yet. Check back soon.</>
          )}
        </p>
      </div>
      {ready && !proceed && (
        <dl className={cx('m-0 grid w-full grid-cols-2', sheet ? 'gap-3' : 'gap-4')}>
          <Fact
            label="Questions"
            value={
              info.writtenCount
                ? String(info.questionCount)
                : `${info.questionCount} MCQ${info.questionCount === 1 ? '' : 's'}`
            }
          />
          <Fact label="Time limit" value="No timer" />
        </dl>
      )}
      <div className="flex w-full flex-col items-center gap-3">
        <button
          type="button"
          onClick={onStart}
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
              ? 'Continue Workbook'
              : proceed
                ? 'Start Practice'
                : retake
                  ? 'Try Again'
                  : 'Start Workbook'}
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
        {/* <p className={cx('text-spotlight-caption m-0 text-center text-[12px] leading-4', proceed && 'hidden')}>
          You can retake this workbook anytime.
          {lastResultHref && info.lastAttempt && (
            <>
              {' '}
              Last score {info.lastAttempt.obtained}/{info.lastAttempt.total} ·{' '}
              <Link href={lastResultHref} className="text-brand-700 font-semibold hover:underline">
                See result
              </Link>
            </>
          )}
        </p> */}
      </div>
    </div>
  );
}

export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-spotlight-tile flex flex-col items-center rounded-[16px] border bg-neutral-50 p-4">
      <dt className="text-advantage-hint text-[10px] leading-[15px] font-semibold tracking-[0.6px] uppercase">
        {label}
      </dt>
      <dd className="text-brand-700 m-0 pt-1 text-[20px] leading-7 font-bold">{value}</dd>
    </div>
  );
}

/** The start screen couldn't load (e.g. a timeout): the reason and a way to try again. */
export function LoadFailed({
  crumbs,
  message,
  retrying,
  onRetry,
}: {
  crumbs: Crumb[];
  message: string;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <Centered crumbs={crumbs}>
      <div
        role="alert"
        className="border-spotlight-tile bg-surface flex w-full max-w-[512px] flex-col items-center gap-4 rounded-[32px] border p-6 text-center sm:p-10"
      >
        <p className="m-0 text-[18px] leading-7 font-bold text-neutral-900">Something went wrong</p>
        <p className="text-spotlight-text m-0 text-[15px] leading-6">{message}</p>
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="bg-brand-700 text-on-brand hover:bg-brand-800 flex h-12 w-full max-w-[280px] items-center justify-center rounded-[16px] px-6 text-[15px] font-bold disabled:opacity-60"
        >
          {retrying ? 'Trying again…' : 'Try again'}
        </button>
      </div>
    </Centered>
  );
}

export function Centered({
  crumbs,
  phone,
  children,
}: {
  crumbs: Crumb[];
  /** Phones: the page's own top bar. */
  phone?: PhoneBar;
  children: React.ReactNode;
}) {
  return (
    <div className="flex w-full flex-col gap-6">
      <TopBar crumbs={crumbs} phone={phone} />
      <div className={cx('flex w-full justify-center py-6 lg:py-15')}>{children}</div>
    </div>
  );
}

export function CenteredSkeleton({ label }: { label: string }) {
  return (
    <div aria-label={label} className="flex w-full flex-col gap-6">
      <Skeleton className="h-[62px] w-full rounded-[20px]" />
      <Skeleton className="mx-auto h-[560px] w-full max-w-[512px] rounded-[32px]" />
    </div>
  );
}

/** Room left under the Start / Continue button when the page opens. */
const BELOW_BUTTON = 20;
/** Never smaller than this (text stays readable). */
const MIN_SCALE = 0.55;

/**
 * Desktop start screen (Figma 06.1 / 09.1): on screens too short for the card (e.g. a 1920 × 1080 laptop at 125%), it is
 * scaled down as one piece (same proportions) just enough that its Start / Continue button (`data-fit-anchor`) is in
 * view when the page opens; Cancel and the note below may need a scroll. Full size wherever it fits.
 */
export function FitToScreen({ children }: { children: React.ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ scale: number; height: number } | null>(null);
  const applied = useRef(1);

  useLayoutEffect(() => {
    const card = inner.current;
    const panel = outer.current?.closest('section');
    if (!card || !panel) return;
    const measure = () => {
      // offsetHeight ignores the transform: the card's own height.
      const natural = card.offsetHeight;
      if (!natural) return;
      // Where the button ends inside the card, unscaled.
      const button = card.querySelector<HTMLElement>('[data-fit-anchor]');
      const cardTop = card.getBoundingClientRect().top;
      const end = button ? (button.getBoundingClientRect().bottom - cardTop) / applied.current : natural;
      const style = getComputedStyle(panel);
      const pad = parseFloat(style.paddingTop) || 0;
      const top = panel.getBoundingClientRect().top + window.scrollY + pad + 1;
      // The panel centres a card shorter than its own minimum height.
      const inside = (parseFloat(style.minHeight) || 0) - 2 * pad - 2;
      let scale = 1;
      for (let i = 0; i < 3; i += 1) {
        const offset = Math.max(0, (inside - natural * scale) / 2);
        scale = Math.min(1, Math.max(MIN_SCALE, (window.innerHeight - top - offset - BELOW_BUTTON) / end));
      }
      applied.current = scale;
      setFit(scale < 1 ? { scale, height: Math.ceil(natural * scale) } : null);
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(card);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  return (
    // A block (not flex): the card keeps its own height inside the shorter box.
    <div ref={outer} className="w-full" style={fit ? { height: fit.height } : undefined}>
      <div
        ref={inner}
        className="flex w-full origin-top items-start justify-center"
        style={fit ? { transform: `scale(${fit.scale})` } : undefined}
      >
        {children}
      </div>
    </div>
  );
}

/** Phones: the book in the top bar (Figma M · 06.1). */
export const bookBar = (data: { bookTitle: string; subjectName: string } | null | undefined): PhoneBar => ({
  title: data ? basedOn(data.bookTitle) : 'Workbook',
  subtitle: data?.subjectName ?? null,
});

/**
 * Phones: the start screen (06.1 / 08.1, practice 09.1 / 10.1) as a full-screen page under the top bar (user decision
 * 2026-12-02, instead of a bottom sheet over the chapter card). Back goes where its Cancel goes.
 */
export function PhonePage({ bar, children }: { bar: PhoneBar; children: React.ReactNode }) {
  return (
    // White down to the screen's bottom edge (over the app's 16px + 100px room for the tab bar), content above the bar.
    <div className="bg-surface -mx-4 -mt-4 -mb-[116px] flex min-h-[calc(100dvh-70px)] flex-col pt-4 pb-[106px]">
      <TopBar crumbs={[]} phone={bar} />
      {/* Centred between the top bar and the tab bar. */}
      <div className="flex flex-1 flex-col justify-center">{children}</div>
    </div>
  );
}

/**
 * Phones (Figma M · 08.5 attempts): the chapter card behind, the screen in a bottom sheet over it. Closing the sheet
 * runs `onClose`.
 */
export function PhoneStage({
  page,
  courseId,
  bar,
  title,
  onClose,
  current = 'workbook',
  children,
}: {
  page: NotesPage | null;
  courseId: number;
  bar: PhoneBar;
  /** The chapter card's step (the practice test's sheets: practiceTest). */
  current?: JourneyStep;
  /** The sheet's name for screen readers. */
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex w-full flex-col gap-4">
      <TopBar crumbs={[]} phone={bar} />
      {page && <ChapterCard page={page} courseId={courseId} current={current} />}
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent
          aria-describedby={undefined}
          className={bottomSheet}
          // It opens with the page: no focus ring on its first button.
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <SheetGrip />
          <DialogTitle className="sr-only">{title}</DialogTitle>
          <div className="min-h-0 overflow-y-auto">{children}</div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
