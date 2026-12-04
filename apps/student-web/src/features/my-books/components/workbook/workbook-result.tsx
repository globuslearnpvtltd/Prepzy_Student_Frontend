'use client';

import { cx, Dialog, DialogContent, DialogTitle } from '@prepzy/design-system';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { RichText } from '@/features/exam-engine/ui';
import { useIsPhone } from '@/shared/hooks/use-is-phone';
import { bottomSheet, MaskIcon, SheetGrip } from '../kit';
import { TopBar, type Crumb } from '../top-bar';
import type { ReviewQuestion, WorkbookResult } from '../../workbook-api';
import {
  LEGEND_TILE,
  MODE_LABEL,
  ModeNote,
  OptionTile,
  Palette,
  PhoneProgress,
  QuestionCard,
  QuestionHead,
  QuestionsSheet,
  SheetClose,
  SolutionCard,
  solutionHtml,
  WB,
  WrittenAnswer,
  card,
  graphPaper,
  pad2,
  type OptionState,
  type PaletteTone,
} from './parts';

// Prepzy Advantage · Workbook after submitting: Evaluating (Figma 06.5 / 07.3), Test completed (06.9 / 07.4) and the
// solutions (06.10).

const shell =
  'border-spotlight-tile bg-surface flex w-full max-w-[512px] flex-col items-center gap-4 rounded-[32px] border p-6 sm:p-10';
const shadow = 'shadow-[0_20px_12.5px_rgba(0,0,0,0.1),0_8px_5px_rgba(0,0,0,0.1)]';
const TILE_WINDOW = 10;
/** A card's content in a phone bottom sheet. */
const sheetBody = 'flex w-full flex-col items-center gap-3.5 px-4 pt-3 pb-5';

/**
 * "Evaluating your test" (Figma 06.5): ticks through the questions while the answers are scored. `done` is set once the
 * backend has the result; the last tick waits for it, then `onFinished` runs.
 */
export function EvaluatingCard({
  eyebrow,
  total,
  done,
  failed,
  onFinished,
  onRetry,
  sheet = false,
}: {
  /** Phones: the content of a bottom sheet (Figma M · 09.3): no card. */
  sheet?: boolean;
  eyebrow: string;
  total: number;
  done: boolean;
  failed: string | null;
  onFinished: () => void;
  onRetry: () => void;
}) {
  const [checked, setChecked] = useState(0);
  useEffect(() => {
    if (failed) return;
    if (checked >= total) {
      if (done) {
        const timer = window.setTimeout(onFinished, 400);
        return () => window.clearTimeout(timer);
      }
      return;
    }
    // About 2 seconds for the whole paper, whatever its length.
    const timer = window.setTimeout(
      () => setChecked((n) => n + 1),
      Math.max(60, Math.min(220, 2000 / Math.max(total, 1))),
    );
    return () => window.clearTimeout(timer);
  }, [checked, total, done, failed, onFinished]);

  const current = Math.min(checked + 1, total);
  // A window of up to ten tiles around the question being checked.
  const first = Math.max(0, Math.min(current - Math.ceil(TILE_WINDOW / 2), total - TILE_WINDOW));
  const tiles = Array.from({ length: Math.min(TILE_WINDOW, total) }, (_, i) => first + i + 1);
  const adding = checked >= total;

  return (
    <section aria-labelledby="wb-evaluating" aria-busy={!failed} className={sheet ? sheetBody : cx(shell, shadow)}>
      <p className="text-accent-400 m-0 text-center text-[12px] font-semibold tracking-[1px] uppercase">{eyebrow}</p>
      <div className="flex flex-col items-center gap-2 text-center">
        <h1 id="wb-evaluating" className="m-0 text-[24px] leading-8 font-bold text-neutral-900">
          Evaluating your test
        </h1>
        <p className="text-spotlight-text m-0 text-[16px] leading-[26px]">
          Hang on, your result will be ready in a few seconds.
        </p>
      </div>
      <div className="bg-brand-700 relative flex w-full flex-col gap-1 overflow-hidden rounded-[22px] px-6 py-[22px]">
        <span aria-hidden className={graphPaper} />
        <p className="text-brand-175 relative m-0 text-[11px] font-bold tracking-[0.9px]">CHECKING ANSWERS</p>
        <p className="text-on-brand relative m-0 text-[20px] leading-7 font-bold" aria-live="polite">
          Question <span className="text-accent-400">{current}</span> of {total}
        </p>
        <ol aria-hidden className="relative m-0 flex list-none gap-2 p-0 pt-3">
          {tiles.map((n) => (
            <li
              key={n}
              className={cx(
                'flex h-[38px] min-w-0 flex-1 items-center justify-center rounded-[10px] text-[12px] font-bold',
                n <= checked
                  ? 'text-brand-700 bg-neutral-50'
                  : n === current && !adding
                    ? 'bg-accent-400 text-on-brand'
                    : 'text-brand-175 bg-neutral-0/20',
              )}
            >
              {n}
            </li>
          ))}
        </ol>
        <div className="relative flex flex-col gap-2 pt-3">
          <span aria-hidden className="bg-neutral-0/20 flex h-1.5 w-full overflow-hidden rounded-[3px]">
            <span
              className="bg-accent-400 h-full rounded-[3px] transition-[width]"
              style={{ width: `${total ? (checked / total) * 100 : 100}%` }}
            />
          </span>
          <span className="text-spotlight-track flex justify-between text-[11px]">
            <span>{pad2(checked)} checked</span>
            <span>{total - checked} left</span>
          </span>
        </div>
      </div>
      <ol className="m-0 flex w-full list-none flex-col gap-3 p-0 px-1">
        <Step state="done">Answers submitted</Step>
        <Step state={adding ? 'done' : 'active'} meta={`${checked} / ${total}`}>
          Checking your answers
        </Step>
        <Step state={adding ? (done ? 'done' : 'active') : 'waiting'}>Adding up your marks</Step>
      </ol>
      {failed ? (
        <div role="alert" className="flex w-full flex-col items-center gap-3">
          <p className="text-spotlight-wrong m-0 text-center text-[13px]">{failed}</p>
          <button
            type="button"
            onClick={onRetry}
            className="bg-brand-700 text-on-brand rounded-[14px] px-5 py-2.5 text-[14px] font-semibold"
          >
            Try again
          </button>
        </div>
      ) : (
        <p className="border-spotlight-tile text-spotlight-muted m-0 w-full border-t pt-4 text-center text-[12px]">
          Please keep this page open.
        </p>
      )}
    </section>
  );
}

