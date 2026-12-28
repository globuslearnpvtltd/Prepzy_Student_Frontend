'use client';

import { Button } from '@prepzy/design-system';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { ExamConfig } from '@/shared/config/exams';
import { routes } from '@/shared/config/routes';
import { onApiEvent } from '@/shared/lib/api-client';
import { StatusScreen } from './status-screens';

/**
 * Pages that show one book, paper or test: /learn/{course}/…, /notes/{course}, /tests/{type}/{set}, /mock-sets/{subject},
 * /pyq-sets/{subject} and a course assessment. On any other page a refused request only affects its own section.
 */
const CONTENT_PAGE = /^\/[^/]+\/((learn|notes|mock-sets|pyq-sets)\/[^/]+|tests\/[^/]+\/[^/]+)/;

export const isContentPage = (pathname: string): boolean => CONTENT_PAGE.test(pathname);

const classIdOf = (details: unknown): number | null => {
  const id = Number((details as { class_id?: unknown } | null | undefined)?.class_id);
  return Number.isInteger(id) && id > 0 ? id : null;
};

/**
 * Learn and practice pages the student hasn't bought. The backend decides (403 NO_ACTIVE_PLAN: no active plan covers the
 * course's exam and class); the page then gives way to a "not in your plan" screen that opens the purchase page on that
 * class. Leaving the page clears it, so it is checked again after buying.
 */
export function PlanGate({ exam, children }: { exam: ExamConfig; children: React.ReactNode }) {
  const pathname = usePathname() ?? '';
  const [denied, setDenied] = useState<{ classId: number | null } | null>(null);

  useEffect(() => {
    if (!isContentPage(pathname)) return;
    const stop = onApiEvent('planRequired', (error) => setDenied({ classId: classIdOf(error.details) }));
    return () => {
      stop();
      setDenied(null);
    };
  }, [pathname]);

  if (!denied) return children;
  return (
    <StatusScreen
      title="This isn't in your plan"
      description="You can open only the courses and tests of your active plans. Get a plan for this class to continue."
      action={
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild>
            <Link href={routes.plansPurchase(exam.slug, denied.classId ? { CLASSID: denied.classId } : undefined)}>
              See plans
            </Link>
          </Button>
          <Button asChild intent="outline">
            <Link href={routes.dashboard(exam.slug)}>Back to dashboard</Link>
          </Button>
        </div>
      }
    />
  );
}
