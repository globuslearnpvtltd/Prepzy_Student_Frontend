'use client';

import { cx } from '@prepzy/design-system';
import Link from 'next/link';
import { routes } from '@/shared/config/routes';
import { duration } from '../format';
import { useCrash, useSession } from '../hooks';
import { buttonClass, Card, ErrorBlock, LoadingBlock, SerifTitle, StudentArt } from './kit';
import { continueHref, sessionHref } from './links';
import { TomorrowCard } from './today-screen';

/**
 * "Science done for today" (design 2026-12-01): "Science done. 2 of 3 subjects done today.", the next subject with
 * "Start Social Science" (its subject page) and "Back to Day 20".
 */
export function SessionDoneScreen({ sessionId }: { sessionId: string }) {
  const { exam, today } = useCrash();
  const session = useSession(sessionId);
  if (session.isPending) return <LoadingBlock label="Loading" />;
  if (session.isError) return <ErrorBlock error={session.error} onRetry={() => void session.refetch()} />;
  const data = session.data;
  const isToday = data.dayNumber === today.plan.dayNumber;
  const sessions = today.todaySessions;
  const next = isToday ? sessions.find((s) => s.sessionId !== data.sessionId && s.state !== 'done') : undefined;
  return (
    <SubjectDonePanel
      subjectName={data.subject.name}
      today={
        isToday
          ? {
              done: sessions.filter((s) => s.state === 'done' || s.sessionId === data.sessionId).length,
              total: sessions.length,
            }
          : null
      }
      next={next ? { name: next.subject.name, href: sessionHref(exam, next) } : null}
    />
  );
}

/**
 * The "{Subject} done for today" block: art, title, "2 of 3 subjects done today.", the next subject's card (else a
 * catch-up session) and "Back to Day n". The done screen and the subject page (once its session is done) share it.
 */
export function SubjectDonePanel({
  subjectName,
  today: count,
  next,
  headingLevel = 'h1',
  className,
}: {
  subjectName: string;
  /** Today's subjects done / total; null when the session isn't today's. */
  today: { done: number; total: number } | null;
  next: { name: string; href: string } | null;
  headingLevel?: 'h1' | 'h2';
  className?: string;
}) {
  const { exam, today } = useCrash();
  const firstCatchUp = today.catchUp.top[0];
  return (
    <section
      aria-label={`${subjectName} done`}
      className={cx('mx-auto flex w-full max-w-[560px] flex-col items-center gap-5 pt-2 text-center', className)}
    >
      <StudentArt />
      <SerifTitle as={headingLevel} className="text-[32px] leading-[1.15] md:text-[40px]">
        {count ? `${subjectName} done for today` : `${subjectName} session done`}
      </SerifTitle>
      <p className="text-crash-muted m-0 text-[17px] leading-7">
        {subjectName} done.
        {count && ` ${count.done} of ${count.total} subjects done today.`}
      </p>
      {next ? (
        <Card className="flex w-full flex-col items-stretch gap-1 p-5 text-left md:p-6">
          <p className="text-crash-muted m-0 text-[15px] font-medium">Next session</p>
          <p className="text-crash-ink m-0 text-[19px] font-semibold">{next.name}</p>
          <Link href={next.href} className={buttonClass('primary', 'lg') + ' mt-3 w-full'}>
            Start {next.name}
          </Link>
        </Card>
      ) : (
        firstCatchUp && (
          <Link href={continueHref(exam, firstCatchUp)} className={buttonClass('primary', 'lg') + ' w-full'}>
            Cover a catch-up session
          </Link>
        )
      )}
      <Link href={routes.dashboard(exam.slug)} className="text-brand text-[17px] font-semibold">
        Back to Day {today.plan.dayNumber}
      </Link>
    </section>
  );
}

/** "Day 20 done" (Figma 06): streak, marks covered, catch-up count, tomorrow, cover a catch-up session. */
export function DayDoneScreen({ dayNumber }: { dayNumber: string }) {
  const { exam, today } = useCrash();
  const sessions = today.todaySessions;
  const isToday = Number(dayNumber) === today.plan.dayNumber;
  const firstCatchUp = today.catchUp.top[0];
  const tiles = [
    {
      value: today.streak.daysInARow,
      label: today.streak.daysInARow === 1 ? 'day in a row' : 'days in a row',
      amber: false,
    },
    { value: today.marks.covered, label: 'marks covered', amber: false },
    { value: today.catchUp.count, label: 'to catch up', amber: today.catchUp.count > 0 },
  ];
  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col items-center gap-5 pt-2 text-center">
      <StudentArt />
      <SerifTitle as="h1" className="text-[34px] leading-[1.15] md:text-[44px]">
        Day {dayNumber} done
      </SerifTitle>
      {isToday && (
        <p className="text-crash-muted m-0 text-[17px]">
          All {sessions.length} sessions{today.todayMinutes ? ` · ${duration(today.todayMinutes)}` : ''}
        </p>
      )}
      <ul className="m-0 grid w-full list-none grid-cols-3 gap-3 p-0">
        {tiles.map((tile) => (
          <li
            key={tile.label}
            className={cx(
              'flex flex-col items-center rounded-[16px] border px-2 py-4',
              tile.amber ? 'bg-crash-catch-soft border-crash-catch-soft' : 'bg-surface border-crash-line',
            )}
          >
            <span
              className={cx('text-[26px] leading-9 font-semibold', tile.amber ? 'text-crash-catch' : 'text-crash-ink')}
            >
              {tile.value}
            </span>
            <span className={cx('text-[14px] font-medium', tile.amber ? 'text-crash-catch' : 'text-crash-muted')}>
              {tile.label}
            </span>
          </li>
        ))}
      </ul>
      <div className="w-full text-left">
        <TomorrowCard withSessions />
      </div>
      {firstCatchUp && (
        <Link href={continueHref(exam, firstCatchUp)} className={buttonClass('primary', 'lg') + ' w-full'}>
          Cover a catch-up session
        </Link>
      )}
      <Link href={routes.dashboard(exam.slug)} className="text-brand text-[17px] font-semibold">
        Back to home
      </Link>
    </div>
  );
}