function Step({ state, meta, children }: { state: 'done' | 'active' | 'waiting'; meta?: string; children: string }) {
  return (
    <li className="flex items-center gap-3">
      {state === 'done' ? (
        <span className="bg-brand-700 text-on-brand flex size-[26px] shrink-0 items-center justify-center rounded-full">
          <MaskIcon src={`${WB}/icon-check.svg`} size={14} />
        </span>
      ) : state === 'active' ? (
        // eslint-disable-next-line @next/next/no-img-element -- static spinner
        <img
          src={`${WB}/status-checking.svg`}
          alt=""
          aria-hidden
          width={26}
          height={26}
          className="shrink-0 animate-spin"
        />
      ) : (
        <span
          aria-hidden
          className="border-spotlight-caption size-[26px] shrink-0 rounded-full border-[1.5px] border-dashed"
        />
      )}
      <span
        className={cx(
          'flex-1 text-[14px]',
          state === 'active'
            ? 'font-semibold text-neutral-900'
            : state === 'done'
              ? 'text-neutral-900'
              : 'text-spotlight-caption',
        )}
      >
        {children}
      </span>
      {state === 'active' && meta && <span className="text-spotlight-caption text-[12px]">{meta}</span>}
    </li>
  );
}

/** "Test Completed!" (Figma 06.9 / 07.4): the score in the handwritten circle and the counts. */
/** `cancelHref`: back to the start screen (Try Again / View Attempts). */
export function ResultCard({
  result,
  reviewHref,
  cancelHref,
  sheet = false,
}: {
  result: WorkbookResult;
  reviewHref: string;
  cancelHref: string;
  /** Phones: the content of a bottom sheet (Figma M · 09.4 / 10.4): no card; `cancelHref` is "Continue Learning". */
  sheet?: boolean;
}) {
  return (
    <section
      aria-labelledby="wb-result"
      className={
        sheet
          ? sheetBody
          : cx(shell, 'shadow-[0_20px_25px_-5px_rgba(226,232,240,0.5),0_8px_10px_-6px_rgba(226,232,240,0.5)]')
      }
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <h1
          id="wb-result"
          className={cx('m-0 font-bold text-neutral-900', sheet ? 'text-[20px] leading-7' : 'text-[24px] leading-8')}
        >
          Test Completed!
        </h1>
        <p
          className={cx(
            'text-spotlight-muted m-0 max-w-[430px]',
            sheet ? 'text-[14px] leading-5' : 'text-[16px] leading-[26px]',
          )}
        >
          See how you performed in your exam. Review your results and learn from every mistake.
        </p>
      </div>
      <div
        className="relative h-[130px] w-[150px] shrink-0"
        role="img"
        aria-label={`${result.obtained} out of ${result.total} marks`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- static doodle */}
        <img src={`${WB}/score-circle.svg`} alt="" aria-hidden width={150} height={130} className="absolute inset-0" />
        <span
          aria-hidden
          className="font-caveat text-brand-700 absolute top-3 left-0 w-full text-center text-[58px] leading-[56px] font-bold"
        >
          {result.obtained}
        </span>
        <span
          aria-hidden
          className="font-caveat text-advantage-hint absolute top-[70px] left-0 w-full text-center text-[40px] leading-10 font-bold"
        >
          {result.total}
        </span>
      </div>
      <dl className="border-spotlight-tile m-0 flex w-full overflow-hidden rounded-[16px] border">
        {[
          { label: 'Correct', value: result.correct },
          { label: 'Incorrect', value: result.incorrect },
          { label: 'Not Attempted', value: result.notAttempted },
        ].map((stat, i) => (
          <div
            key={stat.label}
            className={cx(
              'flex min-w-0 flex-1 flex-col items-center gap-1 px-2.5 py-3.5',
              i > 0 && 'border-spotlight-tile border-l',
            )}
          >
            <dd className="m-0 text-[22px] font-bold text-neutral-900">{stat.value}</dd>
            <dt className="text-brand-400 order-last text-center text-[12px]">{stat.label}</dt>
          </div>
        ))}
      </dl>
      {/* {result.solvedWithAi > 0 && (
        <p className="text-spotlight-muted m-0 text-center text-[12px]">
          {result.solvedWithAi} {result.solvedWithAi === 1 ? 'question was' : 'questions were'} solved with AI and not
          scored.
        </p>
      )} */}
      {result.answered > 0 && (
        <p className="text-spotlight-muted m-0 text-center text-[12px]">
          {result.answered} written {result.answered === 1 ? 'answer' : 'answers'} couldn’t be marked; compare{' '}
          {result.answered === 1 ? 'it' : 'them'} with the solutions.
        </p>
      )}
      <Link
        href={reviewHref}
        className={cx(
          'bg-brand-700 text-on-brand hover:bg-brand-800 flex w-full items-center justify-center gap-1 px-6 text-[16px] font-bold',
          sheet ? 'h-12 rounded-[14px]' : 'h-14 rounded-[16px]',
        )}
      >
        Review Solutions
        <MaskIcon src="/illustrations/prepzy-advantage/icon-cta-arrow.svg" size={18} />
      </Link>
      <Link
        href={cancelHref}
        className={cx(
          'border-spotlight-tile flex w-full items-center justify-center border text-[15px] font-semibold text-neutral-900 hover:bg-neutral-50',
          sheet ? 'h-12 rounded-[14px]' : 'h-[54px] rounded-[16px] shadow-[0_10px_10px_rgba(166,90,10,0.22)]',
        )}
      >
        {sheet ? 'Continue Learning' : 'Cancel'}
      </Link>
    </section>
  );
}

