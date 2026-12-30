'use client';

import { cx } from '@prepzy/design-system';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { ArrowRight, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { dppHref, SubjectBadge, subjectColors, subjectLabel, subjectLetter } from '@/features/dashboard';
import { usePickedClass } from '@/features/exam-engine';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import { useMediaQuery } from '@/shared/hooks/use-media-query';
import { libraryApi, subjectDppsQuery, type SubjectDpp } from './api';
import { EmptyState, GridSkeleton, LoadError, pad2 } from './kit';

// CUET Daily DPPs: one paper per subject a day, no timer. Desktop: subject tabs, the picked paper and a month of past
// days. Phones: today's summary, a week strip and the picked day's papers.

/* ---------------------------------- days ---------------------------------- */

/** Days are local YYYY-MM-DD, as the API takes them. */
const isoOf = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const dateOf = (day: string) => new Date(`${day}T00:00:00`);
const addDays = (day: string, n: number) => {
  const d = dateOf(day);
  d.setDate(d.getDate() + n);
  return isoOf(d);
};
/** Weeks run Monday to Sunday. */
const mondayOf = (day: string) => addDays(day, -((dateOf(day).getDay() + 6) % 7));
const format = (day: string, options: Intl.DateTimeFormatOptions) => dateOf(day).toLocaleDateString('en-GB', options);
const shortDay = (day: string) =>
  `${format(day, { weekday: 'short' })} ${format(day, { day: 'numeric', month: 'short' })}`;

/** Each day's paper of every subject from `from` to `to`, and how far the student got. */
function useCalendar(from: string, to: string) {
  const exam = useExam();
  const { classId } = usePickedClass();
  return useQuery({
    queryKey: ['test-library', exam.slug, 'dpp-calendar', classId, from, to],
    queryFn: () => libraryApi.dppCalendar(exam, classId!, from, to),
    enabled: classId !== null,
  });
}

/* --------------------------------- papers --------------------------------- */

const isDone = (dpp: SubjectDpp) => dpp.attempt?.status === 'submitted';
const isPaused = (dpp: SubjectDpp) => dpp.attempt?.status === 'in_progress';

type Progress = 'done' | 'paused' | 'missed' | 'open';
/** A past day's paper not yet submitted is missed, but still open. */
const progressOf = (dpp: SubjectDpp, past: boolean): Progress =>
  isDone(dpp) ? 'done' : isPaused(dpp) ? 'paused' : past ? 'missed' : 'open';

const statusText = (dpp: SubjectDpp, progress: Progress) =>
  ({
    done: `Done · ${dpp.correct ?? dpp.attempted}/${dpp.questionCount}`,
    paused: `${dpp.attempted} of ${dpp.questionCount} done`,
    missed: 'Missed · still open',
    open: `${dpp.questionCount} questions`,
  })[progress];

const STATUS_TONE: Record<Progress, string> = {
  done: 'text-cuet-done-ink font-semibold',
  paused: 'text-brand-700 font-semibold',
  missed: 'text-cuet-paused font-semibold',
  open: 'text-neutral-625',
};

/** "6 subjects · 8 questions each · no timer" */
const todayLine = (todays: SubjectDpp[]) =>
  todays[0]
    ? `${todays.length} subject${todays.length === 1 ? '' : 's'} · ${todays[0].questionCount} questions each · no timer`
    : 'Today’s DPPs aren’t out yet. Check back soon.';

/** The paper to carry on with: the paused one, else the first not done. */
const nextOf = (dpps: SubjectDpp[]) => dpps.find(isPaused) ?? dpps.find((dpp) => !isDone(dpp));

/* ---------------------------------- page ---------------------------------- */

interface HubProps {
  today: string;
  day: string;
  onDay: (day: string) => void;
  todays: SubjectDpp[];
  /** The picked day's papers. */
  dpps: UseQueryResult<SubjectDpp[]>;
}

export function CuetDailyPractice() {
  const exam = useExam();
  const { classId, classPending } = usePickedClass();
  const today = isoOf(new Date());
  const [day, setDay] = useState(today);
  const todays = useQuery(subjectDppsQuery(exam, classId));
  const dpps = useQuery(subjectDppsQuery(exam, classId, day === today ? undefined : day));
  const desktop = useMediaQuery('(min-width: 1024px)');
  if (todays.isError) return <LoadError error={todays.error} />;
  if (classPending || todays.isLoading) return <GridSkeleton />;
  const props: HubProps = { today, day, onDay: setDay, todays: todays.data ?? [], dpps };
  return desktop ? <DesktopHub {...props} /> : <PhoneHub {...props} />;
}

/* --------------------------------- desktop -------------------------------- */

function DesktopHub({ today, day, onDay, todays, dpps }: HubProps) {
  const [picked, setPicked] = useState<string | null>(null);
  const list = dpps.data ?? [];
  // The picked subject stays picked from day to day; until then, the paper to carry on with.
  const current = list.find((dpp) => dpp.subjectId === picked) ?? nextOf(list) ?? list[0];
  return (
    <div className="flex flex-col gap-6">
      <Hero todays={todays} />
      {dpps.isError ? (
        <LoadError error={dpps.error} />
      ) : dpps.isLoading ? (
        <GridSkeleton />
      ) : list.length ? (
        <ul aria-label="Subjects" className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
          {list.map((dpp) => (
            <SubjectTab
              key={dpp.dppId}
              dpp={dpp}
              past={day < today}
              selected={dpp === current}
              onSelect={() => setPicked(dpp.subjectId)}
            />
          ))}
        </ul>
      ) : (
        <EmptyState title={`No DPPs on ${shortDay(day)}`} text="Pick another day." />
      )}
      <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {current && <PaperCard dpp={current} day={day} today={today} />}
          <AskSocrates />
        </div>
        <MonthCalendar today={today} day={day} onDay={onDay} subject={current ?? null} />
      </div>
    </div>
  );
}

const CHECKLIST = [
  { state: 'done', width: 150 },
  { state: 'done', width: 120 },
  { state: 'pending', width: 170 },
  { state: 'empty', width: 110 },
  { state: 'empty', width: 140 },
] as const;

/** "Today's DPPs" on grid paper, with formulas and a half-ticked checklist. */
function Hero({ todays }: { todays: SubjectDpp[] }) {
  return (
    <section
      aria-labelledby="dpp-title"
      className="border-brand-175 bg-surface relative h-[232px] overflow-hidden rounded-[24px] border"
    >
      <div
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(90deg,rgb(255_255_255/0.92)_35%,transparent_92%),radial-gradient(circle_425px_at_88%_18%,rgb(255_170_62/0.18),transparent),linear-gradient(rgb(61_52_139/0.05)_1px,transparent_1px),linear-gradient(90deg,rgb(61_52_139/0.05)_1px,transparent_1px)] bg-[size:auto,auto,48px_48px,48px_48px]"
      />
      <div aria-hidden className="max-xl:hidden">
        <span className="text-brand-700/18 absolute top-6 left-[41%] -rotate-[8deg] text-[22px] font-semibold">
          V = IR
        </span>
        <span className="text-accent-400/45 absolute top-[161px] left-[46%] rotate-6 text-[22px] font-semibold">
          a² + b² = c²
        </span>
        <Image
          src="/illustrations/cuet/dpp-arrow.svg"
          alt=""
          width={120}
          height={28}
          className="absolute top-[86px] left-[51%] -rotate-[14deg]"
        />
      </div>
      <div
        aria-hidden
        className="bg-neutral-0/85 absolute top-4 right-10 w-[280px] rotate-2 rounded-[16px] px-6 py-5 shadow-[0_6px_18px_rgb(61_52_139/0.1)]"
      >
        <span className="bg-accent-400/45 absolute -top-2.5 left-1/2 h-5 w-[72px] -translate-x-1/2 -rotate-3 rounded-[4px]" />
        <span className="flex flex-col gap-3">
          {CHECKLIST.map(({ state, width }, index) => (
            <span key={index} className="flex items-center gap-3">
              <span
                className={cx(
                  'flex size-5 shrink-0 items-center justify-center rounded-[6px] border-2',
                  state === 'done' && 'border-cuet-done bg-success-400/12',
                  state === 'pending' && 'border-accent-400 bg-accent-400/18',
                  state === 'empty' && 'border-cuet-check-line',
                )}
              >
                {state === 'done' && <Check className="text-cuet-done size-3.5" strokeWidth={3} />}
              </span>
              <span className="bg-brand-700/12 h-2 rounded-full" style={{ width }} />
            </span>
          ))}
        </span>
      </div>
      <div className="relative flex flex-col items-start gap-3 px-10 pt-[54px]">
        <span className="bg-brand-700/8 text-brand-700 flex h-7 items-center rounded-full px-3 text-[13px] font-semibold">
          Daily practice
        </span>
        <h1 id="dpp-title" className="text-[36px] leading-[44px] font-bold text-neutral-900">
          Today’s DPPs
        </h1>
        <p className="text-cuet-text text-[17px] leading-[26px]">{todayLine(todays)}</p>
      </div>
    </section>
  );
}

