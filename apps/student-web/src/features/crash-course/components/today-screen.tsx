'use client';

import { cx } from '@prepzy/design-system';
import { CalendarDays, ChevronLeft, ChevronRight, CircleCheck, Clock, Lock, MessageSquareText, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { routes } from '@/shared/config/routes';
import type { SessionCard, TodayData, WeekDay } from '../api';
import {
  dateRange,
  dayAndDate,
  dayOfMonth,
  longDate,
  mondayIndex,
  planDay,
  sessionDetail,
  sessionKicker,
  shortDate,
  stepLabel,
  subjectsToday,
  weekday,
  longDateYear,
} from '../format';
import { useCrash, usePlan } from '../hooks';
import { TopperOffer } from './crash-upgrade';
import { DayPanel } from './day-panel';
import { buttonClass, Card, DoneTick, Eyebrow, ProgressBar, Ring, SerifTitle, SubjectIcon } from './kit';
import { LeftOutDialog } from './left-out';
import { continueHref, sessionHref } from './links';
import { buyLabel, topperHref, useBoardHome } from './shell';

/** Today (Figma 01 desktop, 04 phone): the crash exam's dashboard. Before Day 1: a countdown. */
export function TodayScreen() {
  const { today } = useCrash();
  if (today.plan.dayNumber <= 0) {
    return (
      <>
        <TopperOffer />
        <Countdown />
      </>
    );
  }
  return (
    <div className="flex flex-col gap-5 md:gap-6">
      <TopperOffer />
      <PlanHeader />
      <WeekCard />
      <div className="grid grid-cols-1 gap-5 md:gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-5 md:gap-6">
          <JoinedBanner />
          <TodayCard />
          <div className="hidden xl:block">
            <TomorrowCard />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-5 md:gap-6">
          <CatchUpCard />
          {today.marks.covered > 0 && (
            <div className="hidden md:block">
              <MarksCard />
            </div>
          )}
          {today.recentTests.length > 0 && <RecentTestsCard />}
          <div className="xl:hidden">
            <TomorrowCard />
          </div>
          <PlanCard />
          <AskFooter className="md:hidden" />
        </div>
      </div>
    </div>
  );
}

/** "Final Over 2027 · 60-day plan", "Sunday, 20 Dec", days to the first paper; the plan's progress on the right. */
export function PlanHeader() {
  const { today } = useCrash();
  const { plan } = today;
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-10">
      <div className="flex min-w-0 flex-col gap-1">
        <Eyebrow className="md:text-[15px]">
          <span className="max-md:hidden">{[plan.brand, plan.title].filter(Boolean).join(' · ')}</span>
          <span className="md:hidden">
            {[plan.brand, `Day ${plan.dayNumber} of ${plan.totalDays}`].filter(Boolean).join(' · ')}
          </span>
        </Eyebrow>
        <SerifTitle as="h1" className="text-[30px] leading-[1.15] md:text-[44px]">
          {longDate(today.today)}
        </SerifTitle>
        {plan.daysToFirstExam !== null && (
          <p className="text-crash-muted m-0 text-[15px] md:text-[18px]">
            {plan.daysToFirstExam} {plan.daysToFirstExam === 1 ? 'day' : 'days'} to your first board paper
            {plan.firstExamDate && <span className="max-md:hidden"> on {shortDate(plan.firstExamDate)}</span>}
          </p>
        )}
      </div>
      <PlanProgress />
    </header>
  );
}

