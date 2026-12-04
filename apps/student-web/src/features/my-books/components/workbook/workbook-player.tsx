'use client';

import { Dialog, DialogContent, DialogTitle, cx } from '@prepzy/design-system';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useIsPhone } from '@/shared/hooks/use-is-phone';
import { useQueryClient } from '@tanstack/react-query';
import { SocratesUsageNote, socratesUsageKey } from '@/features/advantage-socrates/ui';
import { useExam } from '@/shared/hooks/use-exam';
import { isApiError, userMessage } from '@/shared/lib/errors';
import { ASSETS, bottomSheet, MaskIcon, SheetGrip } from '../kit';
import { TopBar, type Crumb } from '../top-bar';
import {
  hasAnswerContent,
  isAnswered,
  type AnswerUpdate,
  type SocratesMessage,
  type SocratesTurn,
  type SolvingMode,
  type WorkbookQuestion,
  type WorkbookSession,
  type WorkbookSolution,
} from '../../workbook-api';
import {
  AnswerBox,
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
  WB,
  card,
  pad2,
  type OptionState,
  type PaletteTone,
} from './parts';
import { AskBar, SocratesInput, SocratesSheet, SocratesThread, type SocratesFailure } from './socrates-box';

// Prepzy Advantage · Workbook player (Figma 06.2–06.4 Self solve, 07.1–07.2 Solve with AI). The NEET
// player's layout — question card with Skip / Mark for review / Save & Next, palette on the right — plus the
// "Choose Your Solving Mode" card. A question's mode is locked once chosen; picking an option (MCQ) or writing an
// answer (short / long answer) first is Self solve.

export interface PlayerOps {
  save: (answers: AnswerUpdate[]) => Promise<void>;
  solveWithAi: (questionId: number) => Promise<WorkbookSolution>;
  /** Solve with AI: a message to Socrates about the question; resolves to the whole conversation (workbook only). */
  askSocrates?: (questionId: number, message: SocratesMessage) => Promise<SocratesTurn[]>;
}

/** "View detailed solution": a plain underlined link. */
const SOLUTION_LINK = 'text-brand-700 hover:text-brand-800 text-[13px] font-semibold underline underline-offset-2';

/** Socrates' daily limit (shared by Ask Socrates and the workbook) is used up. */
const SOCRATES_LIMIT_MESSAGE =
  "You've used today's Socrates help on your plan. It resets at 5 AM — you can keep solving on your own until then.";

const pill =
  'flex h-11 items-center justify-center rounded-[16px] px-6 text-[14px] leading-5 font-semibold tracking-[-0.15px] transition-colors disabled:opacity-60';

/**
 * What the backend keeps of a question. Solve with AI is set by its own call (the mode isn't sent), but the student's
 * own answer to it is still saved (kept with the attempt, not scored).
 */
const toUpdate = (q: WorkbookQuestion): AnswerUpdate => {
  const mode = q.mode === 'ai' ? {} : { mode: q.mode };
  return {
    questionId: q.id,
    ...mode,
    ...(q.kind === 'written' ? { answerText: q.answerText } : { selected: q.selected }),
    marked: q.marked,
    visited: q.visited,
  };
};