function SubjectTab({
  dpp,
  past,
  selected,
  onSelect,
}: {
  dpp: SubjectDpp;
  past: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const progress = progressOf(dpp, past);
  const fill = progress === 'done' ? 100 : (dpp.attempted / (dpp.questionCount || 1)) * 100;
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        className={cx(
          'flex h-[116px] w-full flex-col justify-between rounded-[18px] border p-3.5 text-left transition-colors',
          selected
            ? 'bg-brand-700 border-brand-700 shadow-[0_12px_12px_rgb(61_52_139/0.25)]'
            : 'bg-surface border-advantage-card-line hover:border-brand-175',
        )}
      >
        <span className="flex min-w-0 items-center gap-3">
          <SubjectBadge name={dpp.subjectName} onBrand={selected} className="text-md size-11 rounded-[12px]" />
          <span className="flex min-w-0 flex-col">
            <span
              className={cx(
                'text-md truncate leading-[22px] font-semibold',
                selected ? 'text-on-brand' : 'text-neutral-900',
              )}
            >
              {subjectLabel(dpp.subjectName)}
            </span>
            {dpp.chapter && (
              <span className={cx('truncate text-xs', selected ? 'text-on-brand/75' : 'text-cuet-muted')}>
                {dpp.chapter}
              </span>
            )}
          </span>
        </span>
        <span className="flex flex-col gap-2">
          <span className={cx('text-xs', selected ? 'text-on-brand/85 font-semibold' : STATUS_TONE[progress])}>
            {statusText(dpp, progress)}
          </span>
          <span
            className={cx(
              'block h-1.5 overflow-hidden rounded-[6px]',
              selected ? 'bg-neutral-0/22' : 'bg-advantage-card-line',
            )}
          >
            <span
              className={cx(
                'block h-full rounded-[6px]',
                selected ? 'bg-neutral-0' : progress === 'done' ? 'bg-cuet-done-ink' : 'bg-brand-700',
              )}
              style={{ width: `${fill}%` }}
            />
          </span>
        </span>
      </button>
    </li>
  );
}