/** "Day 20 of 65 · Ends 3 Feb", the bar in chapters / papers / revision parts, and what each part covers. */
export function PlanProgress() {
  const { today } = useCrash();
  const { plan } = today;
  const { chaptersEndDay, papersStartDay, revisionStartDay } = plan.phases;
  const total = Math.max(plan.totalDays, 1);
  const segments = [
    { key: 'chapters', end: chaptersEndDay || total },
    { key: 'papers', end: (revisionStartDay || total + 1) - 1 },
    { key: 'revision', end: total },
  ].filter((segment, index, all) => segment.end > (index ? all[index - 1]!.end : 0));
  return (
    <div className="flex w-full flex-col gap-2 md:w-[400px] md:shrink-0">
      <div className="hidden items-baseline justify-between md:flex">
        <span className="text-crash-ink text-[18px] font-semibold">
          Day {plan.dayNumber} of {plan.totalDays}
        </span>
        {plan.endDate && <span className="text-crash-muted text-[15px]">Ends {shortDate(plan.endDate)}</span>}
      </div>
      <div
        className="flex gap-1"
        role="progressbar"
        aria-label={`Day ${plan.dayNumber} of ${plan.totalDays}`}
        aria-valuemin={1}
        aria-valuemax={plan.totalDays}
        aria-valuenow={plan.dayNumber}
      >
        {segments.map((segment, index) => {
          const start = index ? segments[index - 1]!.end : 0;
          const length = segment.end - start;
          const filled = Math.min(Math.max(plan.dayNumber - start, 0), length);
          return (
            <span
              key={segment.key}
              className="bg-crash-track h-1.5 overflow-hidden rounded-full"
              style={{ flexGrow: length }}
            >
              <span className="bg-brand block h-full" style={{ width: `${(filled / length) * 100}%` }} />
            </span>
          );
        })}
      </div>
      {chaptersEndDay > 0 && papersStartDay > 0 && (
        <p className="text-crash-muted m-0 hidden text-[14px] md:block">
          Chapters to Day {chaptersEndDay} · previous year exams and revision {papersStartDay} to {plan.totalDays}
        </p>
      )}
    </div>
  );
}

type WeekTile = Pick<WeekDay, 'dayNumber' | 'planDate' | 'state' | 'done' | 'total'>;

/** This week's days, or another week's from the full plan (the ‹ › arrows). */
function useWeek(offset: number): { days: WeekTile[]; weekNumber: number; loading: boolean } {
  const { today } = useCrash();
  const plan = usePlan(offset !== 0);
  if (offset === 0) return { days: today.week.days, weekNumber: today.week.weekNumber, loading: false };
  const weekNumber = today.week.weekNumber + offset;
  const days: WeekTile[] = (plan.data?.days ?? [])
    .filter((day) => day.weekNumber === weekNumber)
    .map((day) => {
      const done = day.sessions.filter((s) => s.state === 'done').length;
      const total = day.sessions.length;
      const state: WeekDay['state'] =
        day.state === 'today'
          ? 'today'
          : total > 0 && done === total
            ? 'done'
            : day.locked || day.state === 'upcoming'
              ? 'upcoming'
              : done > 0
                ? 'partial'
                : 'missed';
      return { dayNumber: day.dayNumber, planDate: day.planDate, state, done, total };
    });
  return { days, weekNumber, loading: plan.isPending };
}