export function WorkbookPlayer({
  session,
  crumbs,
  ops,
  submitting,
  submitError,
  onSubmit,
  onExit,
  timeLeft,
}: {
  session: WorkbookSession;
  crumbs: Crumb[];
  ops: PlayerOps;
  submitting: boolean;
  submitError: string | null;
  onSubmit: (answers: AnswerUpdate[]) => void;
  /** Back → "Yes, leave": the answers are saved and the screen goes back to its start ("Continue …"). */
  onExit: () => void;
  /**
   * Seconds left: the practice test (Figma 09.2) — a clock next to Submit Test, the status legend in place of the
   * solving modes, and the test submits itself when the time is up.
   */
  timeLeft?: number;
}) {
  const timed = timeLeft !== undefined;
  const [questions, setQuestions] = useState(session.questions);
  // Resume on the first question not seen yet.
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      session.questions.findIndex((q) => !q.visited),
    ),
  );
  const [aiPending, setAiPending] = useState<number | null>(null);
  const [modeError, setModeError] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  // Phones (Figma Web + Responsive M · 06–07; the practice test keeps its layout): the bottom sheets.
  // The practice test (timed) too (Figma M · 09.2): its clock beside Submit, no solving modes.
  const phone = useIsPhone();
  const what = timeLeft === undefined ? 'Workbook' : 'test';
  const [sheet, setSheet] = useState<'questions' | 'leave' | 'chat' | null>(null);
  // Back asks "Leave the workbook / test?" (desktop: a dialog, phones: the sheet); yes saves and goes back to the start.
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [exiting, setExiting] = useState(false);
  // Phones: each question starts at the top of the page.
  useEffect(() => {
    if (phone) window.scrollTo({ top: 0 });
  }, [phone, index]);

  const question = questions[index]!;
  const total = questions.length;
  const answered = questions.filter(isAnswered).length;
  const hasWritten = questions.some((q) => q.kind === 'written');

  const replace = (next: WorkbookQuestion) => setQuestions((list) => list.map((q) => (q.id === next.id ? next : q)));
  const persist = (next: WorkbookQuestion) => {
    ops.save([toUpdate(next)]).then(
      () => setSaveFailed(false),
      () => setSaveFailed(true),
    );
  };
  const change = (patch: Partial<WorkbookQuestion>, save = false) => {
    const next = { ...question, ...patch };
    replace(next);
    if (save) persist(next);
    return next;
  };

  const leave = (to: number, base: WorkbookQuestion = question) => {
    // Leaving a question saves it and marks it seen.
    const next = { ...base, visited: true };
    replace(next);
    persist(next);
    setModeError(null);
    setIndex(Math.min(Math.max(to, 0), total - 1));
  };

  // Solve with AI doesn't lock the answer: the student still answers, with Socrates' help.
  const toggleOption = (optionId: number) => {
    const selected = question.multiple
      ? question.selected.includes(optionId)
        ? question.selected.filter((id) => id !== optionId)
        : [...question.selected, optionId]
      : question.selected.includes(optionId)
        ? []
        : [optionId];
    // Picking an option without choosing a mode is solving it yourself.
    change({ selected, mode: question.mode ?? (selected.length ? 'self' : null) });
  };

  const writeAnswer = (answerText: string) => {
    // Writing an answer without choosing a mode is solving it yourself.
    change({ answerText, mode: question.mode ?? (hasAnswerContent(answerText) ? 'self' : null) });
  };

  // Self solve is selected by default (Figma 06.2): the student just answers. Solve with AI can be chosen at any time
  // until it is, then it is locked (Figma 07.1).
  const pickMode = (mode: SolvingMode) => {
    if (question.mode === 'ai' || aiPending) return;
    setModeError(null);
    if (mode === 'self') {
      if (!question.mode) change({ mode, visited: true }, true);
      return;
    }
    const id = question.id;
    setAiPending(id);
    ops.solveWithAi(id).then(
      (solution) => {
        setQuestions((list) => list.map((q) => (q.id === id ? { ...q, mode: 'ai', visited: true, solution } : q)));
        setAiPending(null);
      },
      (error: unknown) => {
        setModeError(userMessage(error, "Couldn't get the solution. Please try again."));
        setAiPending(null);
      },
    );
  };

  // ---- Solve with AI: Socrates (Figma 07.2) ----
  const [asking, setAsking] = useState<{ questionId: number; turn: SocratesTurn } | null>(null);
  /** A message whose reply didn't come (Figma M · 07.2 reply failed): shown in the chat with Try again. */
  const [askFailed, setAskFailed] = useState<{
    questionId: number;
    message: SocratesMessage;
    turn: SocratesTurn;
    /** The day's Socrates limit is used up (429 FEATURE_LIMIT_REACHED): no Try again. */
    limitReached?: boolean;
  } | null>(null);
  const queryClient = useQueryClient();
  const exam = useExam();
  /** Asks Socrates and keeps the conversation with the question (it stays there when moving around). */
  const askSocrates = async (questionId: number, message: SocratesMessage) => {
    const turn: SocratesTurn = {
      from: 'student',
      // A PDF has no preview: the message says what was sent.
      text: message.text || (message.previews.length ? '' : 'Sent a PDF'),
      ...(message.previews.length && { images: message.previews }),
    };
    setAsking({ questionId, turn });
    setAskFailed(null);
    try {
      const chat = await ops.askSocrates!(questionId, message);
      setQuestions((list) => list.map((q) => (q.id === questionId ? { ...q, aiChat: chat } : q)));
    } catch (error) {
      setAskFailed({
        questionId,
        message,
        turn,
        limitReached: isApiError(error) && error.code === 'FEATURE_LIMIT_REACHED',
      });
    } finally {
      setAsking(null);
      // A new chat uses one of the day's Socrates helps: the counter follows.
      void queryClient.invalidateQueries({ queryKey: socratesUsageKey(exam) });
    }
  };

  /** Solve with AI: to the detailed solution under the question card (its heading takes focus). */
  const showSolution = () => {
    const heading = document.getElementById('wb-solution');
    heading?.closest('section')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    heading?.focus({ preventScroll: true });
  };

  const toggleMark = () => {
    const next = { ...question, marked: !question.marked };
    if (next.marked && index < total - 1) {
      leave(index + 1, next);
    } else {
      replace(next);
      persist(next);
    }
  };

  const saveNext = () => {
    if (index === total - 1) {
      change({ visited: true }, true);
      setConfirmOpen(true);
    } else {
      leave(index + 1);
    }
  };

  const submit = () => {
    setConfirmOpen(false);
    onSubmit(questions.map((q, i) => toUpdate(i === index ? { ...q, visited: true } : q)));
  };

  // ---- the practice test's clock ----
  const [deadline] = useState(() => Date.now() + (timeLeft ?? 0) * 1000);
  const [now, setNow] = useState(() => Date.now());
  const secondsLeft = Math.max(0, Math.ceil((deadline - now) / 1000));
  const autoSubmitted = useRef(false);
  const submitRef = useRef(submit);
  submitRef.current = submit;
  useEffect(() => {
    if (!timed) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [timed]);
  useEffect(() => {
    if (!timed || secondsLeft > 0 || autoSubmitted.current) return;
    // Time is up: the answers so far are submitted.
    autoSubmitted.current = true;
    submitRef.current();
  }, [timed, secondsLeft]);

  // Solve with AI doesn't give the answer away: no option is marked right while solving, the student picks their own
  // (the right ones show in the solutions after submitting).
  const optionState = (optionId: number): OptionState => (question.selected.includes(optionId) ? 'selected' : 'idle');

  const statusOf = (q: WorkbookQuestion): QuestionStatus =>
    q.marked ? 'marked' : isAnswered(q) ? 'answered' : q.visited ? 'unanswered' : 'unvisited';
  const tiles = questions.map((q, i) => {
    const status = statusOf(q);
    // The practice test colours the grid like its legend (Figma 09.2): marked purple, not answered orange.
    const tone: PaletteTone =
      i === index
        ? 'current'
        : status === 'marked'
          ? timed
            ? 'review'
            : 'marked'
          : status === 'answered'
            ? 'answered'
            : status === 'unanswered' && timed
              ? 'unanswered'
              : 'idle';
    return { tone, label: STATUS_LABEL[status], badge: timed ? null : q.mode };
  });

  const submitButton = (
    <div className="flex shrink-0 items-center gap-5">
      {timed && (
        <span
          role="timer"
          aria-label="Time left"
          className={cx(
            'flex items-center gap-2 text-[16px] leading-6 font-bold tracking-[-0.3px]',
            secondsLeft <= 60 ? 'text-spotlight-wrong' : 'text-brand-700',
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
          <img src={`${WB}/icon-clock.svg`} alt="" aria-hidden width={16} height={16} />
          {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
        </span>
      )}
      <button
        type="button"
        onClick={() => setConfirmOpen(true)}
        disabled={submitting}
        className={cx(pill, 'bg-brand-700 text-on-brand hover:bg-brand-800 h-[36px] gap-2 rounded-[16px] px-2')}
      >
        {submitting ? 'Submitting…' : 'Submit Test'}
        <MaskIcon src={`${WB}/icon-send.svg`} size={15} />
      </button>
    </div>
  );

  const askProps = ops.askSocrates
    ? {
        pending: asking?.questionId === question.id ? asking.turn : null,
        busy: asking !== null,
        failed:
          askFailed?.questionId === question.id
            ? askFailed.limitReached
              ? { turn: askFailed.turn, onRetry: null, message: SOCRATES_LIMIT_MESSAGE }
              : { turn: askFailed.turn, onRetry: () => void askSocrates(askFailed.questionId, askFailed.message) }
            : null,
        send: (message: SocratesMessage) => void askSocrates(question.id, message),
      }
    : undefined;
  const marked = questions.filter((q) => q.marked).length;
  const openSubmit = () => {
    setSheet(null);
    setConfirmOpen(true);
  };
  const exit = () => {
    setExiting(true);
    // The current question's answer first, so "Continue" picks up from here.
    ops
      .save([toUpdate({ ...question, visited: true })])
      .catch(() => undefined)
      .finally(onExit);
  };

  return (
    <div className={cx('flex w-full flex-col', phone ? 'gap-4 pb-[76px]' : 'gap-6')}>
      <TopBar
        crumbs={crumbs}
        action={submitButton}
        onBack={() => setLeaveOpen(true)}
        phone={
          phone
            ? {
                title: timed ? 'Practice test' : 'Workbook',
                subtitle: session.chapter.title,
                onBack: () => setSheet('leave'),
                action: (
                  <>
                    {timed && (
                      <span
                        role="timer"
                        aria-label="Time left"
                        className={cx(
                          'border-spotlight-tile flex h-10 shrink-0 items-center gap-1 rounded-[12px] border bg-neutral-50 px-2 text-[13px] font-semibold tabular-nums',
                          secondsLeft <= 60 ? 'text-spotlight-wrong' : 'text-brand-700',
                        )}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
                        <img src={`${WB}/icon-clock.svg`} alt="" aria-hidden width={15} height={15} />
                        {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={openSubmit}
                      disabled={submitting}
                      className={cx(
                        'bg-brand-700 text-on-brand flex h-10 shrink-0 items-center gap-1.5 rounded-[12px] text-[14px] font-semibold disabled:opacity-60',
                        // Room for the title beside the practice test's clock.
                        timed ? 'px-3' : 'px-4',
                      )}
                    >
                      {submitting ? 'Submitting…' : 'Submit'}
                      <MaskIcon src={`${ASSETS}/icon-cta-arrow.svg`} size={16} />
                    </button>
                  </>
                ),
              }
            : undefined
        }
      />
      {phone && (
        <PhoneProgress
          text={`${answered} of ${total} answered`}
          done={total ? answered / total : 0}
          current={index + 1}
          total={total}
          onOpen={() => setSheet('questions')}
        />
      )}
      {(saveFailed || submitError) && (
        <p role="alert" className="text-spotlight-wrong m-0 text-[13px]">
          {submitError ?? "Your last answer wasn't saved. It will be sent again when you move on."}
        </p>
      )}
      <div className="grid w-full items-start gap-6 lg:grid-cols-[minmax(0,1fr)_408px]">
        <div className={cx('flex min-w-0 flex-col', phone ? 'gap-4' : 'gap-6')}>
          {phone &&
            !timed &&
            (question.mode === 'ai' ? (
              askProps && <AskBar number={index + 1} onOpen={() => setSheet('chat')} />
            ) : (
              <PhoneModeCard pending={aiPending === question.id} error={modeError} onPick={pickMode} />
            ))}
          <QuestionCard
            phone={phone}
            footer={
              phone ? (
                <>
                  <button
                    type="button"
                    onClick={() => leave(index + 1)}
                    disabled={index === total - 1}
                    className="text-brand-700 h-12 w-[76px] shrink-0 text-[15px] font-bold disabled:opacity-40"
                  >
                    Skip
                  </button>
                  <button
                    type="button"
                    aria-pressed={question.marked}
                    onClick={toggleMark}
                    className={cx(
                      'border-spotlight-tile bg-surface h-12 min-w-0 flex-1 rounded-[14px] border text-[15px] font-semibold text-neutral-900',
                      question.marked && 'border-accent-400 text-accent-400',
                    )}
                  >
                    {question.marked ? 'For review' : 'Review'}
                  </button>
                  <button
                    type="button"
                    onClick={saveNext}
                    className="bg-brand-700 text-on-brand h-12 min-w-0 flex-1 rounded-[14px] text-[15px] font-semibold whitespace-nowrap"
                  >
                    {index === total - 1 ? 'Save & Submit' : 'Save & Next'}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => leave(index + 1)}
                    disabled={index === total - 1}
                    className={cx(pill, 'text-brand-700 font-bold disabled:opacity-40')}
                  >
                    Skip Question
                  </button>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      aria-pressed={question.marked}
                      onClick={toggleMark}
                      className={cx(
                        pill,
                        'border-spotlight-tile bg-surface border text-neutral-900',
                        question.marked && 'border-accent-400 text-accent-400',
                      )}
                    >
                      {question.marked ? 'Marked for review' : 'Mark for review'}
                    </button>
                    <button
                      type="button"
                      onClick={saveNext}
                      className={cx(
                        pill,
                        'bg-brand-700 text-on-brand hover:bg-brand-800 px-8 shadow-[0_10px_7.5px_rgba(61,52,139,0.1)]',
                      )}
                    >
                      {index === total - 1 ? 'Save & Submit' : 'Save & Next'}
                    </button>
                  </div>
                </>
              )
            }
          >
            <QuestionHead
              number={index + 1}
              html={question.html}
              image={question.image}
              multiple={question.multiple}
              marks={question.kind === 'written' ? question.marks : null}
              badge={phone && !timed && question.mode ? MODE_LABEL[question.mode] : null}
            />
            {question.kind === 'written' ? (
              <AnswerBox
                key={question.id}
                number={index + 1}
                value={question.answerText}
                wordLimit={question.wordLimit}
                onChange={writeAnswer}
                // Keep what was typed even if the student never moves on.
                onBlur={() => persist(question)}
              />
            ) : (
              <div
                role={question.multiple ? 'group' : 'radiogroup'}
                aria-label={`Options for question ${index + 1}`}
                className={cx('flex flex-col', phone ? 'gap-3' : 'gap-4 pt-2')}
              >
                {question.options.map((option, i) => (
                  <OptionTile
                    key={option.id}
                    letter={String.fromCharCode(65 + i)}
                    html={option.html}
                    image={option.image}
                    multiple={question.multiple}
                    checked={question.selected.includes(option.id)}
                    state={optionState(option.id)}
                    onToggle={() => toggleOption(option.id)}
                  />
                ))}
              </div>
            )}
            {phone && question.mode === 'ai' && question.solution && (
              // Phones (no solving-mode card): under the answer. Desktop has it beside "Solve with AI".
              <button type="button" onClick={showSolution} className={cx(SOLUTION_LINK, 'self-start')}>
                View detailed solution
              </button>
            )}
          </QuestionCard>
          {question.mode === 'ai' && question.solution && (
            <SolutionCard html={question.solution.html} image={question.solution.image} />
          )}
        </div>

        {!phone && (
          <aside className="flex min-w-0 flex-col gap-6">
            {timed ? (
              <StatusLegend
                counts={questions.reduce((acc, q) => ({ ...acc, [statusOf(q)]: acc[statusOf(q)] + 1 }), {
                  marked: 0,
                  answered: 0,
                  unvisited: 0,
                  unanswered: 0,
                })}
              />
            ) : (
              <ModeCard
                key={question.id}
                question={question}
                pending={aiPending === question.id}
                error={modeError}
                onPick={pickMode}
                number={index + 1}
                ask={askProps}
                onShowSolution={question.solution ? showSolution : undefined}
              />
            )}
            <Palette tiles={tiles} onSelect={(i) => i !== index && leave(i)} />
          </aside>
        )}
      </div>

      {phone && (
        <>
          <QuestionsSheet
            open={sheet === 'questions'}
            onOpenChange={(open) => setSheet(open ? 'questions' : null)}
            legend={
              timed
                ? // The practice test's colours (Figma 09.2): marked purple, not answered orange.
                  [
                    { label: 'For review', count: marked, tile: LEGEND_TILE.current },
                    {
                      label: 'Answered',
                      count: questions.filter((q) => statusOf(q) === 'answered').length,
                      tile: LEGEND_TILE.answered,
                    },
                    {
                      label: 'Not visited',
                      count: questions.filter((q) => statusOf(q) === 'unvisited').length,
                      tile: LEGEND_TILE.idle,
                    },
                    {
                      label: 'Not answered',
                      count: questions.filter((q) => statusOf(q) === 'unanswered').length,
                      tile: LEGEND_TILE.review,
                    },
                  ]
                : [
                    { label: 'Current', count: 1, tile: LEGEND_TILE.current },
                    {
                      label: 'Answered',
                      count: questions.filter((q) => statusOf(q) === 'answered').length,
                      tile: LEGEND_TILE.answered,
                    },
                    { label: 'For review', count: marked, tile: LEGEND_TILE.review },
                    {
                      label: 'Not visited',
                      count: questions.filter((q) => statusOf(q) === 'unvisited').length,
                      tile: LEGEND_TILE.idle,
                    },
                  ]
            }
            tiles={tiles}
            onSelect={(i) => i !== index && leave(i)}
            footer={
              <button
                type="button"
                onClick={openSubmit}
                className="bg-brand-700 text-on-brand flex h-12 w-full items-center justify-center gap-2 rounded-[14px] text-[16px] font-semibold"
              >
                Submit Test
                <MaskIcon src={`${ASSETS}/icon-cta-arrow.svg`} size={18} />
              </button>
            }
          />
          {askProps && (
            <SocratesSheet
              open={sheet === 'chat' && question.mode === 'ai'}
              onOpenChange={(open) => setSheet(open ? 'chat' : null)}
              number={index + 1}
              questionHtml={question.html}
              turns={question.aiChat}
              pending={askProps.pending}
              failed={askProps.failed}
              busy={askProps.busy}
              onSend={askProps.send}
            />
          )}
          <PhoneSheet
            open={sheet === 'leave'}
            onOpenChange={(open) => setSheet(open ? 'leave' : null)}
            icon={<MaskIcon src={`${WB}/icon-info.svg`} size={22} />}
            title={`Leave the ${what}?`}
          >
            <p className="text-spotlight-text m-0 text-center text-[14px] leading-5">
              Your answers so far are saved. You can continue where you left off.
            </p>
            <button type="button" onClick={() => setSheet(null)} className={sheetPrimary}>
              Keep solving
            </button>
            <button type="button" onClick={exit} disabled={exiting} className={sheetSecondary}>
              {exiting ? 'Saving…' : 'Yes, leave'}
            </button>
          </PhoneSheet>
          <PhoneSheet
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            icon={<MaskIcon src={`${ASSETS}/icon-test.svg`} size={22} />}
            title={timed ? 'Submit your test?' : 'Submit your workbook?'}
            closable
          >
            <p className="text-spotlight-text m-0 text-center text-[14px] leading-5">
              Here is what you have done in this {what}. Questions you did not attempt are marked as not attempted.
              {questions.some((q) => q.mode === 'ai') && " Questions solved with AI aren't scored."}
            </p>
            <dl className="m-0 grid w-full grid-cols-3 gap-2">
              {[
                { label: 'Attempted', value: answered, tone: 'text-brand-700' },
                { label: 'Not attempted', value: total - answered, tone: 'text-spotlight-caption' },
                { label: 'For review', value: marked, tone: 'text-accent-400' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="border-spotlight-tile flex flex-col items-center gap-1 rounded-[14px] border bg-neutral-50 px-1 py-3"
                >
                  <dd className={cx('m-0 text-[22px] leading-7 font-bold', stat.tone)}>{stat.value}</dd>
                  <dt className="text-spotlight-body order-last text-center text-[12.5px]">{stat.label}</dt>
                </div>
              ))}
            </dl>
            <button type="button" onClick={submit} className={sheetPrimary}>
              Submit
              <MaskIcon src={`${ASSETS}/icon-cta-arrow.svg`} size={18} />
            </button>
            <button type="button" onClick={() => setConfirmOpen(false)} className={sheetSecondary}>
              Cancel
            </button>
          </PhoneSheet>
        </>
      )}

      <Dialog open={leaveOpen && !phone} onOpenChange={setLeaveOpen}>
        <DialogContent className="bg-surface flex max-w-[440px] flex-col gap-4 rounded-[24px] p-8">
          <DialogTitle className="m-0 text-[20px] font-bold text-neutral-900">Leave the {what}?</DialogTitle>
          <p className="text-spotlight-text m-0 text-[15px] leading-6">
            Your answers so far are saved. You can continue where you left off.
          </p>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setLeaveOpen(false)}
              className={cx(pill, 'border-spotlight-tile bg-surface border text-neutral-900')}
            >
              Keep solving
            </button>
            <button
              type="button"
              onClick={exit}
              disabled={exiting}
              className={cx(pill, 'bg-brand-700 text-on-brand hover:bg-brand-800')}
            >
              {exiting ? 'Saving…' : 'Yes, leave'}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmOpen && !phone} onOpenChange={setConfirmOpen}>
        <DialogContent className="bg-surface flex max-w-[440px] flex-col gap-4 rounded-[24px] p-8">
          <DialogTitle className="m-0 text-[20px] font-bold text-neutral-900">
            {timed ? 'Submit your test?' : 'Submit your workbook?'}
          </DialogTitle>
          <p className="text-spotlight-text m-0 text-[15px] leading-6">
            You&apos;ve answered {answered} of {total} questions.
            {answered < total && ' Unanswered questions get no marks.'}
            {!timed && " Questions solved with AI aren't scored."}
            {hasWritten && ' Written answers are marked by AI when you submit.'}
          </p>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className={cx(pill, 'border-spotlight-tile bg-surface border text-neutral-900')}
            >
              Keep solving
            </button>
            <button
              type="button"
              onClick={submit}
              className={cx(pill, 'bg-brand-700 text-on-brand hover:bg-brand-800')}
            >
              Submit
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

type QuestionStatus = 'marked' | 'answered' | 'unvisited' | 'unanswered';

const STATUS_LABEL: Record<QuestionStatus, string> = {
  marked: 'marked for review',
  answered: 'answered',
  unvisited: 'not visited',
  unanswered: 'not answered',
};

/** The practice test's status legend with counts (Figma 09.2 card-neet-score). */
function StatusLegend({ counts }: { counts: Record<QuestionStatus, number> }) {
  const items: { status: QuestionStatus; label: string; tile: string }[] = [
    { status: 'marked', label: 'Marked for review', tile: 'bg-brand-700 text-on-brand' },
    { status: 'answered', label: 'Answered', tile: 'bg-success-400 text-on-brand' },
    {
      status: 'unvisited',
      label: 'Not visited',
      tile: 'border-spotlight-track bg-spotlight-tile text-spotlight-muted border',
    },
    { status: 'unanswered', label: 'Not answered', tile: 'bg-accent-400 text-on-brand' },
  ];
  return (
    <section aria-label="Question status" className={cx(card, 'p-6 sm:p-8')}>
      <ul className="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-8 p-0">
        {items.map((item) => (
          <li key={item.status} className="flex items-center gap-3">
            <span
              className={cx(
                'flex size-[42px] shrink-0 items-center justify-center rounded-[12px] text-[16px] leading-7 font-bold tracking-[-0.45px]',
                item.tile,
              )}
            >
              {pad2(counts[item.status])}
            </span>
            <span className="text-spotlight-text text-[14px] leading-5 font-semibold tracking-[-0.15px]">
              {item.label}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const MODE_ICON: Record<SolvingMode, string> = { self: 'mode-self', ai: 'mode-ai' };
const MODES: SolvingMode[] = ['self', 'ai'];

/** "Choose Your Solving Mode" (Figma 06.2 / 06.4 / 07.1). */
function ModeCard({
  question,
  number,
  pending,
  error,
  onPick,
  ask,
  onShowSolution,
}: {
  question: WorkbookQuestion;
  number: number;
  pending: boolean;
  error: string | null;
  onPick: (mode: SolvingMode) => void;
  /** Solve with AI: to the detailed solution under the question card ("View detailed solution" beside the mode). */
  onShowSolution?: () => void;
  /** Solve with AI: the chat box with Socrates about the question (Figma 07.2). `pending` = the message being answered. */
  ask?: {
    pending: SocratesTurn | null;
    busy: boolean;
    failed: SocratesFailure | null;
    send: (message: SocratesMessage) => void;
  };
}) {
  const mode = question.mode;
  return (
    <section aria-labelledby="wb-mode" className={cx(card, 'flex flex-col gap-4 p-6')}>
      <h2 id="wb-mode" className="m-0 text-[16px] font-semibold text-neutral-900">
        Choose Your Solving Mode
      </h2>
      {mode === 'ai' ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="bg-brand-700 text-on-brand border-spotlight-tile w-fit rounded-[16px] border px-[13px] py-[7px] text-[12px] leading-4 font-semibold">
              {MODE_LABEL[mode]}
            </span>
            {mode === 'ai' && onShowSolution && (
              <button type="button" onClick={onShowSolution} className={SOLUTION_LINK}>
                View detailed solution
              </button>
            )}
          </div>
          {mode === 'ai' && ask && (
            <>
              <SocratesThread number={number} turns={question.aiChat} pending={ask.pending} failed={ask.failed} />
              <SocratesInput busy={ask.busy} onSend={ask.send} />
              <SocratesUsageNote />
            </>
          )}
          <ModeNote>You can no longer change your selected solving mode.</ModeNote>
        </div>
      ) : (
        <>
          <div role="group" aria-label="Solving modes" className="flex gap-2.5">
            {MODES.map((m) => {
              // Self solve is on by default (Figma 06.2); while Solve with AI loads it is the one on (07.1).
              const on = pending ? m === 'ai' : m === 'self';
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => onPick(m)}
                  disabled={pending}
                  aria-pressed={on}
                  aria-busy={pending && m === 'ai'}
                  className={cx(
                    'flex min-w-0 flex-1 flex-col items-center justify-center gap-3 rounded-[14px] border p-3.5 transition-colors disabled:cursor-wait',
                    on ? 'border-brand-700 bg-spotlight-tile' : 'border-spotlight-tile bg-surface hover:bg-neutral-50',
                    pending && m !== 'ai' && 'opacity-50',
                  )}
                >
                  <span
                    className={cx(
                      'flex size-9 items-center justify-center rounded-[10px]',
                      on ? 'bg-brand-700 text-on-brand' : 'bg-spotlight-tile text-brand-700',
                    )}
                  >
                    <MaskIcon src={`${WB}/${MODE_ICON[m]}.svg`} size={17} />
                  </span>
                  <span className="text-center text-[13px] leading-tight font-semibold text-neutral-900 sm:text-[14px]">
                    {MODE_LABEL[m]}
                  </span>
                </button>
              );
            })}
          </div>
          <ModeNote>
            {pending
              ? 'You can no longer change your selected solving mode.'
              : 'Self solve is selected by default. Choose Solve with AI to switch mode.'}
          </ModeNote>
        </>
      )}
      {error && (
        <p role="alert" className="text-spotlight-wrong m-0 text-[12px]">
          {error}
        </p>
      )}
    </section>
  );
}

const sheetPrimary =
  'bg-brand-700 text-on-brand hover:bg-brand-800 flex h-12 w-full items-center justify-center gap-1.5 rounded-[14px] text-[16px] font-semibold';
const sheetSecondary =
  'border-spotlight-tile bg-surface flex h-12 w-full items-center justify-center rounded-[14px] border text-[16px] font-semibold text-neutral-900';

/** Phones: a centred bottom sheet with an icon tile and a title (Figma M · 06.2a / 06.2b). */
function PhoneSheet({
  open,
  onOpenChange,
  icon,
  title,
  closable = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  icon: ReactNode;
  title: string;
  closable?: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className={bottomSheet}>
        <SheetGrip />
        <div className="relative flex flex-col items-center gap-4 overflow-y-auto px-4 pt-4 pb-5">
          {closable && (
            <div className="absolute top-2 right-4">
              <SheetClose onClick={() => onOpenChange(false)} />
            </div>
          )}
          <span className="border-spotlight-tile text-brand-700 flex size-14 items-center justify-center rounded-[16px] border bg-neutral-50">
            {icon}
          </span>
          <DialogTitle className="m-0 text-center text-[20px] leading-7 font-bold text-neutral-900">
            {title}
          </DialogTitle>
          {children}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Phones: "Choose Your Solving Mode" as a switch (Figma M · 06.2 / 07.1b). Self solve shows as the default; picking
 * either locks it for the question (picking an option is Self solve too).
 */
function PhoneModeCard({
  pending,
  error,
  onPick,
}: {
  pending: boolean;
  error: string | null;
  onPick: (mode: SolvingMode) => void;
}) {
  return (
    <section
      aria-labelledby="wb-mode"
      className="border-spotlight-tile bg-surface flex flex-col gap-3 rounded-[16px] border p-3.5"
    >
      <h2 id="wb-mode" className="m-0 text-[15px] font-semibold text-neutral-900">
        Choose Your Solving Mode
      </h2>
      <div role="group" aria-label="Solving modes" className="flex rounded-[14px] bg-neutral-50 p-1">
        {MODES.map((m) => {
          const on = pending ? m === 'ai' : m === 'self';
          return (
            <button
              key={m}
              type="button"
              onClick={() => onPick(m)}
              disabled={pending}
              aria-pressed={on}
              aria-busy={pending && m === 'ai'}
              className={cx(
                'h-11 min-w-0 flex-1 rounded-[12px] text-[15px] font-semibold transition-colors disabled:cursor-wait',
                on ? 'bg-brand-700 text-on-brand' : 'text-spotlight-muted',
              )}
            >
              {pending && m === 'ai' ? 'Solving…' : MODE_LABEL[m]}
            </button>
          );
        })}
      </div>
      <ModeNote>
        {pending
          ? 'You can no longer change your selected solving mode.'
          : 'Self solve is selected by default. Choose Solve with AI to switch mode.'}
      </ModeNote>
      {error && (
        <p role="alert" className="text-spotlight-wrong m-0 text-[12px]">
          {error}
        </p>
      )}
    </section>
  );
}