/** The picked subject's paper: its chapter and a start, resume or see-result panel. */
function PaperCard({ dpp, day, today }: { dpp: SubjectDpp; day: string; today: string }) {
  const exam = useExam();
  const { tone, tint } = subjectColors(dpp.subjectName);
  const label = subjectLabel(dpp.subjectName);
  const percent = Math.round((dpp.attempted / (dpp.questionCount || 1)) * 100);
  return (
    <section
      aria-labelledby="dpp-paper"
      className="border-advantage-card-line bg-surface overflow-hidden rounded-[24px] border"
    >
      <div className="relative flex h-[120px] flex-col items-start justify-center px-8" style={{ background: tint }}>
        <span
          className="bg-neutral-0/80 flex h-7 items-center rounded-full px-3 text-[13px] font-bold"
          style={{ color: tone }}
        >
          {day === today ? 'Today' : shortDay(day)}
        </span>
        <h2 id="dpp-paper" className="pt-2.5 text-[26px] leading-[34px] font-bold text-neutral-900">
          {label} DPP
        </h2>
        <span
          aria-hidden
          className="absolute top-1/2 right-8 -translate-y-1/2 text-[96px] leading-[120px] font-bold opacity-16"
          style={{ color: tone }}
        >
          {subjectLetter(dpp.subjectName)}
        </span>
      </div>
      <div className="flex flex-col gap-6 px-8 pt-7 pb-8">
        <dl className="flex gap-4">
          <div className="bg-cuet-panel min-w-0 flex-1 rounded-[16px] px-[18px] py-4">
            <dt className="text-neutral-625 text-[13px] font-semibold">Chapter</dt>
            <dd className="truncate text-[17px] leading-6 font-semibold text-neutral-900">{dpp.chapter ?? label}</dd>
          </div>
          <div className="bg-cuet-panel w-[196px] shrink-0 rounded-[16px] px-[18px] py-4">
            <dt className="text-neutral-625 text-[13px] font-semibold">Questions</dt>
            <dd className="text-[17px] leading-6 font-semibold text-neutral-900">{dpp.questionCount} · no timer</dd>
          </div>
        </dl>
        <div className="border-brand-700 bg-cuet-panel flex items-center gap-4 rounded-[18px] border px-[22px] py-5">
          <div className="min-w-0 flex-1 text-sm font-semibold">
            {isPaused(dpp) ? (
              <>
                <p className="flex justify-between gap-4 text-neutral-900">
                  {dpp.attempted} of {dpp.questionCount} answered
                  <span className="text-brand-700 font-bold">{percent}%</span>
                </p>
                <span className="bg-brand-700/12 mt-2.5 block h-2.5 overflow-hidden rounded-full">
                  <span className="bg-brand-700 block h-full rounded-full" style={{ width: `${percent}%` }} />
                </span>
              </>
            ) : (
              <p className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                <span className="text-neutral-900">
                  {isDone(dpp) ? `Done · ${dpp.correct ?? 0}/${dpp.questionCount} right` : 'Ready when you are'}
                </span>
                <span className="text-brand-700">
                  {isDone(dpp) ? 'See your answers and why each one is right.' : 'Your answers save as you go.'}
                </span>
              </p>
            )}
          </div>
          <Link
            href={dppHref(exam.slug, dpp)}
            className="bg-brand-700 hover:bg-brand-800 text-on-brand flex h-[52px] shrink-0 items-center gap-2 rounded-[14px] px-7 text-[15px] font-semibold"
          >
            {isDone(dpp) ? 'See result' : isPaused(dpp) ? 'Resume' : 'Start'}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

function AskSocrates() {
  const exam = useExam();
  return (
    <section
      aria-labelledby="dpp-socrates"
      className="relative flex h-[88px] items-center gap-4 overflow-hidden rounded-[24px] bg-[linear-gradient(173.66deg,var(--color-brand-700)_0%,var(--color-cuet-welcome-to)_42.857%,var(--color-cuet-socrates-to)_71.429%)] pr-6 pl-[132px]"
    >
      <span
        aria-hidden
        className="absolute top-[-42px] left-[-10px] size-[200px] rounded-full bg-[radial-gradient(closest-side,rgb(255_170_62/0.35),transparent)]"
      />
      <Image
        src="/illustrations/cuet/socrates.png"
        alt=""
        aria-hidden
        width={104}
        height={104}
        className="absolute top-1.5 left-5 size-[104px] object-cover"
      />
      <div className="relative min-w-0 flex-1">
        <h2 id="dpp-socrates" className="text-on-brand text-lg font-bold">
          Ask Socrates
        </h2>
        <p className="text-on-brand/80 text-[13px]">Stuck on a DPP question? I will guide you one step at a time.</p>
      </div>
      <Link
        href={routes.doubtSolver(exam.slug)}
        className="bg-surface text-brand-700 relative flex h-11 shrink-0 items-center rounded-[14px] px-5 text-[15px] font-bold"
      >
        Ask
      </Link>
    </section>
  );
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const NAV_BUTTON =
  'border-advantage-card-line flex size-9 items-center justify-center rounded-[10px] border text-neutral-900 disabled:opacity-40';

/** "Past days": a month of the picked subject's papers, done, half done or not started. */
function MonthCalendar({
  today,
  day,
  onDay,
  subject,
}: Pick<HubProps, 'today' | 'day' | 'onDay'> & { subject: SubjectDpp | null }) {
  const [month, setMonth] = useState(() => `${day.slice(0, 7)}-01`);
  const first = dateOf(month);
  const last = isoOf(new Date(first.getFullYear(), first.getMonth() + 1, 0));
  const calendar = useCalendar(month, last);
  const lead = (first.getDay() + 6) % 7;
  const days = Array.from({ length: Number(last.slice(8)) }, (_, i) => addDays(month, i));
  const step = (months: number) => setMonth(isoOf(new Date(first.getFullYear(), first.getMonth() + months, 1)));
  const status = (date: string) =>
    calendar.data?.find((entry) => entry.date === date && entry.subjectId === subject?.subjectId);
  return (
    <section
      aria-labelledby="dpp-past"
      className="border-advantage-card-line bg-surface flex flex-col rounded-[24px] border p-6 xl:w-[440px] xl:shrink-0"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="dpp-past" className="text-lg font-bold text-neutral-900">
            Past days
          </h2>
          <p className="text-neutral-625 text-[13px]">
            Pick a day to open its {subject ? `${subjectLabel(subject.subjectName)} DPP` : 'DPPs'}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => step(-1)} aria-label="Previous month" className={NAV_BUTTON}>
            <ChevronLeft aria-hidden className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => step(1)}
            disabled={month >= `${today.slice(0, 7)}-01`}
            aria-label="Next month"
            className={NAV_BUTTON}
          >
            <ChevronRight aria-hidden className="size-3.5" />
          </button>
        </div>
      </div>
      <p className="pt-[18px] pb-3 text-center text-[15px] font-semibold text-neutral-900">
        {format(month, { month: 'long', year: 'numeric' })}
      </p>
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {WEEKDAYS.map((weekday) => (
          <span key={weekday} className="text-cuet-muted pb-1 text-xs font-semibold">
            {weekday}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} />
        ))}
        {days.map((date) => {
          const entry = status(date);
          const selected = date === day;
          return (
            <button
              key={date}
              type="button"
              onClick={() => onDay(date)}
              disabled={date > today}
              aria-pressed={selected}
              aria-label={format(date, { weekday: 'long', day: 'numeric', month: 'long' })}
              className={cx(
                'flex h-12 flex-col items-center justify-center gap-1 rounded-[12px] text-sm font-semibold',
                selected
                  ? 'bg-brand-700 text-on-brand'
                  : date > today
                    ? 'text-cuet-future'
                    : cx('bg-cuet-panel text-neutral-900', date === today && 'ring-brand-700 ring-1 ring-inset'),
              )}
            >
              {Number(date.slice(8))}
              {entry && !selected && (
                <span
                  className={cx(
                    'size-1.5 rounded-full',
                    entry.status === 'submitted' && 'bg-cuet-done',
                    entry.status === 'in_progress' && 'bg-cuet-half',
                    !entry.status && 'border-cuet-ring border',
                  )}
                />
              )}
            </button>
          );
        })}
      </div>
      <ul className="border-cuet-divider text-cuet-text mt-4 flex gap-4 border-t pt-3.5 text-xs">
        <Legend dot="bg-cuet-done">Done</Legend>
        <Legend dot="bg-cuet-half">Half done</Legend>
        <Legend dot="border-cuet-ring border">Not started</Legend>
      </ul>
    </section>
  );
}

