'use client';

import { cx } from '@prepzy/design-system';
import { ChevronRight, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { routes } from '@/shared/config/routes';
import type { SessionCard } from '../api';
import { dayAndDate } from '../format';
import { useCatchUp, useChapterTests, useCrash } from '../hooks';
import { buttonClass, Card, Chip, ErrorBlock, Eyebrow, LoadingBlock, Padlock, SerifTitle, SubjectIcon } from './kit';
import { continueHref, sessionOnDayHref } from './links';
import { StreakBars } from './shell';
import { MarksCard, PlanCard, PlanProgress, RecentTestsCard } from './today-screen';

function PageHeader({ eyebrow, title, intro }: { eyebrow?: string; title: string; intro?: string }) {
  return (
    <header className="flex flex-col gap-1.5">
      {eyebrow && <Eyebrow className="text-[15px]">{eyebrow}</Eyebrow>}
      <SerifTitle as="h1" className="text-[32px] leading-[1.15] md:text-[44px]">
        {title}
      </SerifTitle>
      {intro && <p className="text-crash-muted m-0 max-w-[760px] text-[16px] leading-6 md:text-[17px]">{intro}</p>}
    </header>
  );
}

/** How many catch-up rows phones show before "+ N more". */
const PHONE_ROWS = 6;

/**
 * Catch up (design 2026-12-01). Desktop: plan eyebrow, "Catch up", "8 sessions · open till Sun 7 Feb", the plan's
 * progress; "Missed this week" (newest first) and "Earlier" cards of subject · Day n rows with Start (the first one
 * filled); the plan card on the right. Phones: a sheet "Catch up · 8 sessions" with ✕, six rows, "+ 2 more" and
 * "Start {subject}" at the bottom.
 */
export function CatchUpScreen() {
  const { exam, today } = useCrash();
  const list = useCatchUp();
  const [showAll, setShowAll] = useState(false);
  if (list.isPending) return <LoadingBlock label="Loading catch up" />;
  if (list.isError) return <ErrorBlock error={list.error} onRetry={() => void list.refetch()} />;
  const { groups, count } = list.data;
  const { plan } = today;
  const weekStart = today.week.startDate;
  const sessions = groups.flatMap((group) => group.sessions);
  const thisWeek = sessions
    .filter((s) => weekStart && s.planDate >= weekStart)
    .sort((a, b) => b.dayNumber - a.dayNumber || a.sortOrder - b.sortOrder);
  const earlier = sessions.filter((s) => !thisWeek.includes(s));
  const ordered = [...thisWeek, ...earlier];
  const first = ordered[0];
  const countLabel = `${count} ${count === 1 ? 'session' : 'sessions'}`;
  const phoneRows = showAll ? ordered : ordered.slice(0, PHONE_ROWS);
  const allCaughtUp = (
    <p className="text-crash-ink m-0 p-5 text-[17px]">
      You&apos;re all caught up. Past days stay open in the full plan.
    </p>
  );

  return (
    <>
      {/* Desktop and tablets */}
      <div className="hidden flex-col gap-6 md:flex">
        <header className="flex flex-row items-end justify-between gap-10">
          <div className="flex min-w-0 flex-col gap-1">
            <Eyebrow className="text-[15px]">{[plan.brand, plan.title].filter(Boolean).join(' · ')}</Eyebrow>
            <SerifTitle as="h1" className="text-[44px] leading-[1.15]">
              Catch up
            </SerifTitle>
            <p className="text-crash-muted m-0 text-[17px]">
              {countLabel}
              {count > 0 && plan.endDate ? ` · open till ${dayAndDate(plan.endDate)}` : ''}
            </p>
          </div>
          <PlanProgress />
        </header>
        <div className="flex items-start gap-6 lg:gap-8">
          <div className="flex min-w-0 flex-1 flex-col gap-5">
            {count === 0 ? (
              <Card>{allCaughtUp}</Card>
            ) : (
              <>
                {thisWeek.length > 0 && (
                  <CatchUpCard title="Missed this week" sessions={thisWeek} first={first} tone="catch" />
                )}
                {earlier.length > 0 && <CatchUpCard title="Earlier" sessions={earlier} first={first} tone="muted" />}
              </>
            )}
          </div>
          <aside className="hidden w-[360px] shrink-0 flex-col gap-5 lg:flex">
            <PlanCard />
          </aside>
        </div>
        <div className="lg:hidden">
          <PlanCard />
        </div>
      </div>

      {/* Phones: the catch-up sheet */}
      <section
        aria-labelledby="catch-up-sheet-title"
        className="bg-surface -mx-4 -mt-5 flex min-h-[calc(100dvh-70px)] flex-col rounded-t-[24px] px-4 pt-2.5 pb-[110px] md:hidden"
      >
        <div className="flex justify-center" aria-hidden>
          <span className="bg-crash-line h-1 w-9 rounded-full" />
        </div>
        <div className="flex items-center justify-between gap-3 pt-3 pb-2">
          <SerifTitle as="h1" id="catch-up-sheet-title" className="text-[22px] leading-tight">
            Catch up · {countLabel}
          </SerifTitle>
          <Link
            href={routes.dashboard(exam.slug)}
            aria-label="Close"
            className="border-crash-line text-crash-ink flex size-11 shrink-0 items-center justify-center rounded-full border"
          >
            <X aria-hidden className="size-5" />
          </Link>
        </div>
        {count === 0 ? (
          allCaughtUp
        ) : (
          <>
            <ul className="m-0 flex list-none flex-col p-0">
              {phoneRows.map((session) => (
                <li key={session.sessionId} className="border-crash-line border-b last:border-b-0">
                  <Link href={continueHref(exam, session)} className="flex items-center gap-3 py-3">
                    <SubjectIcon
                      subject={session.subject}
                      size="sm"
                      tone={thisWeek.includes(session) ? 'catch' : 'muted'}
                    />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-crash-ink truncate text-[16px] font-semibold">{session.subject.name}</span>
                      <span className="text-crash-muted text-[14px]">Day {session.dayNumber}</span>
                    </span>
                    <ChevronRight aria-hidden className="text-crash-muted size-5 shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
            {!showAll && ordered.length > PHONE_ROWS && (
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="text-brand self-start py-3 text-[15px] font-semibold"
              >
                + {ordered.length - PHONE_ROWS} more
              </button>
            )}
          </>
        )}
        {/* The page's own bar (the tab bar is hidden here): Start the first session, else back to Today. */}
        <div className="bg-surface border-crash-line fixed inset-x-0 bottom-0 z-[45] border-t px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          {first ? (
            <Link href={continueHref(exam, first)} className={buttonClass('primary', 'lg') + ' w-full'}>
              Start {first.subject.name}
            </Link>
          ) : (
            <Link href={routes.dashboard(exam.slug)} className={buttonClass('outline', 'lg') + ' w-full'}>
              Back to today
            </Link>
          )}
        </div>
      </section>
    </>
  );
}

/** A catch-up card ("Missed this week" / "Earlier"): subject · Day n rows; Start (the very first one filled). */
function CatchUpCard({
  title,
  sessions,
  first,
  tone,
}: {
  title: string;
  sessions: SessionCard[];
  first: SessionCard | undefined;
  tone: 'catch' | 'muted';
}) {
  const { exam } = useCrash();
  return (
    <Card className="flex flex-col px-6 pt-5 pb-2" aria-label={title}>
      <div className="border-crash-line flex items-baseline justify-between gap-3 border-b pb-4">
        <h2 className="font-crash-serif text-crash-ink m-0 text-[20px] font-semibold">{title}</h2>
        <span className="text-crash-muted text-[14px]">
          {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'}
        </span>
      </div>
      <ul className="m-0 flex list-none flex-col p-0">
        {sessions.map((session) => {
          const started = session.itemsDone > 0;
          return (
            <li key={session.sessionId} className="border-crash-line border-b last:border-b-0">
              <div className="flex items-center gap-4 py-3.5">
                <Link href={sessionOnDayHref(exam, session)} className="flex min-w-0 flex-1 items-center gap-4">
                  <SubjectIcon subject={session.subject} size="sm" tone={tone} />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-crash-ink truncate text-[16px] font-semibold">{session.subject.name}</span>
                    <span className="text-crash-muted text-[14px]">Day {session.dayNumber}</span>
                  </span>
                </Link>
                <Link
                  href={continueHref(exam, session)}
                  aria-label={`${started ? 'Continue' : 'Start'} ${session.subject.name}, Day ${session.dayNumber}`}
                  className={cx(buttonClass(session === first ? 'primary' : 'outline'), 'min-w-[104px] shrink-0')}
                >
                  {started ? 'Continue' : 'Start'}
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Every chapter test of the plan by day, with scores; filter by subject. */
export function ChapterTestsScreen() {
  const { exam } = useCrash();
  const tests = useChapterTests();
  const [subject, setSubject] = useState<number | null>(null);
  if (tests.isPending) return <LoadingBlock label="Loading chapter tests" />;
  if (tests.isError) return <ErrorBlock error={tests.error} onRetry={() => void tests.refetch()} />;
  const subjects = [...new Map(tests.data.tests.map((t) => [t.subject.subjectId, t.subject])).values()];
  const shown = tests.data.tests.filter((t) => subject === null || t.subject.subjectId === subject);
  return (
    <div className="flex max-w-[960px] flex-col gap-5">
      <PageHeader
        eyebrow={`${tests.data.taken} taken · ${tests.data.tests.length} in the plan`}
        title="Chapter tests"
        intro="One per chapter, in its Board questions step. Take it that day or any day before the chapter is revised."
      />
      {subjects.length > 1 && (
        <div role="group" aria-label="Subject" className="flex flex-wrap gap-2">
          {[{ subjectId: null, name: 'All' }, ...subjects].map((s) => (
            <button
              key={s.subjectId ?? 'all'}
              type="button"
              aria-pressed={subject === s.subjectId}
              onClick={() => setSubject(s.subjectId)}
              className={cx(
                'rounded-full border px-4 py-1.5 text-[14px] font-medium',
                subject === s.subjectId
                  ? 'border-brand bg-brand text-on-brand'
                  : 'border-crash-line bg-surface text-crash-ink',
              )}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
      <Card className="px-4 md:px-7">
        {shown.length === 0 ? (
          <p className="text-crash-muted m-0 py-5">No chapter tests yet.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {shown.map((test) => (
              <li key={test.itemId} className="border-crash-line flex items-center gap-3 border-b py-4 last:border-b-0">
                <SubjectIcon subject={test.subject} size="sm" tone={test.state === 'done' ? 'done' : 'muted'} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-crash-ink text-[16px] font-semibold">{test.chapterName}</span>
                  <span className="text-crash-muted text-[13px]">
                    {test.subject.name} · Day {test.dayNumber}
                    {test.openUntilDay && !test.result ? ` · open till Day ${test.openUntilDay}` : ''}
                  </span>
                </span>
                {test.result ? (
                  <Link
                    href={routes.testResult(exam.slug, 'quiz', test.result.attemptId)}
                    className="shrink-0"
                    aria-label={`${test.chapterName}: ${test.result.marksObtained} of ${test.result.totalMarks}`}
                  >
                    <span className="text-crash-ink text-[18px] font-semibold">{test.result.marksObtained}</span>
                    <span className="text-crash-muted text-[13px]"> /{test.result.totalMarks}</span>
                  </Link>
                ) : test.locked ? (
                  <span className="flex shrink-0 items-center gap-2">
                    <Chip>Day {test.dayNumber}</Chip>
                    <Padlock />
                  </span>
                ) : (
                  <Link
                    href={routes.crashItem(exam.slug, test.sessionId, test.itemId)}
                    className={buttonClass('outline') + ' shrink-0'}
                  >
                    Start
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

/** Stats (the phone bar's last tab): marks, streak, sessions, tests, catch up, the plan. */
export function ProgressScreen() {
  const { exam, today } = useCrash();
  return (
    <div className="flex max-w-[960px] flex-col gap-5">
      <PageHeader eyebrow={`Day ${today.plan.dayNumber} of ${today.plan.totalDays}`} title="Your progress" />
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <MarksCard />
        <Card className="flex flex-col gap-2 p-4 md:p-6" aria-label="Weekly streak">
          <div className="flex items-baseline justify-between">
            <h2 className="text-crash-ink m-0 text-[16px] font-medium">Weekly streak</h2>
            <span className="text-crash-muted text-[14px]">{today.streak.daysThisWeek} of 7 days</span>
          </div>
          <StreakBars streak={today.streak} />
          <p className="text-crash-muted m-0 mt-2 text-[15px]">
            <span className="text-crash-ink font-semibold">{today.streak.daysInARow}</span>{' '}
            {today.streak.daysInARow === 1 ? 'day' : 'days'} in a row ·{' '}
            <span className="text-crash-ink font-semibold">{today.sessionsDoneTotal}</span> sessions done
          </p>
        </Card>
        <RecentTestsCard seeAll />
        <div className="flex flex-col gap-5">
          {today.catchUp.count > 0 && (
            <Link
              href={routes.crashCatchUp(exam.slug)}
              className="bg-crash-catch-card border-crash-catch-line flex items-center justify-between gap-3 rounded-lg border p-5"
            >
              <span className="text-crash-ink text-[17px] font-semibold">
                {today.catchUp.count} sessions to catch up
              </span>
              <ChevronRight aria-hidden className="text-crash-muted size-5" />
            </Link>
          )}
          <PlanCard />
        </div>
      </div>
    </div>
  );
}
