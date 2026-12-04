'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect } from 'react';
import { routes } from '@/shared/config/routes';
import { lockedDayOf, type Item, type ProgressOutcome, type SessionDetail } from '../api';
import { itemAction, sessionDetail, sessionKicker, stepLabel, videoNumber } from '../format';
import { useCrash, useSession } from '../hooks';
import { ItemRow, TodayBar } from './chapter-screen';
import { BackLink, buttonClass, Card, ErrorBlock, Eyebrow, LoadingBlock, SerifTitle } from './kit';
import { sessionHref } from './links';
import { LockedDay } from './locked-day';

/**
 * Where "up one level" is from a task (design 2026-12-01): the subject page ("‹ Science", the session's chapter page);
 * a paper (no session page: it opens straight on "Before you start", user 2026-12-03) goes back to Today; subject
 * revision (no chapter) to its session page.
 */
export function sessionBack(
  exam: string,
  session: Pick<SessionDetail, 'chapter' | 'sessionId' | 'title' | 'step'> & {
    subject: Pick<SessionDetail['subject'], 'name'>;
  },
) {
  if (session.chapter)
    return { href: routes.crashChapter(exam, session.chapter.planChapterId), label: session.subject.name };
  if (session.step === 'paper') return { href: routes.dashboard(exam), label: 'Today' };
  return { href: routes.crashSession(exam, session.sessionId), label: session.subject.name };
}

/** The task a paper session opens on: its first paper not done yet, else its first. */
function paperItem(session: SessionDetail): Item | null {
  if (session.step !== 'paper') return null;
  const open = session.items.filter((item) => !item.locked);
  return open.find((item) => item.state !== 'done') ?? open[0] ?? null;
}

/** Short name of a task for the phone bar and the "done" banner: "Summary video", "Video 2", "Summary notes", … */
export function itemShortName(
  item: Pick<Item, 'itemId' | 'itemType' | 'title'>,
  items: Pick<Item, 'itemId' | 'itemType'>[],
): string {
  switch (item.itemType) {
    case 'summary_video':
      return 'Summary video';
    case 'lecture_video':
      return `Video ${videoNumber(items, item.itemId)}`;
    case 'chapter_notes':
      return 'Summary notes';
    case 'notes_recap':
      return 'Notes recap';
    case 'ncert_questions':
      return 'NCERT questions';
    case 'chapter_test':
      return 'Mock exam';
    case 'chapter_pyq':
      return 'Chapter PYQs';
    case 'mock_paper':
    case 'pyq_paper':
      return 'Paper';
    default:
      return 'Questions';
  }
}

/**
 * After a task is done: the day's "Day n done" screen when the day is finished, the session's "{Subject} done" screen
 * when the session is, else the next task of the session.
 */
export function useAfterProgress() {
  const router = useRouter();
  const { exam } = useCrash();
  return useCallback(
    (
      outcome: Pick<ProgressOutcome, 'sessionDone' | 'dayDone' | 'next'>,
      session: Pick<SessionDetail, 'sessionId' | 'dayNumber' | 'chapter' | 'title' | 'subject' | 'step'>,
    ) => {
      if (outcome.dayDone) router.push(routes.crashDayDone(exam.slug, session.dayNumber));
      else if (outcome.sessionDone) router.push(routes.crashSessionDone(exam.slug, session.sessionId));
      else if (outcome.next) router.push(routes.crashItem(exam.slug, session.sessionId, outcome.next.itemId));
      else router.push(sessionBack(exam.slug, session).href);
    },
    [exam.slug, router],
  );
}

/** A session's tasks (papers and subject revision have no chapter page; lists open sessions here too). */
export function SessionScreen({ sessionId }: { sessionId: string }) {
  const { exam } = useCrash();
  const router = useRouter();
  const session = useSession(sessionId);
  // A paper session has no page of its own: it opens on the paper's "Before you start" (user, 2026-12-03).
  const paper = session.data ? paperItem(session.data) : null;
  useEffect(() => {
    if (paper) router.replace(routes.crashItem(exam.slug, sessionId, paper.itemId));
  }, [exam.slug, paper, router, sessionId]);
  if (session.isPending || paper) return <LoadingBlock label="Loading the session" />;
  if (session.isError) {
    const locked = lockedDayOf(session.error);
    if (locked) return <LockedDay day={locked} />;
    return <ErrorBlock error={session.error} onRetry={() => void session.refetch()} />;
  }
  const data = session.data;
  const next = data.items.find((item) => !item.locked && item.state !== 'done');
  return (
    <div className="flex max-w-[880px] flex-col gap-5 pb-[150px] md:pb-0">
      <BackLink
        href={
          data.state === 'today' || data.state === 'in_progress'
            ? routes.dashboard(exam.slug)
            : routes.crashPlan(exam.slug)
        }
      >
        {data.state === 'today' || data.state === 'in_progress' ? `Day ${data.dayNumber}` : 'Full calendar'}
      </BackLink>
      <header className="flex flex-col gap-1.5">
        <Eyebrow className="text-[15px]">
          {sessionKicker(data)} · Day {data.dayNumber}
        </Eyebrow>
        <SerifTitle as="h1" className="text-[30px] leading-[1.15] md:text-[40px]">
          {data.title}
        </SerifTitle>
        <p className="text-crash-muted m-0 text-[16px]">{sessionDetail(data)}</p>
      </header>
      {data.chapter && (
        <Link
          href={sessionHref(exam, data)}
          className="text-brand text-[15px] font-semibold underline underline-offset-2"
        >
          See every step of {data.chapter.name}
        </Link>
      )}
      <Card className="px-4 md:px-7" aria-label={stepLabel(data.step)}>
        <ul className="m-0 flex list-none flex-col p-0">
          {data.items.map((item) => (
            <li key={item.itemId} className="border-crash-line border-b last:border-b-0">
              <ItemRow item={item} items={data.items} />
            </li>
          ))}
        </ul>
      </Card>
      {next && (
        <Link
          href={routes.crashItem(exam.slug, data.sessionId, next.itemId)}
          className={buttonClass('primary', 'lg') + ' hidden self-start md:inline-flex'}
        >
          {itemAction(next, data.items)}
        </Link>
      )}
      <div className="bg-surface border-crash-line fixed inset-x-0 bottom-0 z-[45] flex flex-col gap-2 border-t px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] md:hidden">
        {next && (
          <Link
            href={routes.crashItem(exam.slug, data.sessionId, next.itemId)}
            className={buttonClass('primary', 'lg') + ' w-full'}
          >
            {itemAction(next, data.items)}
          </Link>
        )}
        <SessionTodayBar session={data} />
      </div>
    </div>
  );
}

/** "‹ Maths · Today 2 of 3 · Social Science ›" for a session of today. */
export function SessionTodayBar({ session }: { session: SessionDetail }) {
  const { exam } = useCrash();
  const bar = session.todayBar;
  if (!bar) return null;
  return (
    <TodayBar
      label={`Today ${bar.index} of ${bar.total}`}
      prev={bar.prev ? { href: routes.crashSession(exam.slug, bar.prev.sessionId), label: bar.prev.subjectName } : null}
      next={bar.next ? { href: routes.crashSession(exam.slug, bar.next.sessionId), label: bar.next.subjectName } : null}
    />
  );
}
