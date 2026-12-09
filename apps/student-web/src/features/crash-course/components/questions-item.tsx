'use client';

import { History } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AttemptsDrawer, ChapterQuestionsList } from '@/features/learn/ui';
import { routes } from '@/shared/config/routes';
import type { QuestionCounts, QuestionSet } from '../api';
import { isNcertItem } from '../format';
import { useCrash, useItemProgress, useQuestions } from '../hooks';
import { ItemFrame, PrevNextCards, type ItemProps } from './item-screen';
import { buttonClass, DoneTick, ErrorBlock, LoadingBlock } from './kit';
import { PLAYER_RULES, TestStartCard } from './test-start';
import { itemShortName, useAfterProgress } from './session-screen';
import { notify } from '@/shared/ui/toast';
import { userMessage } from '@/shared/lib/errors';

/** "24 questions · 22 got it, 2 not yet" (NCERT) or "38 questions · 31 right, 4 wrong" (previous-year questions). */
export function countsLine(counts: QuestionCounts, ncert: boolean): string {
  const total = `${counts.total} ${counts.total === 1 ? 'question' : 'questions'}`;
  // An NCERT set can hold MCQs (checked: right / wrong) next to written questions (self-marked), so every count shows.
  const checked = [counts.right ? `${counts.right} right` : '', counts.wrong ? `${counts.wrong} wrong` : ''];
  const marked = [counts.gotIt ? `${counts.gotIt} got it` : '', counts.notYet ? `${counts.notYet} not yet` : ''];
  const parts = ncert ? [...marked, ...checked] : [...checked, ...marked];
  const line = parts.filter(Boolean).join(', ');
  return line ? `${total} · ${line}` : total;
}

/** The chapter's question banks shown as the CBSE question pages (user, 2026-12-02). */
const LIST_ITEMS = {
  ncert_questions: {
    source: 'ncert',
    heading: 'NCERT Chapter Questions',
    line: 'End of chapter questions from the NCERT textbook',
  },
  chapter_pyq: { source: 'pyq', heading: 'Chapter PYQs', line: 'Previous year board questions' },
} as const;

const startLabel = (practice: QuestionSet['practice']) =>
  practice.inProgress ? 'Resume the test' : practice.attempts.length ? 'Take it again' : 'Attempt as a test';

const toStartAttempts = (practice: QuestionSet['practice']) =>
  practice.attempts.map((attempt) => ({
    attemptId: attempt.attemptId,
    attemptNumber: attempt.attemptNumber,
    attemptDate: attempt.attemptDate,
    marksObtained: attempt.marksObtained,
    totalMarks: attempt.totalMarks,
  }));

/**
 * Question tasks. End of chapter (NCERT) questions and chapter PYQs are the CBSE question pages (cards with View
 * solution and Solve step by step, type / year filters) with "Your attempts" and "Attempt as a test"; the revise sets
 * (your Not yet / wrong ones, 10 mixed timed) open on the test start page. Either way the test is the assessments
 * `practice` type keyed by the item id; after grading each question is marked Got it (half its marks or more) /
 * Not yet (PYQ MCQs: right / wrong), which feeds the revise lists and completes the task.
 */
export function QuestionsItem(props: ItemProps) {
  const { session, item } = props;
  const moduleId = item.content.moduleId ?? session.chapter?.moduleId ?? null;
  if (item.itemType === 'ncert_questions' && moduleId) return <NcertList {...props} moduleId={moduleId} />;
  return <QuestionTask {...props} moduleId={moduleId} />;
}

/**
 * End of chapter questions (user, 2026-12-03: no exam attempt): the CBSE NCERT page, the questions with their
 * solutions, and "Done with these questions" to tick the task (like Done reading).
 */
function NcertList({ session, item, moduleId }: ItemProps & { moduleId: number }) {
  const after = useAfterProgress();
  const progress = useItemProgress();
  const done = item.state === 'done';
  const finish = () =>
    progress.mutate(
      { itemId: item.itemId, status: 'completed' },
      {
        onSuccess: (outcome) => after(outcome, session),
        onError: (error) => notify.error(userMessage(error, "Couldn't save your progress. Please try again.")),
      },
    );
  return (
    <ItemFrame session={session} item={item}>
      <div className="flex flex-col gap-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="text-learn-ink m-0 text-[20px] leading-7 font-semibold md:text-[22px] md:leading-[30px]">
            {LIST_ITEMS.ncert_questions.heading}
          </h1>
          <p className="text-learn-muted m-0 text-[13px] leading-5 font-medium">
            {LIST_ITEMS.ncert_questions.line}
            {session.chapter && ` · ${session.chapter.name}`}
          </p>
        </div>
        <ChapterQuestionsList moduleId={String(moduleId)} source="ncert" subjectName={session.subject.name} />
        <div className="flex items-center">
          {done ? (
            <span className="text-crash-done flex items-center gap-2 text-[16px] font-semibold">
              <DoneTick />
              Done
            </span>
          ) : (
            <button
              type="button"
              onClick={finish}
              disabled={progress.isPending}
              className={buttonClass('primary', 'lg')}
            >
              {progress.isPending ? 'Saving…' : 'Done with these questions'}
            </button>
          )}
        </div>
      </div>
      <PrevNextCards session={session} item={item} />
    </ItemFrame>
  );
}