/** "2026-12-05" plus `days` (UTC calendar days). */
const isoPlus = (iso: string, days: number): string => {
  const date = planDay(iso) ?? new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

/** The whole week (Monday to Sunday) of the given plan days; dates outside the plan have no day (user, 2026-12-05). */
const weekSlots = (days: WeekTile[]): { date: string; day: WeekTile | null }[] => {
  const first = days[0];
  if (!first) return [];
  const monday = isoPlus(first.planDate, -mondayIndex(first.planDate));
  return Array.from({ length: 7 }, (_, i) => {
    const date = isoPlus(monday, i);
    return { date, day: days.find((day) => day.planDate.slice(0, 10) === date) ?? null };
  });
};

function WeekCard() {
  const { exam, today } = useCrash();
  const [offset, setOffset] = useState(0);
  const [openDay, setOpenDay] = useState<number | null>(null);
  const { days, weekNumber, loading } = useWeek(offset);
  const totalWeeks = today.plan.totalWeeks;
  const slots = weekSlots(days);
  const first = slots[0];
  const last = slots[slots.length - 1];
  const title =
    first && last
      ? `${offset === 0 ? 'This week' : `Week ${weekNumber}`} · ${dateRange(first.date, last.date)}`
      : `Week ${weekNumber}`;
  const arrows = (
    <div className="flex gap-2">
      <button
        type="button"
        aria-label="Previous week"
        disabled={weekNumber <= 1}
        onClick={() => setOffset((value) => value - 1)}
        className="border-crash-line text-crash-ink hover:bg-canvas flex size-9 items-center justify-center rounded-full border disabled:opacity-40"
      >
        <ChevronLeft aria-hidden className="size-4" />
      </button>
      <button
        type="button"
        aria-label="Next week"
        disabled={weekNumber >= totalWeeks}
        onClick={() => setOffset((value) => value + 1)}
        className="border-crash-line text-crash-ink hover:bg-canvas flex size-9 items-center justify-center rounded-full border disabled:opacity-40"
      >
        <ChevronRight aria-hidden className="size-4" />
      </button>
    </div>
  );
  const counts = (
    <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] md:text-[16px]">
      {today.sessionsDoneTotal > 0 && (
        <span className="text-crash-ink flex items-center gap-1.5">
          <CircleCheck aria-hidden className="text-crash-done size-4" />
          {today.sessionsDoneTotal} <span className="max-md:hidden">sessions</span> done
        </span>
      )}
      {today.catchUp.count > 0 && (
        <Link
          href={routes.crashCatchUp(exam.slug)}
          className="text-crash-catch md:text-brand flex items-center gap-1.5 font-medium underline underline-offset-2"
        >
          <Clock aria-hidden className="text-crash-catch size-4" />
          {today.catchUp.count} to catch up
        </Link>
      )}
    </span>
  );
  return (
    <Card className="flex flex-col gap-4 p-4 md:p-6" aria-label="This week">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <div className="hidden md:block">{arrows}</div>
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="text-crash-ink m-0 text-[16px] font-semibold md:text-[18px]">{title}</h2>
            <p className="text-crash-muted m-0 hidden text-[15px] md:block">
              Week {weekNumber} of {totalWeeks} · 2 or 3 subjects a day
            </p>
            <div className="md:hidden">{counts}</div>
          </div>
        </div>
        <div className="md:hidden">{arrows}</div>
        <div className="hidden items-center gap-5 md:flex">
          {counts}
          <Link
            href={routes.crashPlan(exam.slug)}
            className={buttonClass('outline') + ' border-crash-line rounded-[12px] border'}
          >
            <CalendarDays aria-hidden className="size-4" />
            Full calendar
          </Link>
        </div>
      </div>
      {loading ? (
        <div aria-busy="true" className="bg-crash-track h-[84px] animate-pulse rounded-md" />
      ) : (
        <ol className="m-0 grid list-none grid-cols-7 gap-1 p-0 md:gap-3">
          {slots.map(({ date, day }) => (
            <li key={date}>
              {day ? (
                <DayTile day={day} selected={openDay === day.dayNumber} onSelect={() => setOpenDay(day.dayNumber)} />
              ) : (
                <OutsideDay date={date} />
              )}
            </li>
          ))}
        </ol>
      )}
      {/* Phones (design 2026-12-05): the week dots, then Full calendar, on one line. */}
      <div className="flex items-center justify-between gap-3 md:hidden">
        <span className="flex min-w-0 items-center gap-1">
          <span className="sr-only">
            Week {weekNumber} of {totalWeeks}
          </span>
          {Array.from({ length: totalWeeks }, (_, i) => (
            <span
              key={i}
              aria-hidden
              className={cx(
                'h-1.5 shrink-0 rounded-full',
                i + 1 === weekNumber ? 'bg-brand w-4' : 'bg-crash-future w-1.5',
              )}
            />
          ))}
        </span>
        <Link
          href={routes.crashPlan(exam.slug)}
          className="text-brand flex shrink-0 items-center gap-1.5 text-[15px] font-semibold whitespace-nowrap"
        >
          <CalendarDays aria-hidden className="size-4" />
          Full calendar
        </Link>
      </div>
      <DayPanel dayNumber={openDay} onClose={() => setOpenDay(null)} />
    </Card>
  );
}

/**
 * One day of the week strip: done (tick), part done (amber, "1/2"), today (purple, "1/3"), coming up. Tapping it
 * opens the day panel (design 2026-12-02), not the full calendar; the open day gets a brand outline.
 */
