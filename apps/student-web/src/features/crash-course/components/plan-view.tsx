'use client';

import { cx } from '@prepzy/design-system';
import { ChevronRight, X } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState, type ReactNode } from 'react';
import { routes } from '@/shared/config/routes';
import { useMediaQuery } from '@/shared/hooks/use-media-query';
import type { CrashState, FullPlan, PlanDay, PlanDaySession, Subject } from '../api';
import { dayAndDate, dayOfMonth, duration, longDate, mondayIndex, monthName, shortDate, stepLabel } from '../format';
import { useCrash, useDay, usePlan } from '../hooks';
import {
  Chip,
  Eyebrow,
  ErrorBlock,
  LoadingBlock,
  Padlock,
  SerifTitle,
  stateTone,
  SubjectIcon,
  useHistoryBack,
} from './kit';
import { sessionOnDayHref } from './links';
import { PlanProgress } from './today-screen';

/** The day the calendar opens on: `?day=` when it names a plan day, else today (Day 1 before the start). */
function useInitialDay(plan: FullPlan | undefined): number {
  const param = Number(useSearchParams().get('day'));
  if (plan && Number.isInteger(param) && plan.days.some((day) => day.dayNumber === param)) return param;
  return Math.max(plan?.plan.dayNumber ?? 1, 1);
}

/** A subject of the plan and how many plan days have it (the filter chips). */
interface SubjectFilter {
  subject: Subject;
  days: number;
}

function subjectFilters(plan: FullPlan): SubjectFilter[] {
  const bySubject = new Map<number, SubjectFilter>();
  for (const day of plan.days) {
    const seen = new Set<number>();
    for (const session of day.sessions) {
      const id = session.subject.subjectId;
      if (seen.has(id)) continue;
      seen.add(id);
      const entry = bySubject.get(id) ?? { subject: session.subject, days: 0 };
      entry.days += 1;
      bySubject.set(id, entry);
    }
  }
  // The plan's subject order when it lists them, else first appearance.
  const order = plan.subjects.map((s) => s.subject.subjectId);
  return [...bySubject.values()].sort((a, b) => rank(order, a.subject.subjectId) - rank(order, b.subject.subjectId));
}

const rank = (order: number[], id: number) => (order.includes(id) ? order.indexOf(id) : order.length);

/** The sessions of a day shown under the filter (all, or the picked subject's). */
const shown = (day: PlanDay, subjectId: number | null): PlanDaySession[] =>
  subjectId === null ? day.sessions : day.sessions.filter((session) => session.subject.subjectId === subjectId);

/**
 * /{exam}/plan, the one full calendar (design 2026-12-01; sidebar "Full calendar", phone "Learn"): the plan header, a
 * subject filter, the week grid with subject chips (phones: month grids with one dot per session) and the selected day.
 */