function Legend({ dot, children }: { dot: string; children: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden className={cx('size-2 rounded-full', dot)} />
      {children}
    </li>
  );
}

/* ---------------------------------- phones --------------------------------- */

function PhoneHub({ today, day, onDay, todays, dpps }: HubProps) {
  const exam = useExam();
  const list = dpps.data ?? [];
  const next = nextOf(todays);
  const done = (papers: SubjectDpp[]) => papers.filter(isDone).length;
  const heading =
    day === today
      ? `Today, ${shortDay(day)}`
      : `${format(day, { weekday: 'long' })}, ${format(day, { day: 'numeric', month: 'short' })}`;
  return (
    <div className="flex flex-col gap-4">
      <section
        aria-labelledby="dpp-title"
        className="border-cuet-paper-line bg-cuet-paper relative overflow-hidden rounded-[24px] border px-4 py-[18px]"
      >
        <span aria-hidden className="font-caveat text-cuet-formula absolute top-2 right-4 -rotate-[8deg] text-[22px]">
          a² + b² = c²
        </span>
        <span className="bg-cuet-chip text-brand-700 flex h-[26px] w-fit items-center rounded-full px-2.5 text-[11px] font-semibold">
          Daily practice
        </span>
        <h1 id="dpp-title" className="pt-2 text-[26px] leading-8 font-bold text-neutral-900">
          Today’s DPPs
        </h1>
        <p className="text-neutral-625 text-sm leading-5">{todayLine(todays)}</p>
        {todays.length > 0 && (
          <div className="flex items-center gap-3 pt-3.5">
            <span className="bg-cuet-paper-track h-2 flex-1 overflow-hidden rounded-[8px]">
              <span
                className="bg-brand-700 block h-full rounded-[8px]"
                style={{ width: `${(done(todays) / todays.length) * 100}%` }}
              />
            </span>
            <span className="text-brand-700 text-xs font-semibold">
              {done(todays)} of {todays.length} done
            </span>
          </div>
        )}
        {next && (
          <Link
            href={dppHref(exam.slug, next)}
            className="bg-brand-700 text-on-brand mt-4 flex h-[52px] items-center justify-center gap-2 rounded-[14px] text-[15px] font-bold"
          >
            {isPaused(next) ? 'Resume' : 'Start'} {subjectLabel(next.subjectName)}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        )}
      </section>
      <WeekStrip today={today} day={day} onDay={onDay} />
      <section aria-labelledby="dpp-day" className="flex flex-col gap-3 pt-3">
        <div className="flex items-baseline justify-between gap-3 px-1">
          <h2 id="dpp-day" className="text-xl font-bold text-neutral-900">
            {heading}
          </h2>
          {list.length > 0 && (
            <p className="text-brand-700 shrink-0 text-[13px] font-semibold">
              {done(list)} of {list.length} done
            </p>
          )}
        </div>
        {dpps.isError ? (
          <LoadError error={dpps.error} />
        ) : dpps.isLoading ? (
          <GridSkeleton />
        ) : list.length ? (
          <ul className="flex flex-col gap-2.5">
            {list.map((dpp) => (
              <DayRow key={dpp.dppId} dpp={dpp} past={day < today} />
            ))}
          </ul>
        ) : (
          <p className="text-neutral-625 px-1 text-sm">No DPPs on this day.</p>
        )}
      </section>
    </div>
  );
}