function DayTile({ day, selected, onSelect }: { day: WeekTile; selected: boolean; onSelect: () => void }) {
  const isToday = day.state === 'today';
  const partial = day.state === 'partial' || (day.state === 'missed' && day.total > 0);
  const upcoming = day.state === 'upcoming';
  const tone = isToday
    ? 'bg-brand text-on-brand border-brand'
    : partial
      ? 'bg-crash-catch-soft border-crash-catch-soft text-crash-ink'
      : upcoming
        ? 'md:bg-crash-chip md:border-crash-chip border-transparent text-crash-faint'
        : 'md:bg-surface md:border-crash-line border-transparent text-crash-ink';
  // "Day 16 · 1/2" on today and on days part done; a day with nothing done shows just "Day 7".
  const fraction = day.total > 0 && (isToday || (partial && day.done > 0)) ? ` · ${day.done}/${day.total}` : '';
  const icon =
    day.state === 'done' ? (
      <CircleCheck aria-hidden className="text-crash-done size-7 shrink-0" />
    ) : isToday ? (
      <Ring done={day.done} total={day.total || 1} size={28} tone="light" />
    ) : partial ? (
      <Ring done={day.done} total={day.total || 1} size={28} tone="catch" />
    ) : day.state === 'upcoming' ? (
      <span
        aria-hidden
        className="border-crash-faint/40 flex size-7 shrink-0 items-center justify-center rounded-full border max-md:hidden"
      >
        <Lock className="text-crash-faint size-3.5" />
      </span>
    ) : null;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-haspopup="dialog"
      aria-label={`Day ${day.dayNumber}, ${dayAndDate(day.planDate)}: ${day.done} of ${day.total} sessions done`}
      aria-current={isToday ? 'date' : undefined}
      className={cx(
        'flex h-full w-full flex-col items-center gap-1 rounded-[12px] border px-1 py-2 text-left md:flex-row md:items-center md:justify-between md:gap-2 md:px-4 md:py-3',
        tone,
        selected && 'ring-brand ring-2 ring-offset-1',
      )}
    >
      <span className="flex flex-col items-center md:items-start">
        <span
          className={cx(
            'text-[12px] md:text-[14px]',
            isToday
              ? 'text-on-brand'
              : partial
                ? 'text-crash-catch'
                : upcoming
                  ? 'text-crash-faint'
                  : 'text-crash-muted',
          )}
        >
          <span className="md:hidden">{weekday(day.planDate)}</span>
          <span className="max-md:hidden">
            Day {day.dayNumber}
            {fraction}
          </span>
        </span>
        <span className="text-[17px] font-semibold md:text-[19px]">
          <span className="md:hidden">{dayOfMonth(day.planDate)}</span>
          <span className="max-md:hidden">
            {weekday(day.planDate)} {dayOfMonth(day.planDate)}
          </span>
        </span>
      </span>
      {icon}
    </button>
  );
}

/** A date of the week outside the plan (before Day 1 or after the last day): its date only, not a link. */
function OutsideDay({ date }: { date: string }) {
  return (
    <div
      aria-label={`${dayAndDate(date)}: not in your plan`}
      className="md:border-crash-line text-crash-faint flex h-full w-full flex-col items-center gap-1 rounded-[12px] border border-transparent px-1 py-2 md:flex-row md:items-center md:justify-between md:gap-2 md:border-dashed md:px-4 md:py-3"
    >
      <span className="flex flex-col items-center md:items-start">
        <span className="text-[12px] md:text-[14px]">{weekday(date)}</span>
        <span className="text-[17px] font-semibold md:text-[19px]">{dayOfMonth(date)}</span>
      </span>
      <span aria-hidden className="size-7 shrink-0" />
    </div>
  );
}

const joinedKey = (examId: number, classId: number, joinedDay: number) =>
  `prepzy-crash-joined-${examId}-${classId}-${joinedDay}`;

/** A late joiner's note (dashboard design 2026-12-01): what was picked for them; closed for good with ✕ (this browser). */
function JoinedBanner() {
  const { exam, today, classId } = useCrash();
  const { joinedDay, pickedBeforeJoin } = today.catchUp;
  const key = joinedKey(exam.examId, classId, joinedDay);
  const [closed, setClosed] = useState(true);
  useEffect(() => {
    try {
      setClosed(localStorage.getItem(key) === '1');
    } catch {
      setClosed(false);
    }
  }, [key]);
  if (joinedDay <= 1 || pickedBeforeJoin <= 0 || closed) return null;
  const close = () => {
    setClosed(true);
    try {
      localStorage.setItem(key, '1');
    } catch {
      // Private mode: closed for this visit.
    }
  };
  return (
    <section
      aria-labelledby="joined-title"
      className="bg-crash-catch-card border-crash-catch-line relative flex flex-col gap-1.5 rounded-lg border p-4 pr-12 md:p-5 md:pr-14"
    >
      <SerifTitle id="joined-title" className="text-[20px] md:text-[22px]">
        You joined on Day {joinedDay}
      </SerifTitle>
      <p className="text-crash-body m-0 text-[15px] leading-6">
        We picked the {pickedBeforeJoin} past {pickedBeforeJoin === 1 ? 'session' : 'sessions'} worth the most marks.
        They wait in Catch up. Do today first.
      </p>
      <Link
        href={routes.crashCatchUp(exam.slug)}
        className="text-brand self-start text-[15px] font-semibold underline underline-offset-2"
      >
        See catch up
      </Link>
      <button
        type="button"
        onClick={close}
        aria-label="Close"
        className="text-crash-ink hover:bg-crash-catch-soft absolute top-3 right-3 flex size-9 items-center justify-center rounded-full"
      >
        <X aria-hidden className="size-5" />
      </button>
    </section>
  );
}