/** LRN-07: a written answer's marks from the AI and its feedback ("Marked by AI · 2 / 3 marks"). */
function WrittenMark({ question }: { question: ReviewQuestion }) {
  if (!question.feedbackHtml) return null;
  return (
    <section
      aria-label="AI marking"
      className="border-spotlight-tile flex flex-col gap-2 rounded-[14px] border bg-neutral-50 px-4 py-3"
    >
      <p className="m-0 text-[13px] leading-5 font-semibold text-neutral-900">
        Marked by AI · {question.marksObtained} / {question.marks} {question.marks === 1 ? 'mark' : 'marks'}
      </p>
      <RichText html={solutionHtml(question.feedbackHtml)} className="text-spotlight-text text-[14px] leading-6" />
    </section>
  );
}

const VERDICT_LABEL: Record<ReviewQuestion['verdict'], string> = {
  correct: 'correct',
  partly_correct: 'partly correct',
  incorrect: 'incorrect',
  answered: 'answered',
  not_attempted: 'not attempted',
  solved_with_ai: 'solved with AI',
};

const VERDICT_TAG: Record<ReviewQuestion['verdict'], string> = {
  correct: 'Correct',
  partly_correct: 'Partly correct',
  incorrect: 'Incorrect',
  answered: 'Answered',
  not_attempted: 'Not attempted',
  solved_with_ai: 'Solved with AI',
};

