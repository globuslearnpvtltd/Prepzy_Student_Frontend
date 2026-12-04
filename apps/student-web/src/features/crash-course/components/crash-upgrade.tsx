'use client';

import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@prepzy/design-system';
import { Check } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useActivePlan } from '@/features/auth';
import type { ExamConfig } from '@/shared/config/exams';
import { routes } from '@/shared/config/routes';
import { TOP_DIALOG, useUpgradeTarget } from '@/shared/layout/limit-dialog';
import type { ApiError } from '@/shared/lib/errors';
import { longDateYear, rupees } from '../format';
import { useCrash, useToday } from '../hooks';
import { buttonClass } from './kit';

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

/** "Basic covers 1 question set a day. This is your second today. It opens again at 5 AM." from the 429's details. */
export function limitLine(details: unknown): string {
  const d = (details && typeof details === 'object' ? details : {}) as { limit?: unknown; used?: unknown };
  const limit = Number(d.limit);
  const used = Number(d.used);
  const parts: string[] = [];
  if (Number.isFinite(limit) && limit > 0) {
    parts.push(`Basic covers ${limit} question ${limit === 1 ? 'set' : 'sets'} a day.`);
    const nth = Number.isFinite(used) ? ORDINALS[used] : undefined;
    if (nth) parts.push(`This is your ${nth} today.`);
  } else {
    parts.push("You've used today's Basic sets.");
  }
  parts.push('It opens again at 5 AM.');
  return parts.join(' ');
}

/**
 * "Today's Basic limit is used" (design 2026-12-01): a bottom sheet on phones, a dialog on desktop. The line from the
 * 429, the Topper offer ("Topper · ₹999, till 30 Apr 2027" · no daily limit), Buy Topper and "Do it tomorrow".
 */
/** Crash sheets: a dialog on desktop, a bottom sheet on phones, above everything (TOP_DIALOG). */
const SHEET_CLASS =
  TOP_DIALOG.className +
  ' font-crash-sans flex flex-col gap-4 p-5 max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:w-full max-md:max-w-none max-md:transform-none max-md:rounded-none max-md:rounded-t-[24px] max-md:pb-[max(20px,env(safe-area-inset-bottom))] md:p-7';

function CrashLimitSheet({
  exam,
  classId,
  error,
  close,
}: {
  exam: ExamConfig;
  classId: number | null;
  error: ApiError;
  close: () => void;
}) {
  const today = useToday(exam, classId);
  const sub = today.data?.subscription;
  const price = sub?.topperPrice ?? null;
  const href = routes.plansPurchase(exam.slug, classId ? { CLASSID: classId } : undefined);
  return (
    <DialogContent overlayClassName={TOP_DIALOG.overlayClassName} className={SHEET_CLASS}>
      <div className="flex justify-center md:hidden" aria-hidden>
        <span className="bg-crash-line h-1 w-9 rounded-full" />
      </div>
      <DialogTitle className="font-crash-serif text-crash-ink m-0 text-[24px] leading-tight font-semibold">
        Today&apos;s Basic limit is used
      </DialogTitle>
      <DialogDescription className="text-crash-muted m-0 text-[16px] leading-6">
        {limitLine(error.details)}
      </DialogDescription>
      <div className="bg-canvas border-crash-line flex flex-col gap-1 rounded-[14px] border p-4">
        <p className="text-crash-ink m-0 text-[16px] font-semibold">
          Topper{price ? ` · ${rupees(price)}` : ''}
          {sub?.accessEndDate ? `, till ${longDateYear(sub.accessEndDate)}` : ''}
        </p>
        <p className="text-crash-muted m-0 text-[15px] leading-6">
          No daily limit, so catch-up and today&apos;s plan never block each other.
        </p>
      </div>
      <Link href={href} onClick={close} className={buttonClass('buy', 'lg') + ' w-full'}>
        {price ? `Buy Topper · ${rupees(price)}` : 'Buy Topper'}
      </Link>
      <DialogClose className="text-brand mx-auto py-1 text-[17px] font-semibold">Do it tomorrow</DialogClose>
    </DialogContent>
  );
}