function TodayCard() {
  const { exam, today } = useCrash();
  const sessions = today.todaySessions;
  const done = sessions.filter((s) => s.state === 'done').length;
  const current = sessions.find((s) => s.state !== 'done');
  return (
    <Card className="flex flex-col p-4 md:p-7" aria-labelledby="today-title">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <Eyebrow>
            Today · Day {today.plan.dayNumber} of {today.plan.totalDays}
          </Eyebrow>
          <SerifTitle id="today-title" className="text-[24px] leading-8 md:text-[32px] md:leading-10">
            {subjectsToday(sessions.length)}
          </SerifTitle>
        </div>
        <span className="hidden shrink-0 md:block">
          <Ring done={done} total={sessions.length || 1} label={`${done} of ${sessions.length} done`}>
            <span className="text-crash-ink text-[13px] font-semibold">
              {done} of {sessions.length}
            </span>
          </Ring>
        </span>
      </div>
      <ul className="m-0 mt-4 flex list-none flex-col p-0">
        {sessions.map((session) => (
          <li key={session.sessionId} className="border-crash-line border-t">
            <SubjectRow session={session} current={session === current} />
          </li>
        ))}
      </ul>
      {current && (
        <Link href={sessionHref(exam, current)} className={buttonClass('primary', 'lg') + ' mt-2 w-full md:hidden'}>
          {current.itemsDone > 0 ? 'Continue' : 'Start'} · {current.subject.name}
        </Link>
      )}
      <AskFooter short className="border-crash-line mt-2 hidden border-t pt-5 md:flex" />
    </Card>
  );
}

/**
 * Today's card row (dashboard design 2026-12-01): the subject, then Done / Continue / Start (phones: a chevron). The
 * first unfinished session's button is filled. Row and button open the subject page (the session's chapter page).
 */
function SubjectRow({ session, current }: { session: SessionCard; current: boolean }) {
  const { exam } = useCrash();
  const done = session.state === 'done';
  const started = session.itemsDone > 0 && !done;
  return (
    <div className="flex items-center gap-3 py-4 md:gap-5 md:py-5">
      <Link
        href={sessionHref(exam, session)}
        className="flex min-w-0 flex-1 items-center gap-3 md:gap-5"
        aria-label={`${sessionKicker(session)}: ${session.title}`}
      >
        <SubjectIcon subject={session.subject} tone={done ? 'done' : 'brand'} />
        <span
          className={cx(
            'truncate text-[17px] leading-6 font-semibold md:text-[18px]',
            done ? 'text-crash-muted' : 'text-crash-ink',
          )}
        >
          {session.subject.name}
        </span>
      </Link>
      {done ? (
        <span className="text-crash-done flex shrink-0 items-center gap-1.5 text-[16px] font-semibold">
          <DoneTick />
          <span className="max-md:sr-only">Done</span>
        </span>
      ) : (
        <>
          <Link
            href={sessionHref(exam, session)}
            className={cx(buttonClass(current ? 'primary' : 'outline'), 'min-w-[116px] max-md:hidden')}
          >
            {started ? 'Continue' : 'Start'}
          </Link>
          <ChevronRight aria-hidden className="text-crash-muted size-5 shrink-0 md:hidden" />
        </>
      )}
    </div>
  );
}