/** The solutions (Figma 06.10): each question with the right option(s) green, a wrong pick red, and its solution. */
export function ReviewView({
  result,
  crumbs,
  resultHref,
  modes = true,
  title = 'Workbook',
}: {
  result: WorkbookResult;
  crumbs: Crumb[];
  resultHref: string;
  /** The workbook's solving modes (the practice test has none). */
  modes?: boolean;
  /** Phones: the top bar's title (Figma M · 06.10 Workbook, 09.5 Practice test). */
  title?: string;
}) {
  const [index, setIndex] = useState(0);
  // Phones (Figma Web + Responsive M · 06.10 / 08.6; the practice test keeps its layout).
  const phone = useIsPhone();
  const [picking, setPicking] = useState(false);
  const question = result.questions[index];
  if (!question) return null;
  const total = result.questions.length;

  const stateOf = (optionId: number, correct: boolean): OptionState =>
    correct ? 'correct' : question.selected.includes(optionId) ? 'wrong' : 'idle';
  const tiles = result.questions.map((q, i) => {
    const tone: PaletteTone =
      i === index
        ? 'current'
        : q.verdict === 'correct'
          ? 'correct'
          : q.verdict === 'incorrect'
            ? 'wrong'
            : q.verdict === 'answered' || q.verdict === 'partly_correct'
              ? 'answered'
              : 'idle';
    return { tone, label: VERDICT_LABEL[q.verdict], badge: modes ? q.mode : null };
  });
  const pillClass =
    'flex h-11 items-center justify-center rounded-[16px] px-6 text-[14px] font-semibold disabled:opacity-40';

  const count = (verdict: ReviewQuestion['verdict']) => result.questions.filter((q) => q.verdict === verdict).length;
  return (
    <div className={cx('flex w-full flex-col', phone ? 'gap-4 pb-[76px]' : 'gap-6')}>
      <TopBar
        crumbs={crumbs}
        action={
          <Link href={resultHref} className="text-brand-700 shrink-0 text-[14px] font-semibold hover:underline">
            Back to result
          </Link>
        }
        phone={phone ? { title, subtitle: result.chapter.title } : undefined}
      />
      {phone && (
        <>
          <PhoneProgress
            label="Solutions"
            text={`${result.obtained}/${result.total} · ${result.correct} correct`}
            done={total ? (index + 1) / total : 0}
            current={index + 1}
            total={total}
            onOpen={() => setPicking(true)}
          />
          <QuestionsSheet
            open={picking}
            onOpenChange={setPicking}
            legend={[
              { label: 'Current', count: 1, tile: LEGEND_TILE.current },
              { label: 'Correct', count: count('correct'), tile: LEGEND_TILE.answered },
              { label: 'Incorrect', count: count('incorrect'), tile: LEGEND_TILE.wrong },
              { label: 'Not attempted', count: count('not_attempted'), tile: LEGEND_TILE.idle },
            ]}
            tiles={tiles}
            onSelect={setIndex}
          />
        </>
      )}
      <div className="grid w-full items-start gap-6 lg:grid-cols-[minmax(0,1fr)_408px]">
        <div className={cx('flex min-w-0 flex-col', phone ? 'gap-4' : 'gap-6')}>
          <QuestionCard
            phone={phone}
            footer={
              phone ? (
                <>
                  <button
                    type="button"
                    onClick={() => setIndex(index - 1)}
                    disabled={index === 0}
                    className="border-spotlight-tile bg-surface flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[14px] border text-[15px] font-semibold text-neutral-900 disabled:opacity-40"
                  >
                    <ChevronLeft aria-hidden className="size-4" />
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => setIndex(index + 1)}
                    disabled={index === total - 1}
                    className="bg-brand-700 text-on-brand flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[14px] text-[15px] font-semibold disabled:opacity-40"
                  >
                    Next
                    <ChevronRight aria-hidden className="size-4" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setIndex(index - 1)}
                    disabled={index === 0}
                    className={cx(pillClass, 'text-brand-700 font-bold')}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => setIndex(index + 1)}
                    disabled={index === total - 1}
                    className={cx(pillClass, 'bg-brand-700 text-on-brand hover:bg-brand-800 px-8')}
                  >
                    Next
                  </button>
                </>
              )
            }
          >
            <QuestionHead
              number={question.number}
              html={question.html}
              image={question.image}
              multiple={question.multiple}
              badge={phone && modes && question.mode ? MODE_LABEL[question.mode] : null}
            />
            {question.kind === 'written' ? (
              <>
                <WrittenAnswer html={question.answerText} />
                <WrittenMark question={question} />
              </>
            ) : (
              <div
                role="list"
                aria-label={`Options for question ${question.number}`}
                className={cx('flex flex-col', phone ? 'gap-3' : 'gap-4 pt-2')}
              >
                {question.options.map((option, i) => (
                  <div role="listitem" key={option.id}>
                    <OptionTile
                      letter={String.fromCharCode(65 + i)}
                      html={option.html}
                      image={option.image}
                      multiple={question.multiple}
                      checked={question.selected.includes(option.id)}
                      state={stateOf(option.id, option.correct)}
                      disabled
                    />
                  </div>
                ))}
              </div>
            )}
          </QuestionCard>
          <SolutionCard html={question.solution.html} image={question.solution.image} />
        </div>
        {!phone && (
          <aside className="flex min-w-0 flex-col gap-6">
            <section aria-labelledby="wb-verdict" className={cx(card, 'flex flex-col gap-4 p-6')}>
              <h2 id="wb-verdict" className="m-0 text-[16px] font-semibold text-neutral-900">
                Your answer
              </h2>
              <span
                className={cx(
                  'w-fit rounded-[16px] px-[13px] py-[7px] text-[12px] leading-4 font-semibold',
                  question.verdict === 'correct' && 'bg-spotlight-correct-soft text-success-400',
                  question.verdict === 'incorrect' && 'bg-spotlight-wrong-soft text-spotlight-wrong',
                  question.verdict === 'partly_correct' && 'bg-accent-50 text-accent-400',
                  (question.verdict === 'not_attempted' ||
                    question.verdict === 'solved_with_ai' ||
                    question.verdict === 'answered') &&
                    'bg-spotlight-tile text-brand-700',
                )}
              >
                {VERDICT_TAG[question.verdict]}
              </span>
              {modes && question.mode && (
                <ModeNote>
                  Solved in {MODE_LABEL[question.mode]} mode
                  {/* Only attempts from before Solve with AI answers were scored. */}
                  {question.verdict === 'solved_with_ai'
                    ? ', not scored'
                    : question.kind === 'written'
                      ? question.feedbackHtml
                        ? '. Your answer was marked by AI against the model answer'
                        : '. This answer couldn’t be marked; check it against the solution'
                      : ''}
                  .
                </ModeNote>
              )}
            </section>
            <Palette tiles={tiles} onSelect={setIndex} />
          </aside>
        )}
      </div>
    </div>
  );
}