/** A week of days: all done, or a past day with some missed. */
function WeekStrip({ today, day, onDay }: Pick<HubProps, 'today' | 'day' | 'onDay'>) {
  const [monday, setMonday] = useState(() => mondayOf(day));
  const sunday = addDays(monday, 6);
  const calendar = useCalendar(monday, sunday);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const sameMonth = monday.slice(0, 7) === sunday.slice(0, 7);
  const mark = (date: string) => {
    const entries = calendar.data?.filter((entry) => entry.date === date) ?? [];
    if (!entries.length) return null;
    if (entries.every((entry) => entry.status === 'submitted')) return 'bg-brand-700';
    return date < today ? 'bg-accent-400' : null;
  };
  return (
    <section aria-label="Week" className="border-advantage-card-line bg-surface rounded-[20px] border px-3.5 pt-3 pb-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMonday(addDays(monday, -7))}
          aria-label="Previous week"
          className="text-brand-700 flex size-11 items-center justify-center"
        >
          <ChevronLeft aria-hidden className="size-4" />
        </button>
        <p className="text-md font-bold text-neutral-900">
          {format(monday, sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'short' })} to{' '}
          {format(sunday, { day: 'numeric', month: 'short' })}
        </p>
        <button
          type="button"
          onClick={() => setMonday(addDays(monday, 7))}
          disabled={sunday >= today}
          aria-label="Next week"
          className="text-brand-700 flex size-11 items-center justify-center disabled:opacity-40"
        >
          <ChevronRight aria-hidden className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1.5 pt-1">
        {days.map((date) => {
          const selected = date === day;
          const dot = mark(date);
          return (
            <button
              key={date}
              type="button"
              onClick={() => onDay(date)}
              disabled={date > today}
              aria-pressed={selected}
              aria-label={format(date, { weekday: 'long', day: 'numeric', month: 'long' })}
              className={cx(
                'flex h-[74px] flex-col items-center justify-center gap-1 rounded-[14px] border disabled:opacity-40',
                selected
                  ? 'bg-brand-700 border-brand-700 text-on-brand'
                  : date === today
                    ? 'border-brand-700 bg-surface text-brand-700'
                    : 'border-advantage-card-line bg-surface text-neutral-900',
              )}
            >
              <span className="text-[11px] font-semibold opacity-70">{format(date, { weekday: 'narrow' })}</span>
              <span className="text-[17px] leading-5 font-bold">{Number(date.slice(8))}</span>
              <span className={cx('size-1.5 rounded-full', dot ?? 'invisible')} />
            </button>
          );
        })}
      </div>
      <ul className="border-cuet-divider text-cuet-text mt-3 flex gap-4 border-t pt-3 text-xs">
        <Legend dot="bg-brand-700">All done</Legend>
        <Legend dot="bg-accent-400">Some missed</Legend>
      </ul>
    </section>
  );
}