/** A session of a day: subject, step, chapter, what it holds; Done / Continue / Start (phones: a chevron or tick). */
export function SessionRow({
  session,
  showDay = false,
  compactAction = false,
}: {
  session: SessionCard;
  showDay?: boolean;
  compactAction?: boolean;
}) {
  const { exam } = useCrash();
  const done = session.state === 'done';
  const started = session.itemsDone > 0 && !done;
  const action = done ? null : started ? 'Continue' : 'Start';
  return (
    <div className="flex items-center gap-3 py-4 md:gap-5 md:py-6">
      <Link
        href={sessionHref(exam, session)}
        className="flex min-w-0 flex-1 items-start gap-3 md:gap-5"
        aria-label={`${sessionKicker(session)}: ${session.title}`}
      >
        <SubjectIcon subject={session.subject} tone={done ? 'done' : 'brand'} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={cx('text-[13px] font-semibold md:text-[14px]', done ? 'text-crash-done' : 'text-brand')}>
            {sessionKicker(session)}
            {showDay && ` · Day ${session.dayNumber}`}
          </span>
          <span
            className={cx(
              'text-[17px] leading-6 font-semibold md:text-[19px]',
              done ? 'text-crash-muted' : 'text-crash-ink',
            )}
          >
            {session.title}
          </span>
          <span className="text-crash-muted text-[14px] md:text-[16px]">{sessionDetail(session)}</span>
          {started && session.itemsTotal > 0 && (
            <span className="mt-2 flex items-center gap-3">
              <ProgressBar
                value={session.itemsDone}
                max={session.itemsTotal}
                className="max-w-[230px]"
                label={session.progressLabel ?? undefined}
              />
              {session.progressLabel && (
                <span className="text-crash-muted shrink-0 text-[13px] whitespace-nowrap">{session.progressLabel}</span>
              )}
            </span>
          )}
        </span>
      </Link>
      {done ? (
        <span className="text-crash-done flex shrink-0 items-center gap-1.5 text-[16px] font-semibold">
          <DoneTick />
          <span className="max-md:sr-only">Done</span>
        </span>
      ) : (
        <>
          {!compactAction && (
            <Link
              href={continueHref(exam, session)}
              className={cx(buttonClass(started ? 'primary' : 'outline'), 'hidden min-w-[116px] md:inline-flex')}
            >
              {action}
            </Link>
          )}
          <ChevronRight aria-hidden className={cx('text-crash-muted size-5 shrink-0', !compactAction && 'md:hidden')} />
        </>
      )}
    </div>
  );
}

export function AskFooter({ className, short = false }: { className?: string; short?: boolean }) {
  const { exam } = useCrash();
  return (
    <div className={cx('flex items-center gap-3', className)}>
      <MessageSquareText aria-hidden className="text-brand size-5 shrink-0" />
      <p className="text-crash-body m-0 flex-1 text-[15px] leading-6">
        <span className="md:hidden">
          <Link href={routes.doubtSolver(exam.slug)} className="text-brand font-semibold">
            Stuck? Ask Socrates by text, photo or voice
          </Link>
        </span>
        <span className="max-md:hidden">
          {short
            ? 'Stuck? Ask Socrates.'
            : 'Stuck in any session? Ask Socrates by text, photo or voice. It opens with that chapter loaded.'}
        </span>
      </p>
      <Link
        href={routes.doubtSolver(exam.slug)}
        className="text-brand hidden shrink-0 text-[16px] font-semibold md:inline"
      >
        Ask Socrates
      </Link>
    </div>
  );
}

