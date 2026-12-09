'use client';

import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@prepzy/design-system';
import { X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useActivePlan } from '@/features/auth';
import type { ExamConfig } from '@/shared/config/exams';
import { routes } from '@/shared/config/routes';
import { TOP_DIALOG, useUpgradeTarget } from '@/shared/layout/limit-dialog';
import type { ApiError } from '@/shared/lib/errors';
import { longDateYear, rupees } from '../format';
import { useCrash, useToday } from '../hooks';
import { TOPPER_COMPARISON } from '../topper-comparison';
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

/** The Topper offer: a 448px dialog on desktop, a scrolling bottom sheet on phones (no padding: the body pads itself). */
const OFFER_CLASS =
  TOP_DIALOG.className +
  ' font-crash-sans flex max-h-[92dvh] flex-col gap-0 overflow-y-auto p-0 max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:w-full max-md:max-w-none max-md:transform-none max-md:rounded-none max-md:rounded-t-[24px] max-md:pb-[max(16px,env(safe-area-inset-bottom))] md:max-w-[448px] md:rounded-[20px]';

const offerKey = (examId: number, classId: number) => `prepzy-crash-topper-offer-${examId}-${classId}`;

/** "Class 10 Crash Course" → "Class 10" for the offer's eyebrow (the exam already says crash course). */
export const programShortName = (className: string) =>
  className.replace(/\s*crash course\s*$/i, '').trim() || className;

/**
 * The Topper offer on a Basic student's dashboard (user, 2026-12-04; design 2026-12-07): opens once a day per program
 * (this browser, `localStorage`, written when it is closed). Eyebrow "{brand} · {class} · you are on Basic", the Basic vs Topper table, the price
 * card, "Upgrade to Topper · ₹999" → the common purchase page with the program preselected, "Not now". A dialog with ✕
 * on desktop, a bottom sheet on phones. Topper students never see it.
 */
export function TopperOffer() {
  const { exam, classId, className, today } = useCrash();
  const { subscription, plan } = today;
  const basic = subscription.tier === 'basic';
  const key = offerKey(exam.examId, classId);
  const [open, setOpenState] = useState(false);
  // Shown until the student closes it (✕, Not now, outside, Escape) or taps Upgrade; only then does today count as
  // seen. Marking it when it opened lost it whenever the dashboard re-mounted at once (e.g. right after sign-up).
  useEffect(() => {
    if (!basic) return;
    try {
      if (localStorage.getItem(key) === today.today) return;
    } catch {
      // Private mode: shown on every visit.
    }
    setOpenState(true);
  }, [basic, key, today.today]);
  const setOpen = (next: boolean) => {
    if (!next) {
      try {
        localStorage.setItem(key, today.today);
      } catch {
        // Private mode: nothing to remember.
      }
    }
    setOpenState(next);
  };
  if (!basic) return null;
  const price = subscription.topperPrice;
  const planName = plan.totalDays > 0 ? `${plan.totalDays}-day plan` : 'plan';
  const eyebrow = [plan.brand, programShortName(className), 'you are on Basic'].filter(Boolean).join(' · ');
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent overlayClassName={TOP_DIALOG.overlayClassName} className={OFFER_CLASS}>
        <div className="flex justify-center pt-2.5 md:hidden" aria-hidden>
          <span className="bg-crash-line h-1 w-9 rounded-full" />
        </div>
        <div className="flex flex-col gap-4 px-4 pt-3 md:px-6 md:pt-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-brand m-0 text-[13px] leading-5 font-semibold">{eyebrow}</p>
              <DialogTitle className="font-crash-serif text-crash-ink m-0 text-[22px] leading-tight font-semibold md:text-[24px]">
                Upgrade to Topper
              </DialogTitle>
            </div>
            <DialogClose
              aria-label="Close"
              className="bg-crash-chip text-crash-ink hover:bg-crash-track hidden size-9 shrink-0 items-center justify-center rounded-full md:flex"
            >
              <X aria-hidden className="size-4" />
            </DialogClose>
          </div>
          <DialogDescription className="text-crash-muted m-0 text-[15px] leading-6 md:text-[14px]">
            Your {planName} stays as it is. Topper opens every session in it, so catch up and today&apos;s plan never
            block each other.
          </DialogDescription>
          <table className="border-crash-line w-full border-separate border-spacing-0 overflow-hidden rounded-[12px] border text-[13px] md:text-[13px]">
            <thead>
              <tr className="bg-crash-page text-crash-muted text-[12px]">
                <th scope="col" className="px-3 py-2.5 text-left font-medium md:px-4">
                  What you get
                </th>
                <th scope="col" className="px-2 py-2.5 text-center font-medium">
                  Basic now
                </th>
                <th scope="col" className="text-brand px-3 py-2.5 text-center font-medium">
                  Topper
                </th>
              </tr>
            </thead>
            <tbody>
              {TOPPER_COMPARISON.map((row) => (
                <tr key={row.feature}>
                  <th
                    scope="row"
                    className="border-crash-line text-crash-ink border-t px-3 py-2.5 text-left font-normal md:px-4"
                  >
                    {row.feature}
                  </th>
                  <td className="border-crash-line text-crash-muted border-t px-2 py-2.5 text-center text-[12px] whitespace-nowrap">
                    {row.basic}
                  </td>
                  <td className="border-crash-line text-brand border-t px-3 py-2.5 text-center font-semibold whitespace-nowrap">
                    {row.topper}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {price !== null && (
            <div className="bg-brand-50 flex flex-col gap-1 rounded-[12px] px-4 py-3">
              <p className="m-0 flex items-center gap-2">
                <span className="font-crash-serif text-crash-ink text-[24px] leading-none font-semibold">
                  {rupees(price)}
                </span>
                <span className="bg-crash-catch-card border-crash-catch-line text-crash-catch rounded-full border px-2 py-0.5 text-[12px] font-semibold">
                  Topper
                </span>
              </p>
              <p className="text-crash-muted m-0 text-[12px] leading-5">
                One payment for your {planName}
                {subscription.accessEndDate ? ` · valid till ${longDateYear(subscription.accessEndDate)}` : ''}
              </p>
            </div>
          )}
          <Link
            href={topperPurchaseHref(exam, classId)}
            onClick={() => setOpen(false)}
            aria-label={price ? `Upgrade to Topper · ${rupees(price)}` : undefined}
            className="bg-crash-buy text-crash-ink hover:bg-crash-buy-hover inline-flex h-12 w-full items-center justify-center gap-1.5 rounded-full text-[16px] font-semibold transition-colors md:h-11 md:text-[15px]"
          >
            Upgrade to Topper
            {price ? <span className="max-md:hidden">· {rupees(price)}</span> : null}
          </Link>
          <DialogClose className="text-brand mx-auto py-1 text-[16px] font-semibold md:text-[14px]">
            Not now
          </DialogClose>
          <p className="text-crash-muted m-0 pb-1 text-center text-[12px] leading-5 md:pb-6 md:text-[11px]">
            You pay on the next step, where coupons apply. Your progress, streak and plan stay as they are.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const topperPurchaseHref = (exam: Pick<ExamConfig, 'slug'>, classId: number) =>
  routes.plansPurchase(exam.slug, { CLASSID: classId });