export function FullPlanScreen() {
  const { exam, today } = useCrash();
  const plan = usePlan();
  const back = useHistoryBack();
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const filters = useMemo(() => (plan.data ? subjectFilters(plan.data) : []), [plan.data]);
  const { plan: info } = today;
  const weeks = plan.data ? Math.max(...plan.data.days.map((day) => day.weekNumber), 1) : today.plan.totalWeeks;

  return (
    <div className="flex flex-col gap-5 md:gap-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-10">
        <div className="flex min-w-0 flex-col gap-1">
          <Eyebrow className="max-md:hidden md:text-[15px]">
            {[info.brand, info.title].filter(Boolean).join(' · ')}
          </Eyebrow>
          <div className="flex items-center justify-between gap-3">
            <SerifTitle as="h1" className="text-[28px] leading-[1.15] md:text-[44px]">
              Full calendar
            </SerifTitle>
            <Link
              href={routes.dashboard(exam.slug)}
              onClick={back}
              aria-label="Close"
              className="border-crash-line text-crash-ink bg-surface flex size-12 shrink-0 items-center justify-center rounded-full border md:hidden"
            >
              <X aria-hidden className="size-5" />
            </Link>
          </div>
          {info.startDate && info.endDate && (
            <p className="text-crash-muted m-0 text-[15px] max-md:hidden md:text-[18px]">
              {info.totalDays} days · {dayAndDate(info.startDate)} to {dayAndDate(info.endDate)} · 2 or 3 subjects a day
            </p>
          )}
        </div>
        <div className="max-md:hidden">
          <PlanProgress />
        </div>
      </header>

      <section
        aria-label="Plan calendar"
        className="bg-surface border-crash-line flex flex-col gap-4 rounded-lg border p-4 md:p-6"
      >
        <div className="flex flex-col gap-1 max-md:hidden">
          <h2 className="text-crash-ink m-0 text-[18px] font-semibold">Weeks 1 to {weeks}</h2>
          <p className="text-crash-muted m-0 text-[15px]">
            Tap a day to see its sessions. Pick a subject to see only its days.
          </p>
        </div>
        {filters.length > 0 && (
          <SubjectFilters
            filters={filters}
            totalDays={plan.data?.days.length ?? info.totalDays}
            value={subjectId}
            onChange={setSubjectId}
          />
        )}
        {plan.isPending ? (
          <LoadingBlock label="Loading the plan" />
        ) : plan.isError ? (
          <ErrorBlock error={plan.error} onRetry={() => void plan.refetch()} />
        ) : (
          <CalendarView plan={plan.data} subjectId={subjectId} filters={filters} />
        )}
      </section>
    </div>
  );
}

