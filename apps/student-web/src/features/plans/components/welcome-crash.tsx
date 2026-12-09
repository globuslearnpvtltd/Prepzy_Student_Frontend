'use client';

import { CalendarDays, Crown, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { longDateYear, rupees, shortDate, TOPPER_COMPARISON, type TodayData } from '@/features/crash-course';
import type { ExamConfig } from '@/shared/config/exams';
import { useModalBehaviour } from './modal';

/**
 * The sign-up welcome screen of a crash course exam (design 2026-12-07): the student starts on Basic (no free Topper
 * month), so the screen shows the plan the sign-up started, today's day, the first board paper and the catch-up count,
 * from the program's Today data. Without it (the enrolment failed at sign-up, or the tables aren't there yet) it
 * names the exam only; the dashboard's gate starts the plan.
 */

/** "Your Final Over 2027 plan is ready. Today is Day 10." */
export function crashWelcomeLine(exam: Pick<ExamConfig, 'label'>, today: TodayData | undefined): string {
  if (!today) return `Your ${exam.label} plan is ready.`;
  const { plan } = today;
  const ready = `Your ${plan.brand || exam.label} plan is ready.`;
  if (plan.dayNumber > 0) return `${ready} Today is Day ${plan.dayNumber}.`;
  return plan.startDate ? `${ready} Day 1 is on ${shortDate(plan.startDate)}.` : ready;
}

/** Plan card: "Final Over 2027 · 65-day plan", "Basic · Free", "Board paper 16 Feb", what Basic gives + catch up. */
export function CrashPlanCard({ exam, today }: { exam: Pick<ExamConfig, 'label'>; today: TodayData | undefined }) {
  const plan = today?.plan;
  const topper = today?.subscription.tier === 'topper';
  const title = plan
    ? [plan.brand, plan.totalDays > 0 ? `${plan.totalDays}-day plan` : plan.title].filter(Boolean).join(' · ')
    : exam.label;
  const paper = plan?.firstExamDate ? `Board paper ${shortDate(plan.firstExamDate)}` : null;
  const catchUp = today?.catchUp.count ?? 0;
  const chip = (className: string) =>
    paper && (
      <span
        className={`border-plan-line bg-plan-panel items-center gap-1.5 rounded-sm border px-3 py-1.5 ${className}`}
      >
        <CalendarDays aria-hidden className="text-plan-deep size-3.5" />
        <span className="text-plan-deep text-[12px] font-semibold whitespace-nowrap">{paper}</span>
      </span>
    );
  return (
    <>
      <div className="mb-2 flex items-start justify-between gap-1">
        <div className="flex items-center gap-3">
          <span className="bg-accent-400 flex size-11 shrink-0 items-center justify-center rounded-md">
            <Crown aria-hidden className="text-on-brand size-5" strokeWidth={2.2} />
          </span>
          <div>
            <p className="text-ink font-display m-0 text-lg font-bold">{title}</p>
            <p className="text-plan-fresh font-display m-0 text-[15px] font-semibold">
              {topper ? 'Topper' : 'Basic · Free'}
            </p>
          </div>
        </div>
        {chip('hidden sm:flex')}
      </div>
      <div className="border-plan-line border-t pt-2">
        <p className="text-foreground-soft m-0 text-[13px] leading-normal">
          {topper ? 'Every session of your plan is open.' : 'Full study plan and calendar with daily limits.'}
          {catchUp > 0 && ` ${catchUp} past ${catchUp === 1 ? 'session waits' : 'sessions wait'} in Catch up.`}
        </p>
      </div>
      {chip('mt-3 flex sm:hidden')}
    </>
  );
}

function CrashDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useModalBehaviour(onClose);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/40 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bg-surface flex max-h-[85vh] w-full max-w-[520px] flex-col overflow-hidden rounded-xl shadow-lg"
      >
        <div className="flex shrink-0 items-center justify-between px-6 py-4">
          <h3 className="text-ink font-display m-0 text-xl leading-tight font-extrabold">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="bg-plan-tab flex size-8 items-center justify-center rounded-full text-neutral-500"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6">{children}</div>
        <div className="shrink-0 px-6 py-5">
          <button
            type="button"
            onClick={onClose}
            className="bg-brand text-on-brand w-full rounded-md py-[13px] text-[14px] font-bold"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

/** "Basic vs Topper limits": the same table as the dashboard's Topper offer. */
export function CrashLimitsDialog({ onClose }: { onClose: () => void }) {
  return (
    <CrashDialog title="Basic vs Topper limits" onClose={onClose}>
      <table className="border-plan-table-line w-full border-separate border-spacing-0 overflow-hidden rounded-lg border text-[13px]">
        <thead>
          <tr className="bg-plan-table-head text-plan-table-label text-[12px]">
            <th scope="col" className="px-4 py-3 text-left font-semibold">
              What you get
            </th>
            <th scope="col" className="px-2 py-3 text-center font-semibold">
              Basic
            </th>
            <th scope="col" className="text-brand px-3 py-3 text-center font-semibold">
              Topper
            </th>
          </tr>
        </thead>
        <tbody>
          {TOPPER_COMPARISON.map((row) => (
            <tr key={row.feature}>
              <th scope="row" className="border-plan-table-row text-ink border-t px-4 py-3 text-left font-normal">
                {row.feature}
              </th>
              <td className="border-plan-table-row border-t px-2 py-3 text-center whitespace-nowrap text-neutral-500">
                {row.basic}
              </td>
              <td className="border-plan-table-row text-brand border-t px-3 py-3 text-center font-semibold whitespace-nowrap">
                {row.topper}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </CrashDialog>
  );
}

/** "See pricing": Basic is free; Topper is one payment for the plan, valid till the access end. */
export function CrashPricingDialog({ today, onClose }: { today: TodayData | undefined; onClose: () => void }) {
  const sub = today?.subscription;
  const days = today?.plan.totalDays ?? 0;
  const row = (name: string, price: string, highlight = false) => (
    <div
      className={
        highlight
          ? 'border-brand-800 bg-plan-tile flex items-center justify-between gap-3 rounded-lg border-2 px-4 py-3.5'
          : 'bg-plan-panel flex items-center justify-between gap-3 rounded-lg px-4 py-3.5'
      }
    >
      <span className="text-ink font-display text-[17px] font-bold">{name}</span>
      <span className="text-ink font-display text-xl font-extrabold">{price}</span>
    </div>
  );
  return (
    <CrashDialog title="Pricing" onClose={onClose}>
      <div className="flex flex-col gap-3">
        {row('Basic', 'Free')}
        {sub?.topperPrice != null && row('Topper', rupees(sub.topperPrice), true)}
      </div>
      <p className="text-plan-applied mt-3 mb-0 text-[12px] font-bold">
        {sub?.topperPrice != null
          ? `Topper is one payment for your ${days > 0 ? `${days}-day ` : ''}plan${sub.accessEndDate ? `, valid till ${longDateYear(sub.accessEndDate)}` : ''}. No refunds.`
          : 'You are on Basic. You pay nothing today.'}
      </p>
    </CrashDialog>
  );
}
