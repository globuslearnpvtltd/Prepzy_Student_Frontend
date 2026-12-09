'use client';

import { cx } from '@prepzy/design-system';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import { lockedDayOf, type ChapterDetail, type ChapterStep, type Item, type TodayBarSession } from '../api';
import { isTestItem, itemAction, stepLabel } from '../format';
import { useChapter, useCrash, useDay } from '../hooks';
import { SubjectDonePanel } from './done-screens';
import { LockedDay } from './locked-day';
import {
  BackLink,
  buttonClass,
  Card,
  Chip,
  DoneTick,
  ErrorBlock,
  ItemIcon,
  LoadingBlock,
  Padlock,
  SerifTitle,
  SubjectIcon,
} from './kit';

/**
 * The day the page shows: today, or a past day it was opened for (`?day=`, from the full calendar, the day panel or
 * catch up; user, 2026-12-07). Future days are locked, so `?day=` of today or later means today.
 */
interface ShownDay {
  dayNumber: number;
  isToday: boolean;
  /** That day's subjects (sessions), for the right column and the phone bar. */
  sessions: TodayBarSession[];
}

/** Chapter page (Figma 08–11): the chapter's four steps over several days, the day's other subjects, its tests. */
export function ChapterScreen({ planChapterId }: { planChapterId: string }) {
  const chapter = useChapter(planChapterId);
  const asked = Number(useSearchParams().get('day'));
  const todayNumber = chapter.data?.today.dayNumber ?? 0;
  const pastDay = Number.isInteger(asked) && asked > 0 && asked < todayNumber ? asked : null;
  const day = useDay(pastDay);
  if (chapter.isPending || (pastDay !== null && day.isPending)) return <LoadingBlock label="Loading the chapter" />;
  if (chapter.isError) {
    const locked = lockedDayOf(chapter.error);
    if (locked) return <LockedDay day={locked} />;
    return <ErrorBlock error={chapter.error} onRetry={() => void chapter.refetch()} />;
  }
  const shownDay: ShownDay =
    pastDay !== null && day.data
      ? {
          dayNumber: pastDay,
          isToday: false,
          sessions: day.data.sessions.map((session) => ({
            sessionId: session.sessionId,
            subject: session.subject,
            step: session.step,
            title: session.title,
            chapterId: session.chapter?.planChapterId ?? null,
            state: session.state,
          })),
        }
      : { dayNumber: chapter.data.today.dayNumber, isToday: true, sessions: chapter.data.today.sessions };
  return <ChapterView data={chapter.data} day={shownDay} />;
}

function ChapterView({ data, day }: { data: ChapterDetail; day: ShownDay }) {
  const { exam } = useCrash();
  const { chapter: info } = data;
  const allItems = data.steps.flatMap((step) => step.items);
  const shown = stepsToShow(data, day);
  const nextItem = (
    day.isToday
      ? (data.steps.find((step) => step.state === 'today' || step.state === 'in_progress') ??
        data.steps.find((s) => !s.locked && s.state !== 'done'))
      : shown[0]
  )?.items.find((item) => !item.locked && item.state !== 'done');
  const nextSubject = nextDaySession(data, day);
  const done = day.isToday ? subjectDoneToday(data, exam.slug) : null;
  const back = day.isToday
    ? { href: routes.dashboard(exam.slug), label: `Day ${day.dayNumber}` }
    : { href: `${routes.crashPlan(exam.slug)}?day=${day.dayNumber}`, label: `Day ${day.dayNumber}` };

  return (
    <div className="flex flex-col gap-6 pb-[150px] md:pb-0 xl:flex-row xl:items-start xl:gap-8">
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        <BackLink href={back.href}>{back.label}</BackLink>
        {/* Titled by the subject (design 2026-12-01); the chapter shows in each task's name. */}
        <SerifTitle as="h1" className="text-[32px] leading-[1.15] md:text-[40px]">
          {info.subject.name}
        </SerifTitle>
        {/* Today's session of this subject is finished: the "Science done for today" block (design 2026-12-01). */}
        {done && (
          <SubjectDonePanel
            subjectName={info.subject.name}
            today={done.today}
            next={done.next}
            headingLevel="h2"
            className="bg-surface border-crash-line shadow-crash-card max-w-none rounded-lg border px-4 pt-6 pb-6 md:px-8"
          />
        )}
        <ol className="m-0 flex list-none flex-col gap-4 p-0">
          {shown.map((step) => (
            <li key={step.step}>
              <StepCard
                step={step}
                chapterLocked={info.locked}
                items={allItems}
                testOpenUntil={data.testOpenUntilDay}
              />
            </li>
          ))}
        </ol>
      </div>

      <aside className="hidden w-[400px] shrink-0 flex-col gap-5 xl:flex">
        <DayList data={data} day={day} />
      </aside>

      <div className="bg-surface border-crash-line fixed inset-x-0 bottom-0 z-[45] flex flex-col gap-2 border-t px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] md:hidden">
        {nextItem ? (
          <Link
            href={routes.crashItem(exam.slug, nextItem.sessionId, nextItem.itemId)}
            className={buttonClass('primary', 'lg') + ' w-full'}
          >
            {itemAction(nextItem, allItems)}
            {nextItem.subtitle && /left/.test(nextItem.subtitle) ? ` · ${nextItem.subtitle.split(' · ').pop()}` : ''}
          </Link>
        ) : (
          nextSubject &&
          !done && (
            <Link href={dayBarHref(exam.slug, nextSubject, day)} className={buttonClass('primary', 'lg') + ' w-full'}>
              Next: {nextSubject.subject.name}
            </Link>
          )
        )}
        <ChapterDayBar data={data} day={day} />
      </div>
    </div>
  );
}

