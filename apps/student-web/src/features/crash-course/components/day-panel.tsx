'use client';

import { cx, Dialog, DialogClose, DialogContent, DialogTitle } from '@prepzy/design-system';
import { ChevronRight, CircleCheck, X } from 'lucide-react';
import Link from 'next/link';
import type { SessionWithItems } from '../api';
import { longDate } from '../format';
import { useCrash, useDay } from '../hooks';
import { buttonClass, ErrorBlock, Eyebrow, LoadingBlock, Padlock, SubjectIcon } from './kit';
import { continueHref, sessionOnDayHref } from './links';

/**
 * A day of the week strip (design 2026-12-02), opened by tapping its tile instead of going to the full calendar: a
 * drawer on the right (desktop) / bottom sheet (phones). "Tomorrow · Day 21" / "Day 19", the date, a chip (Opens at
 * 12 AM · Opens in 33 days · 1 of 2 done), today's "2 subjects left today" note on a future day, the day's subjects
 * (done tick, "In catch up", Exam / Revise chips, padlock when locked), and Open {subject} / Back to today.
 */
export function DayPanel({ dayNumber, onClose }: { dayNumber: number | null; onClose: () => void }) {
  return (
    <Dialog open={dayNumber !== null} onOpenChange={(open) => !open && onClose()}>
      {dayNumber !== null && (
        <DialogContent
          aria-describedby={undefined}
          className={cx(
            'font-crash-sans flex flex-col gap-0 p-0',
            // phones: bottom sheet
            'top-auto bottom-0 left-0 max-h-[85dvh] w-full max-w-none transform-none rounded-none rounded-t-[24px] pb-[max(16px,env(safe-area-inset-bottom))]',
            // desktop: drawer on the right, full height
            'md:top-0 md:right-0 md:bottom-0 md:left-auto md:h-dvh md:max-h-none md:w-[440px] md:rounded-none md:pb-6',
          )}
        >
          <DayPanelBody dayNumber={dayNumber} onClose={onClose} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function DayPanelBody({ dayNumber, onClose }: { dayNumber: number; onClose: () => void }) {
  const { exam, today } = useCrash();
  const day = useDay(dayNumber);
  const todayNumber = today.plan.dayNumber;
  const leftToday = today.todaySessions.filter((s) => s.state !== 'done').length;
  const eyebrow =
    dayNumber === todayNumber
      ? `Today · Day ${dayNumber}`
      : dayNumber === todayNumber + 1
        ? `Tomorrow · Day ${dayNumber}`
        : `Day ${dayNumber}`;

  const header = (title: string | null) => (
    <div className="flex items-start justify-between gap-3 px-5 pt-3 md:px-6 md:pt-6">
      <div className="flex min-w-0 flex-col gap-1">
        <Eyebrow className="md:text-[14px]">{eyebrow}</Eyebrow>
        <DialogTitle className="font-crash-serif text-crash-ink m-0 text-[26px] leading-tight font-semibold md:text-[28px]">
          {title ?? `Day ${dayNumber}`}
        </DialogTitle>
      </div>
      <DialogClose
        aria-label="Close"
        className="border-crash-line text-crash-ink hover:bg-canvas flex size-11 shrink-0 items-center justify-center rounded-full border"
      >
        <X aria-hidden className="size-5" />
      </DialogClose>
    </div>
  );
  const grabber = (
    <div className="flex justify-center pt-2.5 md:hidden" aria-hidden>
      <span className="bg-crash-line h-1 w-9 rounded-full" />
    </div>
  );

  if (day.isPending) {
    return (
      <>
        {grabber}
        {header(null)}
        <LoadingBlock label="Loading the day" className="px-5 py-6 md:px-6" />
      </>
    );
  }
  if (day.isError) {
    return (
      <>
        {grabber}
        {header(null)}
        <div className="px-5 md:px-6">
          <ErrorBlock error={day.error} onRetry={() => void day.refetch()} />
        </div>
      </>
    );
  }

  const data = day.data;
  const future = data.locked || dayNumber > todayNumber;
  const done = data.sessions.filter((s) => s.state === 'done').length;
  const total = data.sessions.length;
  const chip = future
    ? data.opensInDays > 1
      ? { label: `Opens in ${data.opensInDays} days`, tone: 'grey' as const }
      : { label: 'Opens at 12 AM', tone: 'grey' as const }
    : total > 0
      ? {
          label: `${done} of ${total} done`,
          tone:
            done === total
              ? ('done' as const)
              : done > 0 || dayNumber < todayNumber
                ? ('catch' as const)
                : ('grey' as const),
        }
      : null;
  const open = future ? undefined : data.sessions.find((s) => s.state !== 'done');
  const showLeftToday = future && leftToday > 0;

  return (
    <>
      {grabber}
      {header(longDate(data.planDate))}
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-3 md:px-6">
        {chip && (
          <span
            className={cx(
              'self-start rounded-[8px] px-2.5 py-1 text-[13px] font-medium md:text-[14px]',
              chip.tone === 'done'
                ? 'bg-crash-done-soft text-crash-done'
                : chip.tone === 'catch'
                  ? 'bg-crash-catch-soft text-crash-catch'
                  : 'bg-crash-chip text-crash-ink',
            )}
          >
            {chip.label}
          </span>
        )}
        {showLeftToday && (
          <p className="bg-crash-catch-soft text-crash-catch m-0 rounded-[12px] px-4 py-3 text-[15px] font-medium">
            {leftToday} {leftToday === 1 ? 'subject' : 'subjects'} left today
          </p>
        )}
        {total === 0 ? (
          <p className="text-crash-muted m-0 text-[15px]">Nothing planned for this day.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {data.sessions.map((session) => (
              <li key={session.sessionId} className="border-crash-line border-b last:border-b-0">
                <DayRow session={session} locked={future} onOpen={onClose} />
              </li>
            ))}
          </ul>
        )}
      </div>
      {(open || showLeftToday) && (
        <div className="px-5 pt-4 md:px-6">
          {open ? (
            <Link
              href={continueHref(exam, open)}
              onClick={onClose}
              className={buttonClass('primary', 'lg') + ' w-full'}
            >
              Open {open.subject.name}
            </Link>
          ) : (
            <button type="button" onClick={onClose} className={buttonClass('primary', 'lg') + ' w-full'}>
              Back to today
            </button>
          )}
        </div>
      )}
    </>
  );
}

/** A subject of the day: icon, name, Exam / Revise chip, then done tick, "In catch up", a padlock or a chevron. */
function DayRow({ session, locked, onOpen }: { session: SessionWithItems; locked: boolean; onOpen: () => void }) {
  const { exam } = useCrash();
  const stepChip =
    session.step === 'paper' ? (
      <span className="bg-brand text-on-brand rounded-full px-2.5 py-0.5 text-[13px] font-semibold">Exam</span>
    ) : session.step === 'revise' || session.step === 'subject_revise' ? (
      <span className="bg-crash-chip text-crash-muted rounded-full px-2.5 py-0.5 text-[13px] font-medium">Revise</span>
    ) : null;
  const end = locked ? (
    <Padlock />
  ) : session.state === 'done' ? (
    <CircleCheck aria-label="Done" className="text-crash-done size-5 shrink-0" />
  ) : session.state === 'catch_up' ? (
    <span className="bg-crash-catch-soft text-crash-catch rounded-full px-2.5 py-0.5 text-[13px] font-medium">
      In catch up
    </span>
  ) : (
    <ChevronRight aria-hidden className="text-crash-muted size-5 shrink-0" />
  );
  const body = (
    <>
      <SubjectIcon subject={session.subject} size="sm" tone="done" />
      <span className="text-crash-ink min-w-0 flex-1 truncate text-[16px] font-medium md:text-[17px]">
        {session.subject.name}
      </span>
      {stepChip}
      {end}
    </>
  );
  if (locked) {
    return (
      <div className="flex items-center gap-3 py-3.5" aria-label={`${session.subject.name}, locked`}>
        {body}
      </div>
    );
  }
  return (
    <Link href={sessionOnDayHref(exam, session)} onClick={onOpen} className="flex items-center gap-3 py-3.5">
      {body}
    </Link>
  );
}