/**
 * Phones (Figma M · 06.9 / 07.4 / 08.4): "You've completed the Workbook for this chapter!" in a bottom sheet over the
 * solutions; Next goes on to the practice test.
 */
export function CompleteSheet({
  onClose,
  nextHref,
  reviewHref,
}: {
  /** The ✕ (or a tap outside): the solutions behind it. */
  onClose: () => void;
  nextHref: string;
  reviewHref: string;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby="wb-complete-text"
        className={bottomSheet}
        // It opens by itself: no focus ring on its first button.
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <SheetGrip />
        <div className="relative flex flex-col items-center gap-3 px-4 pt-2.5 pb-7">
          <div className="absolute top-2 right-4">
            <SheetClose onClick={onClose} />
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- static illustration */}
          <img src={`${WB}/complete.svg`} alt="" aria-hidden width={200} height={127} className="h-[127px] w-[200px]" />
          <DialogTitle className="m-0 text-center text-[20px] leading-7 font-bold text-neutral-900">
            You&apos;ve completed the Workbook for this chapter!
          </DialogTitle>
          <p id="wb-complete-text" className="text-spotlight-text m-0 text-center text-[14px] leading-5">
            One step done! Up next is the Practice test. Let&apos;s see how ready you are.
          </p>
          <Link
            href={nextHref}
            className="bg-brand-700 text-on-brand hover:bg-brand-800 flex h-12 w-full items-center justify-center gap-2 rounded-[14px] text-[16px] font-semibold"
          >
            Next
            <ChevronRight aria-hidden className="size-[18px]" />
          </Link>
          <Link
            href={reviewHref}
            className="text-brand-700 flex h-12 w-full items-center justify-center rounded-[14px] text-[16px] font-semibold"
          >
            View solutions
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Phones (Figma M · 09.3 evaluating, 09.4 / 10.4 result): a card in a bottom sheet over the page. It opens by itself, so
 * no focus ring on its first button; closing it runs `onClose` (none: it can't be closed, e.g. while evaluating).
 */
export function OverSheet({
  title,
  onClose,
  children,
}: {
  /** The sheet's name for screen readers. */
  title: string;
  onClose?: () => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose?.()}>
      <DialogContent
        aria-describedby={undefined}
        className={bottomSheet}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => !onClose && event.preventDefault()}
        onPointerDownOutside={(event) => !onClose && event.preventDefault()}
      >
        <SheetGrip />
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <div className="min-h-0 overflow-y-auto">{children}</div>
      </DialogContent>
    </Dialog>
  );
}
