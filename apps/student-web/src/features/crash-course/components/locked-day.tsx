'use client';

import Link from 'next/link';
import { routes } from '@/shared/config/routes';
import { dayAndDate } from '../format';
import { useCrash } from '../hooks';
import { buttonClass, Card, Padlock, SerifTitle } from './kit';

/**
 * A future day's session, task or chapter opened by URL (403 DAY_LOCKED; user, 2026-12-01: future days can't be
 * entered). Points to the full calendar's preview of that day and back to today.
 */
export function LockedDay({ day }: { day: { dayNumber: number; planDate: string } }) {
  const { exam } = useCrash();
  const title = day.dayNumber > 0 ? `Day ${day.dayNumber} hasn't opened yet` : "This day hasn't opened yet";
  const calendar =
    day.dayNumber > 0 ? `${routes.crashPlan(exam.slug)}?day=${day.dayNumber}` : routes.crashPlan(exam.slug);
  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-5">
      <Card className="flex flex-col items-start gap-3 p-6 md:p-10" role="status">
        <Padlock label="Locked" className="size-6" />
        <SerifTitle as="h1" className="text-[26px] leading-[1.2] md:text-[32px]">
          {title}
        </SerifTitle>
        <p className="text-crash-body m-0 text-[16px] leading-6">
          {day.planDate ? `It opens on ${dayAndDate(day.planDate)} at 12 AM.` : 'Each day opens at 12 AM on its date.'}{' '}
          You can see what it holds in the full calendar.
        </p>
        <div className="mt-2 flex flex-wrap gap-3">
          <Link href={routes.dashboard(exam.slug)} className={buttonClass('primary')}>
            Back to today
          </Link>
          <Link href={calendar} className={buttonClass('outline')}>
            Full calendar
          </Link>
        </div>
      </Card>
    </div>
  );
}