/** "Show  All subjects 65 days · Maths 31 · Science 21 …" (phones: "All 65", scrolls sideways). */
function SubjectFilters({
  filters,
  totalDays,
  value,
  onChange,
}: {
  filters: SubjectFilter[];
  totalDays: number;
  value: number | null;
  onChange: (subjectId: number | null) => void;
}) {
  const pill = (active: boolean) =>
    cx(
      'flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-[15px] font-semibold whitespace-nowrap transition-colors',
      active
        ? 'bg-brand border-brand text-on-brand'
        : 'bg-surface border-crash-line text-crash-ink hover:border-crash-muted',
    );
  const count = (active: boolean) => cx('font-normal', active ? 'text-on-brand' : 'text-crash-muted');
  return (
    <div className="flex items-center gap-3">
      <span className="text-crash-muted shrink-0 text-[14px] max-md:hidden">Show</span>
      <div
        role="group"
        aria-label="Show subject"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0"
      >
        <button
          type="button"
          aria-pressed={value === null}
          aria-label={`All subjects, ${totalDays} days`}
          onClick={() => onChange(null)}
          className={pill(value === null)}
        >
          <span className="md:hidden">All</span>
          <span className="max-md:hidden">All subjects</span>
          <span className={count(value === null)}>
            {totalDays}
            <span className="max-md:hidden"> days</span>
          </span>
        </button>
        {filters.map(({ subject, days }) => {
          const active = value === subject.subjectId;
          return (
            <button
              key={subject.subjectId}
              type="button"
              aria-pressed={active}
              aria-label={`${subject.name}, ${days} ${days === 1 ? 'day' : 'days'}`}
              onClick={() => onChange(active ? null : subject.subjectId)}
              className={pill(active)}
            >
              {subject.name}
              <span className={count(active)}>{days}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CalendarView({
  plan,
  subjectId,
  filters,
}: {
  plan: FullPlan;
  subjectId: number | null;
  filters: SubjectFilter[];
}) {
  const initial = useInitialDay(plan);
  const [selected, setSelected] = useState(initial);
  const desktop = useMediaQuery('(min-width: 768px)');
  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
      <div className="min-w-0 flex-1">
        {desktop ? (
          <>
            <WeekGrid plan={plan} selected={selected} onSelect={setSelected} subjectId={subjectId} />
            <Legend filters={filters} />
          </>
        ) : (
          <MonthGrid plan={plan} selected={selected} onSelect={setSelected} subjectId={subjectId} />
        )}
      </div>
      <div className="lg:sticky lg:top-24 lg:w-[350px] lg:shrink-0">
        <DayPanel dayNumber={selected} compact={!desktop} />
      </div>
    </div>
  );
}

/** Desktop: rows Wk 1 … Wk n, columns Mon–Sun, each day with its subject chips. */
function WeekGrid({
  plan,
  selected,
  onSelect,
  subjectId,
}: {
  plan: FullPlan;
  selected: number;
  onSelect: (day: number) => void;
  subjectId: number | null;
}) {
  const weeks = useMemo(() => {
    const byWeek = new Map<number, (PlanDay | null)[]>();
    for (const day of plan.days) {
      const row = byWeek.get(day.weekNumber) ?? Array<PlanDay | null>(7).fill(null);
      row[mondayIndex(day.planDate)] = day;
      byWeek.set(day.weekNumber, row);
    }
    return [...byWeek.entries()].sort(([a], [b]) => a - b);
  }, [plan.days]);
  const todayNumber = plan.plan.dayNumber;
  return (
    <table className="w-full table-fixed border-separate border-spacing-1.5">
      <caption className="sr-only">Plan calendar</caption>
      <thead>
        <tr>
          <th scope="col" className="w-12" />
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((name) => (
            <th key={name} scope="col" className="text-crash-muted pb-1 text-[14px] font-medium">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map(([week, days]) => (
          <tr key={week}>
            <th
              scope="row"
              className={cx(
                'pt-2 text-left align-top text-[14px] font-medium',
                days.some((d) => d?.dayNumber === todayNumber) ? 'text-brand' : 'text-crash-muted',
              )}
            >
              Wk {week}
            </th>
            {days.map((day, index) => (
              <td key={index} className="h-px align-top">
                {day ? (
                  <DayCell
                    day={day}
                    today={day.dayNumber === todayNumber}
                    selected={day.dayNumber === selected}
                    onSelect={onSelect}
                    subjectId={subjectId}
                  />
                ) : (
                  <span aria-hidden className="bg-canvas block h-full min-h-[64px] rounded-[10px]" />
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function DayCell({
  day,
  today,
  selected,
  onSelect,
  subjectId,
}: {
  day: PlanDay;
  today: boolean;
  selected: boolean;
  onSelect: (day: number) => void;
  subjectId: number | null;
}) {
  const first = dayOfMonth(day.planDate) === 1;
  const sessions = shown(day, subjectId);
  const dimmed = subjectId !== null && sessions.length === 0;
  return (
    <button
      type="button"
      onClick={() => onSelect(day.dayNumber)}
      aria-pressed={selected}
      aria-label={`Day ${day.dayNumber}, ${dayAndDate(day.planDate)}${today ? ', today' : ''}: ${day.sessions.map((s) => `${s.subject.name} ${stepLabel(s.step)}`).join(', ')}`}
      className={cx(
        'flex h-full min-h-[64px] w-full flex-col gap-1.5 rounded-[10px] border p-2 text-left transition-colors',
        today
          ? 'border-brand bg-brand-50 border-2'
          : selected
            ? 'border-crash-ink border-2'
            : 'border-crash-line hover:border-crash-muted',
        dimmed && 'opacity-40',
      )}
    >
      <span className="flex items-baseline justify-between gap-1">
        <span className="text-crash-ink text-[15px] font-semibold">
          {first ? shortDate(day.planDate) : dayOfMonth(day.planDate)}
        </span>
        <span className={cx('text-[11px]', today ? 'text-brand font-semibold' : 'text-crash-muted')}>
          {today ? 'Today' : `Day ${day.dayNumber}`}
        </span>
      </span>
      <span className="flex flex-wrap gap-1">
        {sessions.map((session) => (
          <Chip key={session.sessionId} tone={stateTone(session.state)} className="px-1.5 text-[11px] leading-4">
            {session.chip || session.subject.short}
          </Chip>
        ))}
      </span>
    </button>
  );
}

const DOT: Record<ReturnType<typeof stateTone>, string> = {
  done: 'bg-crash-done',
  solid: 'bg-brand',
  catch: 'bg-crash-catch',
  grey: 'bg-crash-future',
};

/** Phones: one month grid per month of the plan; each day shows one dot per session. */
function MonthGrid({
  plan,
  selected,
  onSelect,
  subjectId,
}: {
  plan: FullPlan;
  selected: number;
  onSelect: (day: number) => void;
  subjectId: number | null;
}) {
  const months = useMemo(() => {
    const byMonth = new Map<string, PlanDay[]>();
    for (const day of plan.days) {
      const key = day.planDate.slice(0, 7);
      byMonth.set(key, [...(byMonth.get(key) ?? []), day]);
    }
    return [...byMonth.values()];
  }, [plan.days]);
  const todayNumber = plan.plan.dayNumber;
  return (
    <div className="flex flex-col gap-6">
      {months.map((days) => {
        const lead = mondayIndex(days[0]!.planDate);
        return (
          <section key={days[0]!.planDate} aria-label={monthName(days[0]!.planDate)}>
            <h3 className="text-crash-ink m-0 mb-3 text-[18px] font-semibold">{monthName(days[0]!.planDate)}</h3>
            <div className="grid grid-cols-7 gap-y-2 text-center">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((name, i) => (
                <span key={i} aria-hidden className="text-crash-muted pb-1 text-[13px] font-medium">
                  {name}
                </span>
              ))}
              {Array.from({ length: lead }, (_, i) => (
                <span key={`lead-${i}`} aria-hidden />
              ))}
              {days.map((day) => {
                const isToday = day.dayNumber === todayNumber;
                const isSelected = day.dayNumber === selected;
                const sessions = shown(day, subjectId);
                return (
                  <button
                    key={day.dayNumber}
                    type="button"
                    onClick={() => onSelect(day.dayNumber)}
                    aria-pressed={isSelected}
                    aria-label={`Day ${day.dayNumber}, ${dayAndDate(day.planDate)}${isToday ? ', today' : ''}`}
                    className={cx(
                      'mx-auto flex h-14 w-12 flex-col items-center justify-center gap-1 rounded-[10px]',
                      isToday ? 'bg-brand text-on-brand' : isSelected ? 'border-crash-ink border-2' : '',
                      subjectId !== null && sessions.length === 0 && !isToday && 'opacity-40',
                    )}
                  >
                    <span
                      className={cx(
                        'text-[16px] font-semibold',
                        !isToday && (day.locked ? 'text-crash-muted' : 'text-crash-ink'),
                      )}
                    >
                      {dayOfMonth(day.planDate)}
                    </span>
                    <span className="flex min-h-1.5 gap-0.5" aria-hidden>
                      {sessions.map((session) => (
                        <span
                          key={session.sessionId}
                          className={cx(
                            'size-1.5 rounded-full',
                            isToday ? 'bg-surface' : DOT[stateTone(session.state)],
                          )}
                        />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** Chip colours, then the subject short names ("Ma Maths · Sc Science · SS Social Science"). */
function Legend({ filters }: { filters: SubjectFilter[] }) {
  const items: [ReturnType<typeof stateTone>, string][] = [
    ['done', 'Done'],
    ['solid', 'Today'],
    ['catch', 'To catch up'],
    ['grey', 'Coming up'],
  ];
  return (
    <ul className="m-0 mt-3 flex list-none flex-wrap items-center gap-x-5 gap-y-2 p-0 pl-14">
      {items.map(([tone, label]) => (
        <li key={label} className="text-crash-body flex items-center gap-2 text-[14px]">
          <Chip tone={tone} className="px-1.5 text-[11px] leading-4">
            {filters[0]?.subject.short || 'Ma'}
          </Chip>
          {label}
        </li>
      ))}
      {filters.length > 0 && (
        <li className="text-crash-body text-[14px]">
          {filters.map(({ subject }) => `${subject.short} ${subject.name}`).join(' · ')}
        </li>
      )}
    </ul>
  );
}

/**
 * The selected day: when it opens and its sessions (padlocks on future days), each linking to its session. Phones
 * (`compact`): one line per session ("Maths · Learn · Triangles") and the dot key.
 */
function DayPanel({ dayNumber, compact }: { dayNumber: number; compact: boolean }) {
  const { exam } = useCrash();
  const day = useDay(dayNumber);
  if (day.isPending) return <LoadingBlock label="Loading the day" className="rounded-lg p-5" />;
  if (day.isError) return <ErrorBlock error={day.error} onRetry={() => void day.refetch()} />;
  const detail = day.data;
  const subjects = new Set(detail.sessions.map((s) => s.subject.subjectId)).size;
  const status = detail.locked ? (
    <Chip>{detail.opensInDays === 1 ? 'Opens tomorrow' : `Opens in ${detail.opensInDays} days`}</Chip>
  ) : (
    <Chip tone={stateTone(detail.state)}>{dayStateLabel(detail.state)}</Chip>
  );

  if (compact) {
    return (
      <section
        aria-label={`Day ${detail.dayNumber}`}
        className="border-crash-line -mx-4 flex flex-col gap-3 border-t px-4 pt-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-crash-ink m-0 text-[17px] font-semibold">
            {dayAndDate(detail.planDate)} · Day {detail.dayNumber}
          </h3>
          {status}
        </div>
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {detail.sessions.map((session) => (
            <li key={session.sessionId}>
              <SessionLink
                href={sessionOnDayHref(exam, session)}
                locked={session.locked}
                className="flex items-start gap-3"
              >
                <SubjectIcon subject={session.subject} size="sm" tone="muted" />
                <span className="text-crash-ink min-w-0 flex-1 text-[16px] leading-6">
                  {session.subject.name} · {stepLabel(session.step)}
                </span>
                {session.locked ? (
                  <Padlock />
                ) : (
                  <ChevronRight aria-hidden className="text-crash-muted size-4 shrink-0" />
                )}
              </SessionLink>
            </li>
          ))}
        </ul>
        <p className="text-crash-muted m-0 text-[13px] font-medium">
          Each dot is one session. Today is filled, catch-up dots are amber.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label={`Day ${detail.dayNumber}`}
      className="bg-canvas border-crash-line flex flex-col gap-3 rounded-lg border p-4 md:p-6"
    >
      <div className="flex flex-wrap items-center gap-2">{status}</div>
      <SerifTitle as="h3" className="text-[22px] leading-8 md:text-[26px]">
        {longDate(detail.planDate)} · Day {detail.dayNumber}
      </SerifTitle>
      <p className="text-crash-muted m-0 text-[15px]">
        {subjects} {subjects === 1 ? 'subject' : 'subjects'}
        {detail.minutes > 0 && ` · about ${duration(detail.minutes)}`}
      </p>
      <ul className="m-0 flex list-none flex-col p-0">
        {detail.sessions.map((session) => (
          <li key={session.sessionId} className="border-crash-line border-t">
            <SessionLink
              href={sessionOnDayHref(exam, session)}
              locked={session.locked}
              className="flex items-center gap-3 py-3"
            >
              <SubjectIcon subject={session.subject} size="sm" tone="muted" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-crash-ink text-[16px] font-semibold">{session.subject.name}</span>
                <span className="text-crash-muted text-[13px]">
                  {[stepLabel(session.step), session.summary].filter(Boolean).join(' · ')}
                </span>
              </span>
              {session.locked ? <Padlock /> : <ChevronRight aria-hidden className="text-crash-muted size-4" />}
            </SessionLink>
          </li>
        ))}
      </ul>
      {detail.locked && (
        <p className="border-crash-line text-crash-muted m-0 border-t pt-3 text-[13px] font-medium">
          Preview only. Each session opens at 12 AM on its day.
        </p>
      )}
    </section>
  );
}

/** A session row of the day panel: a link once its day is open; a future day's row can't be opened (user, 2026-12-01). */
function SessionLink({
  href,
  locked,
  className,
  children,
}: {
  href: string;
  locked: boolean;
  className: string;
  children: ReactNode;
}) {
  if (locked) {
    return (
      <div className={className} aria-disabled="true">
        {children}
      </div>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

const dayStateLabel = (state: CrashState) =>
  state === 'done'
    ? 'Done'
    : state === 'today' || state === 'in_progress'
      ? 'Today'
      : state === 'catch_up' || state === 'missed'
        ? 'To catch up'
        : 'Coming up';