function DayRow({ dpp, past }: { dpp: SubjectDpp; past: boolean }) {
  const exam = useExam();
  const progress = progressOf(dpp, past);
  return (
    <li>
      <Link
        href={dppHref(exam.slug, dpp)}
        className={cx(
          'bg-surface flex min-h-[76px] items-center gap-3.5 rounded-[18px] border px-4 py-3.5',
          progress === 'paused' ? 'border-brand-700' : 'border-advantage-card-line',
        )}
      >
        <SubjectBadge name={dpp.subjectName} className="size-11 rounded-[13px] text-[15px]" />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-[15px] leading-5 text-neutral-900">
            <span className="font-semibold">{subjectLabel(dpp.subjectName)}</span>
            {dpp.chapter && <span className="text-cuet-muted"> · {dpp.chapter}</span>}
          </span>
          <span className={cx('flex items-center gap-1.5 text-[13px]', STATUS_TONE[progress])}>
            {progress === 'done' && (
              <span className="bg-cuet-done-ink flex size-4 items-center justify-center rounded-[5px]">
                <Check aria-hidden className="text-on-brand size-3" strokeWidth={3} />
              </span>
            )}
            {statusText(dpp, progress)}
          </span>
        </span>
        <ChevronRight aria-hidden className="text-neutral-625 size-4 shrink-0" />
      </Link>
    </li>
  );
}