/**
 * On crash course pages a plan limit (429) opens the crash sheet above, whose Buy Topper goes to the crash Topper of
 * the program on screen (/purchase?exam={slug}&CLASSID={program}).
 */
export function useCrashUpgrade(exam: ExamConfig) {
  const plan = useActivePlan(exam);
  const classId = plan.data?.classId ?? null;
  const setTarget = useUpgradeTarget((state) => state.set);
  const view = useMemo(
    () =>
      function CrashLimitView(props: { error: ApiError; close: () => void }) {
        return <CrashLimitSheet exam={exam} classId={classId} {...props} />;
      },
    [exam, classId],
  );
  useEffect(() => {
    setTarget({
      href: routes.plansPurchase(exam.slug, classId ? { CLASSID: classId } : undefined),
      label: 'Buy Topper',
      title: "Today's Basic limit is used",
      view,
    });
    return () => setTarget(null);
  }, [exam.slug, classId, setTarget, view]);
}

const offerKey = (examId: number, classId: number) => `prepzy-crash-topper-offer-${examId}-${classId}`;

/** What Topper adds over Basic (same lines as the plan card and the limit sheet). */
const TOPPER_POINTS = [
  'No daily limit on question sets',
  'Catch up on the sessions you missed',
  'Previous year exams and mock papers',
] as const;

/**
 * The Topper offer on a Basic student's dashboard (user, 2026-12-04): opens once a day per program (this browser,
 * `localStorage`), "Upgrade to Topper · ₹999" → the common purchase page with the program preselected, "Maybe later"
 * closes it. Topper students never see it.
 */
export function TopperOffer() {
  const { exam, classId, today } = useCrash();
  const { subscription } = today;
  const basic = subscription.tier === 'basic';
  const key = offerKey(exam.examId, classId);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!basic) return;
    try {
      if (localStorage.getItem(key) === today.today) return;
      localStorage.setItem(key, today.today);
    } catch {
      // Private mode: shown on every visit.
    }
    setOpen(true);
  }, [basic, key, today.today]);
  if (!basic) return null;
  const price = subscription.topperPrice;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent overlayClassName={TOP_DIALOG.overlayClassName} className={SHEET_CLASS}>
        <div className="flex justify-center md:hidden" aria-hidden>
          <span className="bg-crash-line h-1 w-9 rounded-full" />
        </div>
        <DialogTitle className="font-crash-serif text-crash-ink m-0 text-[24px] leading-tight font-semibold">
          Upgrade to Topper
        </DialogTitle>
        <DialogDescription className="text-crash-muted m-0 text-[16px] leading-6">
          You&apos;re on Basic: today&apos;s plan, with a daily limit. Topper opens everything till your boards.
        </DialogDescription>
        <ul className="bg-canvas border-crash-line m-0 flex list-none flex-col gap-2.5 rounded-[14px] border p-4">
          {TOPPER_POINTS.map((point) => (
            <li key={point} className="text-crash-ink flex items-start gap-2.5 text-[15px] leading-6">
              <Check aria-hidden className="text-crash-done mt-1 size-4 shrink-0" />
              {point}
            </li>
          ))}
        </ul>
        <Link
          href={topperPurchaseHref(exam, classId)}
          onClick={() => setOpen(false)}
          className={buttonClass('buy', 'lg') + ' w-full'}
        >
          {price ? `Upgrade to Topper · ${rupees(price)}` : 'Upgrade to Topper'}
        </Link>
        {subscription.accessEndDate && (
          <p className="text-crash-muted m-0 -mt-1 text-center text-[13px]">
            One payment, valid till {longDateYear(subscription.accessEndDate)}. No refunds.
          </p>
        )}
        <DialogClose className="text-brand mx-auto py-1 text-[17px] font-semibold">Maybe later</DialogClose>
      </DialogContent>
    </Dialog>
  );
}

const topperPurchaseHref = (exam: Pick<ExamConfig, 'slug'>, classId: number) =>
  routes.plansPurchase(exam.slug, { CLASSID: classId });