/** Chapter PYQs (cards + attempts + Attempt as a test) and the revise sets (test start page). */
function QuestionTask(props: ItemProps & { moduleId: number | null }) {
  const { session, item, moduleId } = props;
  const set = useQuestions(String(item.itemId));
  const list = item.itemType === 'chapter_pyq' ? LIST_ITEMS.chapter_pyq : null;
  return (
    <ItemFrame session={session} item={item}>
      {set.isPending ? (
        <LoadingBlock label="Loading the questions" />
      ) : set.isError ? (
        <ErrorBlock error={set.error} onRetry={() => void set.refetch()} />
      ) : list && moduleId ? (
        <QuestionList session={session} item={item} set={set.data} moduleId={moduleId} list={list} />
      ) : (
        <QuestionTestStart session={session} item={item} set={set.data} />
      )}
      <PrevNextCards session={session} item={item} />
    </ItemFrame>
  );
}

function QuestionList({
  session,
  item,
  set,
  moduleId,
  list,
}: ItemProps & { set: QuestionSet; moduleId: number; list: (typeof LIST_ITEMS)[keyof typeof LIST_ITEMS] }) {
  const { exam } = useCrash();
  const [attemptsOpen, setAttemptsOpen] = useState(false);
  const { practice, questions } = set;
  const player = routes.testPlayer(exam.slug, 'practice', item.itemId);
  const chapter = session.chapter?.name;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="text-learn-ink m-0 text-[20px] leading-7 font-semibold md:text-[22px] md:leading-[30px]">
            {list.heading}
          </h1>
          <p className="text-learn-muted m-0 text-[13px] leading-5 font-medium">
            {list.line}
            {chapter && ` · ${chapter}`}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {practice.attempts.length > 0 && (
            <button
              type="button"
              onClick={() => setAttemptsOpen(true)}
              aria-haspopup="dialog"
              className={`${buttonClass('outline')} flex-1 md:flex-none`}
            >
              <History aria-hidden className="size-4" />
              Your attempts
            </button>
          )}
          {questions.length > 0 && (
            <Link href={player} className={`${buttonClass('primary')} flex-1 md:flex-none`}>
              {startLabel(practice)}
            </Link>
          )}
        </div>
      </div>
      <ChapterQuestionsList moduleId={String(moduleId)} source={list.source} subjectName={session.subject.name} />
      <AttemptsDrawer
        open={attemptsOpen}
        onOpenChange={setAttemptsOpen}
        subtitle={[chapter, `${questions.length} questions`].filter(Boolean).join(' · ')}
        attempts={toStartAttempts(practice).map((attempt) => ({
          attemptId: String(attempt.attemptId),
          attemptNumber: attempt.attemptNumber,
          score: `${attempt.marksObtained}/${attempt.totalMarks}`,
          date: attempt.attemptDate,
        }))}
        emptyMessage="Take these questions as a test. Your score and answers will show up here."
        reviewHref={(attemptId) => routes.testResult(exam.slug, 'practice', attemptId)}
        footer={
          questions.length > 0 ? (
            <Link href={player} className={`${buttonClass('primary')} w-full`}>
              {startLabel(practice)}
            </Link>
          ) : undefined
        }
      />
    </div>
  );
}

/** Revise sets (your Not yet / wrong ones, 10 mixed timed): the shared test start page. */
function QuestionTestStart({ session, item, set }: ItemProps & { set: QuestionSet }) {
  const { exam } = useCrash();
  const [attemptsOpen, setAttemptsOpen] = useState(false);
  const { questions, counts, timedMinutes, practice } = set;
  const ncert = isNcertItem(item.itemType);
  return (
    <TestStartCard
      eyebrow={`${session.subject.name} · ${itemShortName(item, session.items)}`}
      title={item.title}
      line={countsLine(counts, ncert)}
      rules={[
        ...PLAYER_RULES,
        'Every answer is checked with marks and feedback. Half the marks or more counts as Got it; the rest go to your Not yet list.',
      ]}
      stats={[
        { label: 'Questions', value: String(questions.length) },
        { label: 'Time', value: timedMinutes ? `${timedMinutes} min` : 'No limit' },
      ]}
      start={
        questions.length === 0
          ? null
          : {
              href: routes.testPlayer(exam.slug, 'practice', item.itemId),
              label: startLabel(practice).replace('Attempt as a test', 'Start the test'),
            }
      }
      attempts={toStartAttempts(practice)}
      reviewHref={(attemptId) => routes.testResult(exam.slug, 'practice', attemptId)}
      attemptsOpen={attemptsOpen}
      onAttemptsOpenChange={setAttemptsOpen}
      empty={
        <p className="m-0">
          {item.itemType === 'ncert_not_yet' || item.itemType === 'pyq_wrong'
            ? 'Nothing to revise here: you got every one.'
            : 'These questions will be ready very soon.'}
        </p>
      }
    />
  );
}