export function TomorrowCard({ withSessions = false }: { withSessions?: boolean }) {
  const { today } = useCrash();
  const tomorrow = today.tomorrow;
  if (!tomorrow) return null;
  const subjectNames = [...new Map(tomorrow.sessions.map((s) => [s.subject.subjectId, s.subject.name])).values()];
  return (
    <Card className="flex flex-col gap-2 p-4 md:p-6" aria-label="Tomorrow">
      <p className="text-crash-ink m-0 flex items-center gap-2.5 text-[16px] font-semibold md:text-[17px]">
        <Lock aria-hidden className="text-crash-muted size-[18px]" />
        Tomorrow · Day {tomorrow.dayNumber} · opens at 12 AM
      </p>
      {withSessions ? (
        <ul className="m-0 mt-2 flex list-none flex-col gap-4 p-0">
          {tomorrow.sessions.map((session, index) => (
            <li key={index} className="flex items-center gap-3">
              <SubjectIcon subject={session.subject} tone="muted" size="sm" />
              <span className="flex min-w-0 flex-col">
                <span className="text-crash-muted text-[13px] font-medium">
                  {session.subject.name} · {stepLabel(session.step)}
                </span>
                <span className="text-crash-ink text-[16px]">{session.title}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-crash-muted m-0 text-[15px] md:text-[16px]">{joinAnd(subjectNames)}</p>
      )}
    </Card>
  );
}

/** "English and Hindi", "Maths, Science and Social Science" */
const joinAnd = (names: string[]) =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** "You joined on Day 10. From Days 1 to 9 we picked the 6 sessions worth the most marks, plus 2 you missed this week." */
export function catchUpSentence(summary: TodayData['catchUp']): string {
  const parts: string[] = [];
  if (summary.joinedDay > 1 && summary.pickedBeforeJoin > 0) {
    const days = summary.joinedDay === 2 ? 'Day 1' : `Days 1 to ${summary.joinedDay - 1}`;
    parts.push(
      `You joined on Day ${summary.joinedDay}. From ${days} we picked the ${summary.pickedBeforeJoin} ${summary.pickedBeforeJoin === 1 ? 'session' : 'sessions'} worth the most marks`,
    );
    if (summary.missedSinceJoin > 0) parts.push(`plus ${summary.missedSinceJoin} you missed since`);
    return `${parts.join(', ')}.`;
  }
  return `${summary.count} ${summary.count === 1 ? 'session' : 'sessions'} from past days ${summary.count === 1 ? 'is' : 'are'} waiting. Past days stay open.`;
}

function CatchUpCard() {
  const { exam, today } = useCrash();
  const { catchUp } = today;
  if (catchUp.count === 0) {
    return (
      <Card className="flex items-center gap-3 p-5">
        <DoneTick />
        <p className="text-crash-ink m-0 text-[16px] font-medium">You&apos;re all caught up.</p>
      </Card>
    );
  }
  return (
    <section
      aria-labelledby="catch-up-title"
      className="bg-crash-catch-card border-crash-catch-line flex flex-col rounded-lg border p-4 md:p-6"
    >
      <div className="flex items-baseline justify-between gap-3">
        <SerifTitle id="catch-up-title" className="text-[24px]">
          Catch up
        </SerifTitle>
        <span className="text-crash-muted text-[15px]">{catchUp.count} sessions</span>
      </div>
      <ul className="m-0 mt-2 flex list-none flex-col p-0">
        {catchUp.top.map((session, index) => (
          <li key={session.sessionId} className={cx('border-crash-catch-line border-t', index >= 2 && 'max-md:hidden')}>
            <Link href={sessionHref(exam, session)} className="flex items-center gap-3 py-3.5">
              <span className="bg-surface flex size-10 shrink-0 items-center justify-center rounded-[10px]">
                <SubjectIcon subject={session.subject} size="sm" tone="muted" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-crash-ink text-[16px] font-semibold">{session.title}</span>
                <span className="text-crash-muted text-[13px]">
                  {session.subject.name} · Day {session.dayNumber}
                </span>
              </span>
              <ChevronRight aria-hidden className="text-crash-muted size-4 shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
      <Link
        href={routes.crashCatchUp(exam.slug)}
        className="text-brand mt-2 text-[16px] font-semibold underline underline-offset-2"
      >
        See all {catchUp.count}
      </Link>
    </section>
  );
}

export function MarksCard() {
  const { today } = useCrash();
  const [open, setOpen] = useState(false);
  const { marks } = today;
  return (
    <Card className="flex flex-col gap-3 p-4 md:p-6" aria-label="Marks covered so far">
      <h2 className="text-crash-ink m-0 text-[16px] font-medium">Marks covered so far</h2>
      <p className="m-0 flex items-baseline gap-2">
        <span className="font-crash-serif text-crash-ink text-[34px] leading-none font-semibold">{marks.covered}</span>
        <span className="text-crash-muted text-[16px]">of {marks.inPlan} marks in the plan</span>
      </p>
      <ProgressBar value={marks.covered} max={marks.inPlan} tone="done" label="Marks covered" />
      {marks.total !== null && marks.total > marks.inPlan && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="text-brand self-start text-[16px] font-semibold underline underline-offset-2"
        >
          See what is left out
        </button>
      )}
      <LeftOutDialog open={open} onOpenChange={setOpen} />
    </Card>
  );
}

/** Recent tests; `seeAll` adds the link to every chapter test (the Stats page; the dashboard design has none). */
export function RecentTestsCard({ seeAll = false }: { seeAll?: boolean }) {
  const { exam, today } = useCrash();
  return (
    <Card className="flex flex-col p-4 md:p-6" aria-labelledby="recent-tests-title">
      <div className="flex items-baseline justify-between gap-3">
        <SerifTitle id="recent-tests-title" className="text-[22px] md:text-[24px]">
          Recent mock exams
        </SerifTitle>
        <span className="text-crash-muted text-[15px]">{today.testsTaken} taken</span>
      </div>
      {today.recentTests.length === 0 ? (
        <p className="text-crash-muted m-0 mt-3 text-[15px]">Your chapter test scores show here once you take one.</p>
      ) : (
        <ul className="m-0 mt-2 flex list-none flex-col p-0">
          {today.recentTests.map((test) => (
            <li key={test.itemId} className="border-crash-line border-t">
              <Link
                href={routes.testResult(exam.slug, 'quiz', test.attemptId)}
                className="flex items-center justify-between gap-3 py-3.5"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="text-crash-ink text-[16px] font-medium">{test.chapterName}</span>
                  <span className="text-crash-muted text-[13px]">
                    {test.subjectName} · Day {test.dayNumber}
                  </span>
                </span>
                <span className="shrink-0">
                  <span className="text-crash-ink text-[18px] font-semibold">{test.marksObtained}</span>
                  <span className="text-crash-muted text-[13px]"> /{test.totalMarks}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {seeAll && (
        <Link
          href={routes.crashChapterTests(exam.slug)}
          className="text-brand mt-2 text-[16px] font-semibold underline underline-offset-2"
        >
          See all chapter tests
        </Link>
      )}
    </Card>
  );
}

export function PlanCard() {
  const { exam, today, classId } = useCrash();
  const { subscription } = today;
  if (subscription.tier === 'topper') {
    return (
      <Card className="flex flex-col gap-2 p-4 md:p-6" aria-label="Your plan">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-crash-ink m-0 text-[18px] font-semibold">Your plan: Topper</h2>
          {subscription.accessEndDate && (
            <span className="text-crash-muted shrink-0 text-[14px]">
              Till {longDateYear(subscription.accessEndDate)}
            </span>
          )}
        </div>
      </Card>
    );
  }
  return (
    <Card className="flex flex-col gap-3 p-4 md:p-6" aria-label="Your plan">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-crash-ink m-0 text-[18px] font-semibold">Your plan: Basic</h2>
        <span className="text-crash-muted text-[15px]">Free</span>
      </div>
      <p className="text-crash-muted m-0 text-[15px] leading-6 md:text-[16px]">
        Catch up and previous year exams are on Topper.
      </p>
      <Link href={topperHref(exam, classId)} className={buttonClass('buy', 'lg') + ' w-full'}>
        {buyLabel(subscription.topperPrice)}
      </Link>
      {subscription.accessEndDate && (
        <p className="text-crash-muted m-0 text-center text-[13px] max-md:hidden">
          One payment, valid till {longDateYear(subscription.accessEndDate)}
        </p>
      )}
    </Card>
  );
}

/** Before Day 1 (a plan picked ahead of its start): the countdown, and the board plan meanwhile. */
function Countdown() {
  const { exam, today, className } = useCrash();
  const board = useBoardHome(exam, className);
  const { plan } = today;
  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-5">
      <Card className="flex flex-col items-start gap-3 p-6 md:p-10">
        <Eyebrow>{[plan.brand, plan.title].filter(Boolean).join(' · ')}</Eyebrow>
        <SerifTitle as="h1" className="text-[30px] leading-[1.15] md:text-[40px]">
          Day 1 opens on {dayAndDate(plan.startDate)}
        </SerifTitle>
        <p className="m-0 flex items-baseline gap-2">
          <span className="font-crash-serif text-brand text-[56px] leading-none font-semibold">
            {plan.daysToDayOne}
          </span>
          <span className="text-crash-muted text-[18px]">{plan.daysToDayOne === 1 ? 'day to go' : 'days to go'}</span>
        </p>
        <p className="text-crash-body m-0 text-[16px] leading-6">
          Each day opens at 12 AM. Until then, keep going with your {board ? board.label : 'board'} plan
          {plan.daysToFirstExam !== null ? `; your first paper is ${plan.daysToFirstExam} days away.` : '.'}
        </p>
        <div className="mt-2 flex flex-wrap gap-3">
          <Link href={routes.crashPlan(exam.slug)} className={buttonClass('primary')}>
            Preview the full plan
          </Link>
          {board && (
            <Link href={routes.dashboard(board.goal.exam.slug)} className={buttonClass('outline')}>
              {board.label} home
            </Link>
          )}
        </div>
      </Card>
      <PlanCard />
    </div>
  );
}