/**
 * Only the day's work (user, 2026-12-05): the steps with a session that day, each with just that day's tasks. The
 * day is today, or the past day the page was opened for (`?day=`, user 2026-12-07). Opened without a session that
 * day (catch up from an older link), the step that is open and not done yet; when every step is done, all of them.
 */
function stepsToShow(data: ChapterDetail, day: ShownDay): ChapterStep[] {
  const dayIds = new Set(day.sessions.map((session) => session.sessionId));
  const onDay = data.steps
    .map((step) => ({ ...step, items: step.items.filter((item) => dayIds.has(item.sessionId)) }))
    .filter((step) => step.items.length > 0);
  if (onDay.length > 0) return onDay;
  const open = data.steps.find((step) => !step.locked && step.state !== 'done');
  return open ? [open] : data.steps;
}

function stepChip(step: ChapterStep): { tone: 'brand' | 'grey'; label: string } | null {
  if (step.state === 'today' || step.state === 'in_progress') return { tone: 'brand', label: 'Today' };
  if (step.state === 'done') return null;
  const day = step.dayNumbers[0];
  if (!day) return null;
  return { tone: 'grey', label: step.locked && step.step === 'revise' ? `Opens Day ${day}` : `Day ${day}` };
}

function StepCard({
  step,
  chapterLocked,
  items,
  testOpenUntil,
}: {
  step: ChapterStep;
  chapterLocked: boolean;
  items: Item[];
  testOpenUntil: number | null;
}) {
  const isToday = step.state === 'today' || step.state === 'in_progress';
  const done = step.state === 'done';
  // Phones fold done and later steps ("4 items · all done"); desktop shows every step's items (the designs).
  const [open, setOpen] = useState(false);
  const chip = stepChip(step);
  const count = done ? 'All done' : `${step.items.length} ${step.items.length === 1 ? 'item' : 'items'}`;
  return (
    <Card
      className={cx('flex flex-col px-4 py-4 md:px-7 md:py-6', isToday && 'border-brand border-2')}
      aria-label={`${step.number}. ${stepLabel(step.step)}`}
    >
      <div className="flex items-start gap-3 md:gap-4">
        <StepBadge step={step} />
        <div className="flex min-w-0 flex-1 flex-col">
          <h2
            className={cx(
              'm-0 text-[19px] leading-7 font-semibold md:text-[20px]',
              done || isToday ? 'text-crash-ink' : 'text-crash-muted',
            )}
          >
            {stepLabel(step.step)}
          </h2>
          <p className="text-crash-muted m-0 text-[15px]">{daysLabel(step.dayNumbers)}</p>
        </div>
        {chapterLocked ? <Padlock className="mt-1" /> : chip && <Chip tone={chip.tone}>{chip.label}</Chip>}
      </div>
      {!chapterLocked && step.items.length > 0 && (
        <>
          {!isToday && (
            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-expanded={open}
              className="text-crash-muted mt-2 flex items-center justify-between pl-12 text-left text-[15px] md:hidden"
            >
              {count}
              <ChevronDown aria-hidden className={cx('size-5 transition-transform', open && 'rotate-180')} />
            </button>
          )}
          <ul
            className={cx(
              'border-crash-line m-0 mt-3 list-none flex-col border-t p-0',
              isToday || open ? 'flex' : 'hidden md:flex',
            )}
          >
            {step.items.map((item) => (
              <li key={item.itemId} className="border-crash-line border-b last:border-b-0">
                <ItemRow item={item} items={items} testOpenUntil={testOpenUntil} />
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function StepBadge({ step }: { step: ChapterStep }) {
  if (step.state === 'done') return <DoneTick className="mt-0.5 size-8" label="Step done" />;
  const isToday = step.state === 'today' || step.state === 'in_progress';
  return (
    <span
      aria-hidden
      className={cx(
        'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full text-[14px] font-semibold',
        isToday ? 'bg-brand text-on-brand' : 'border-crash-future text-crash-muted border-[1.5px]',
      )}
    >
      {step.number}
    </span>
  );
}

/** A task of a step: video, notes, questions, test. Done → tick; locked → padlock; a test → Start test (or its score). */
export function ItemRow({ item, items, testOpenUntil }: { item: Item; items: Item[]; testOpenUntil?: number | null }) {
  const exam = useExam();
  const href = routes.crashItem(exam.slug, item.sessionId, item.itemId);
  const done = item.state === 'done';
  const current = item.state === 'in_progress';
  const body = (
    <>
      <ItemIcon type={item.itemType} className={current ? 'text-brand' : 'text-crash-muted'} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          className={cx(
            'text-[16px] leading-6 md:text-[17px]',
            item.locked ? 'text-crash-muted' : 'text-crash-ink',
            current && 'font-semibold',
          )}
        >
          {item.title}
        </span>
        {item.subtitle && (
          <span className={cx('text-[14px] font-medium', current ? 'text-brand' : 'text-crash-muted')}>
            {item.subtitle}
          </span>
        )}
      </span>
    </>
  );
  if (item.locked) {
    return (
      <div className="flex items-center gap-4 py-4" aria-label={`${item.title}, locked`}>
        {body}
        <Padlock />
      </div>
    );
  }
  if (isTestItem(item.itemType) && !done) {
    return (
      <div className="flex items-center gap-4 py-4">
        {body}
        <Link
          href={href}
          className={buttonClass('primary') + ' shrink-0'}
          aria-label={`${itemAction(item, items)}: ${item.title}`}
        >
          {itemAction(item, items)}
        </Link>
        {testOpenUntil ? <span className="sr-only">Open until Day {testOpenUntil}</span> : null}
      </div>
    );
  }
  return (
    <Link href={href} className="flex items-center gap-4 py-4">
      {body}
      {done ? (
        item.result ? (
          <span className="text-crash-ink shrink-0 text-[16px] font-semibold">
            {item.result.marksObtained}
            <span className="text-crash-muted text-[13px] font-normal"> /{item.result.totalMarks}</span>
          </span>
        ) : (
          <DoneTick />
        )
      ) : (
        <ChevronRight aria-hidden className="text-crash-muted size-5 shrink-0" />
      )}
    </Link>
  );
}

/**
 * Desktop right column (design 2026-12-01): the day's subjects ("Today", or "Day 8" for a past day); this one
 * "You are here", the one after it "Next".
 */
function DayList({ data, day }: { data: ChapterDetail; day: ShownDay }) {
  const { exam } = useCrash();
  const sessions = day.sessions;
  if (sessions.length === 0) return null;
  const hereIndex = sessions.findIndex((s) => s.chapterId === data.chapter.planChapterId);
  const title = day.isToday ? 'Today' : `Day ${day.dayNumber}`;
  return (
    <Card className="flex flex-col gap-2 p-5" aria-label={title}>
      <h2 className="text-crash-ink m-0 text-[17px] font-semibold">{title}</h2>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {sessions.map((session, index) => {
          const here = index === hereIndex;
          const next = hereIndex >= 0 && index === hereIndex + 1;
          return (
            <li key={session.sessionId}>
              <Link
                href={dayBarHref(exam.slug, session, day)}
                aria-current={here ? 'page' : undefined}
                className={cx(
                  'flex items-center gap-3 rounded-[12px] px-3 py-3',
                  here ? 'bg-brand-50' : 'hover:bg-canvas',
                )}
              >
                <SubjectIcon subject={session.subject} size="sm" tone={session.state === 'done' ? 'done' : 'muted'} />
                <span className="text-crash-ink min-w-0 flex-1 truncate text-[16px]">{session.subject.name}</span>
                {here ? (
                  <span className="text-brand shrink-0 text-[14px] font-semibold">You are here</span>
                ) : next ? (
                  <span className="text-crash-ink shrink-0 text-[14px] font-semibold">Next</span>
                ) : session.state === 'done' ? (
                  <DoneTick />
                ) : (
                  <ChevronRight aria-hidden className="text-crash-muted size-4 shrink-0" />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** This subject's session today is done: today's count and the next unfinished subject (for the done block). */
function subjectDoneToday(data: ChapterDetail, examSlug: string) {
  const sessions = data.today.sessions;
  const here = sessions.find((s) => s.chapterId === data.chapter.planChapterId);
  if (here?.state !== 'done') return null;
  const next = sessions.find((s) => s.sessionId !== here.sessionId && s.state !== 'done');
  return {
    today: { done: sessions.filter((s) => s.state === 'done').length, total: sessions.length },
    next: next ? { name: next.subject.name, href: todayBarHref(examSlug, next) } : null,
  };
}

/** The day's subject after this one ("Next: Science"), when there is one. */
function nextDaySession(data: ChapterDetail, day: ShownDay): TodayBarSession | null {
  const sessions = day.sessions;
  const index = sessions.findIndex((s) => s.chapterId === data.chapter.planChapterId);
  return index >= 0 ? (sessions[index + 1] ?? null) : null;
}

/** "Day 17", "Days 17 and 20", "Days 17, 20 and 22". */
const daysLabel = (days: number[]) =>
  days.length <= 1
    ? days[0]
      ? `Day ${days[0]}`
      : ''
    : `Days ${days.slice(0, -1).join(', ')} and ${days[days.length - 1]}`;

const todayBarHref = (exam: string, session: Pick<TodayBarSession, 'chapterId' | 'sessionId'>) =>
  session.chapterId ? routes.crashChapter(exam, session.chapterId) : routes.crashSession(exam, session.sessionId);

/** A subject of the shown day: a past day's subject pages open on that day too. */
const dayBarHref = (exam: string, session: Pick<TodayBarSession, 'chapterId' | 'sessionId'>, day: ShownDay) =>
  day.isToday || !session.chapterId
    ? todayBarHref(exam, session)
    : routes.crashChapter(exam, session.chapterId, day.dayNumber);

/** Phones: "‹ Maths · Today 2 of 3 · Social Science ›" between the day's subjects ("Day 8 2 of 3" for a past day). */
function ChapterDayBar({ data, day }: { data: ChapterDetail; day: ShownDay }) {
  const { exam } = useCrash();
  const sessions = day.sessions;
  const index = sessions.findIndex((s) => s.chapterId === data.chapter.planChapterId);
  if (index < 0) return null;
  const prev = sessions[index - 1];
  const next = sessions[index + 1];
  return (
    <TodayBar
      label={`${day.isToday ? 'Today' : `Day ${day.dayNumber}`} ${index + 1} of ${sessions.length}`}
      prev={prev ? { href: dayBarHref(exam.slug, prev, day), label: prev.subject.name } : null}
      next={next ? { href: dayBarHref(exam.slug, next, day), label: next.subject.name } : null}
    />
  );
}

/** The sideways bar at the bottom of a phone screen: previous · where you are · next. */
export function TodayBar({
  label,
  prev,
  next,
}: {
  label: string;
  prev: { href: string; label: string } | null;
  next: { href: string; label: string } | null;
}) {
  return (
    <nav aria-label="Move sideways" className="grid h-11 grid-cols-[1fr_auto_1fr] items-center gap-2 text-[15px]">
      {prev ? (
        <Link href={prev.href} className="text-brand flex min-w-0 items-center gap-1 font-semibold">
          <ChevronLeft aria-hidden className="size-4 shrink-0" />
          <span className="truncate">{prev.label}</span>
        </Link>
      ) : (
        <span />
      )}
      <span className="text-crash-muted text-center whitespace-nowrap">{label}</span>
      {next ? (
        <Link href={next.href} className="text-brand flex min-w-0 items-center justify-end gap-1 font-semibold">
          <span className="truncate">{next.label}</span>
          <ChevronRight aria-hidden className="size-4 shrink-0" />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
