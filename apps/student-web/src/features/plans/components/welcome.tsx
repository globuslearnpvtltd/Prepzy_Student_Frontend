'use client';

import { cx } from '@prepzy/design-system';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Check, TrendingUp, X } from 'lucide-react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useActivePlan, useCurrentUser } from '@/features/auth';
import { crashApi, crashKeys } from '@/features/crash-course';
import { DEFAULT_EXAM, examFromCatalog, type ExamConfig } from '@/shared/config/exams';
import { routes } from '@/shared/config/routes';
import { useExamCatalog } from '@/shared/hooks/use-exam-catalog';
import { PageSpinner, StatusScreen } from '@/shared/layout/status-screens';
import { userMessage } from '@/shared/lib/errors';
import { plansApi } from '../api';
import { bundledTitles, bundleOptionTitles, composePlanName, groupKeyOf, type CatalogExam } from '../catalog';
import { planKeys } from '../hooks';
import { formatInr, formatShortDate } from '../money';
import { Confetti } from './confetti';
import { useModalBehaviour } from './modal';
import { CrashLimitsDialog, CrashPlanCard, CrashPricingDialog, crashWelcomeLine } from './welcome-crash';
import { afterSignupPath, shouldShowWelcome } from '@/shared/lib/welcome-visit';

/** Same keys as the previous app, so a code from a referral link or a first visit there carries over. */
export const REFERRAL_CODE_KEY = 'prepzy_referral_code';
export { FIRST_VISIT_KEY } from '@/shared/lib/welcome-visit';

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Private mode: nothing to remember.
  }
};

function Banner({ tone, children }: { tone: 'ok' | 'error' | 'info'; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cx(
        'mt-2.5 flex items-start gap-2 rounded-sm border px-4 py-2.5 text-left',
        tone === 'ok' && 'border-plan-ok-line bg-plan-ok-soft text-plan-check',
        tone === 'error' && 'border-plan-err-line bg-plan-alert-soft text-plan-err-text',
        tone === 'info' && 'bg-brand-soft border-brand-100 text-brand',
      )}
    >
      {tone === 'ok' && <Check aria-hidden className="text-plan-applied mt-1 size-3.5 shrink-0" strokeWidth={2.4} />}
      {tone === 'error' && (
        <span className="bg-plan-alert text-on-brand mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-full text-[12px] font-bold">
          !
        </span>
      )}
      <p className="m-0 text-[13.5px] leading-[19px] font-semibold">{children}</p>
    </div>
  );
}

function CodeInput({
  value,
  placeholder,
  applied,
  busy,
  onChange,
  onApply,
}: {
  value: string;
  placeholder: string;
  applied: boolean;
  busy: boolean;
  onChange: (value: string) => void;
  onApply: () => void;
}) {
  return (
    <>
      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={applied}
        placeholder={placeholder}
        aria-label={placeholder}
        className={cx(
          'focus:border-brand placeholder:text-neutral-350 min-w-0 flex-1 rounded-md border px-4 py-2.5 text-[14px] text-neutral-800 outline-none',
          applied ? 'border-plan-ok-line bg-plan-ok-soft' : 'border-plan-input-line bg-plan-input',
        )}
      />
      <button
        type="button"
        onClick={onApply}
        disabled={busy || applied || !value.trim()}
        className={cx(
          'text-on-brand shrink-0 rounded-md px-6 py-2.5 text-[14px] font-bold whitespace-nowrap disabled:opacity-50',
          applied ? 'bg-plan-applied' : 'bg-brand',
        )}
      >
        {busy ? 'Applying...' : applied ? 'Applied' : 'Apply'}
      </button>
    </>
  );
}

function LimitsDialog({ exam, onClose }: { exam: ExamConfig; onClose: () => void }) {
  useModalBehaviour(onClose);
  const limits = useQuery({ queryKey: planKeys.limits(exam), queryFn: () => plansApi.featureLimits(exam) });
  const cell = (value: number | null) => (value == null ? 'Unlimited' : String(value));
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/40 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="limits-title"
        className="bg-surface flex max-h-[70vh] w-full max-w-[600px] flex-col overflow-hidden rounded-xl shadow-lg"
      >
        <div className="flex shrink-0 items-center justify-between px-6 py-4">
          <h3 id="limits-title" className="text-ink font-display m-0 text-xl leading-tight font-extrabold">
            View usage limits
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="bg-plan-tab flex size-8 items-center justify-center rounded-full text-neutral-500"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6">
          <div className="border-plan-table-line overflow-hidden rounded-lg border">
            <div className="bg-plan-table-head grid grid-cols-[1fr_80px_80px] items-center px-4 py-3">
              <span className="text-plan-table-label text-[9px] font-bold tracking-[0.12em] uppercase">Feature</span>
              <span className="text-plan-table-label text-center text-[9px] font-bold tracking-[0.12em] uppercase">
                Basic
              </span>
              <span className="text-plan-table-topper text-center text-[9px] font-bold tracking-[0.12em] uppercase">
                Topper
              </span>
            </div>
            {(limits.isPending ? [] : (limits.data ?? [])).map((row) => (
              <div
                key={row.name}
                className="border-plan-table-row grid grid-cols-[1fr_80px_80px] items-center border-t px-4 py-3"
              >
                <span className="text-plan-table-text font-display text-[12px] leading-[18px] font-medium">
                  {row.name}
                </span>
                <span className="text-plan-table-text font-display text-center text-[13px] font-semibold">
                  {cell(row.free)}
                </span>
                <span className="text-plan-table-topper font-display text-center text-[13px] font-bold">
                  {cell(row.premium)}
                </span>
              </div>
            ))}
            {limits.isPending &&
              [0, 1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="border-plan-table-row grid grid-cols-[1fr_80px_80px] items-center border-t px-4 py-3"
                >
                  <span className="bg-plan-tab h-3.5 w-3/4 rounded-sm" />
                  <span className="bg-plan-tab mx-auto h-3.5 w-8 rounded-sm" />
                  <span className="bg-plan-tab mx-auto h-3.5 w-8 rounded-sm" />
                </div>
              ))}
          </div>
          <p className="text-plan-table-note m-0 py-4 text-[11px] leading-[17px]">
            Free on Topper for 1 month. After that, Basic keeps everything with smaller limits. Every limit resets at
            5:00 AM each day.
          </p>
        </div>
        <div className="shrink-0 px-6 pb-6">
          <button
            type="button"
            onClick={onClose}
            className="bg-plan-table-topper text-on-brand w-full rounded-md py-[13px] text-[14px] font-bold"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Prices of the student's plan after the free month, from the class's catalog (GET /catalog?class_id=), named by the
 * server's `display_name` (composed the same way when an older backend omits it). The plan is the one the catalog
 * marks active (the free Topper month), else the active plan's id, else the class's first plan. Basic (duration 0)
 * comes first.
 */
export function signupPrices(catalog: CatalogExam, activePlanId: number | null) {
  const plans = catalog.variants.flatMap((variant) => variant.plans.map((plan) => ({ plan, variant })));
  const planId =
    plans.find(({ plan }) => plan.is_active_plan === true || plan.is_active_plan === 1)?.plan.plan_id ??
    plans.find(({ plan }) => plan.plan_id === activePlanId)?.plan.plan_id ??
    plans[0]?.plan.plan_id;
  const rows = plans
    .filter(({ plan }) => plan.plan_id === planId)
    .sort((a, b) => a.plan.duration_months - b.plan.duration_months)
    .map(({ plan, variant }) => {
      const bundles = plan.is_combo
        ? plan.bundled?.length
          ? bundledTitles(plan.bundled)
          : bundleOptionTitles(variant)
        : [];
      return {
        name:
          plan.display_name ||
          composePlanName({
            durationMonths: plan.duration_months,
            exam: catalog.title,
            groupKey: variant.group_key ?? (variant.target_year != null ? 'target_year' : groupKeyOf(catalog)),
            targetYear: variant.target_year,
            bundles,
          }),
        bundled: plan.is_combo,
        year: variant.target_year,
        durationMonths: plan.duration_months,
        price: plan.price,
        costPrice: plan.cost_price || null,
      };
    });
  // Every plan keeps Basic after the free month; name it by the same rule when the catalog has no free row.
  if (rows.length && !rows.some((row) => row.durationMonths === 0)) {
    const variant = plans.find(({ plan }) => plan.plan_id === planId)?.variant;
    rows.unshift({
      name: composePlanName({
        durationMonths: 0,
        exam: catalog.title,
        groupKey: variant?.group_key ?? groupKeyOf(catalog),
      }),
      bundled: false,
      year: variant?.target_year ?? null,
      durationMonths: 0,
      price: 0,
      costPrice: null,
    });
  }
  return rows;
}

function PricingDialog({
  exam,
  classId,
  planId,
  onClose,
}: {
  exam: ExamConfig;
  classId: number;
  planId: number | null;
  onClose: () => void;
}) {
  useModalBehaviour(onClose);
  const prices = useQuery({
    queryKey: planKeys.catalog(exam, classId),
    queryFn: () => plansApi.catalog(exam, classId),
    select: (catalog) => signupPrices(catalog, planId),
  });
  const all = prices.data ?? [];
  const basic = all.find((p) => p.durationMonths === 0);
  const list = all.filter((p) => p.durationMonths !== 0);
  const monthly = list.find((p) => p.durationMonths === 1);
  const academic = list.find((p) => p.durationMonths !== 1);
  const row = (name: string, price: number, cost: number | null, highlight = false) => (
    <div
      className={cx(
        'flex items-center justify-between gap-3 rounded-lg px-4 py-3.5',
        highlight ? 'border-brand-800 bg-plan-tile border-2' : 'bg-plan-panel',
      )}
    >
      <span className="text-ink font-display min-w-0 text-[17px] leading-snug font-bold break-words lg:text-lg">
        {name}
      </span>
      <span className="flex shrink-0 items-center gap-2">
        <span className="text-ink font-display text-xl font-extrabold lg:text-[23px]">{formatInr(price)}</span>
        {cost != null && cost > price && (
          <span className="text-neutral-350 text-[12px] line-through">{formatInr(cost)}</span>
        )}
      </span>
    </div>
  );
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/40 p-2.5"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pricing"
        className="bg-surface flex max-h-[90vh] w-[95%] max-w-lg flex-col overflow-hidden rounded-lg shadow-lg lg:w-full"
      >
        <div className="flex-1 overflow-y-auto p-[30px]">
          {prices.isPending && <p className="mt-4 text-sm text-neutral-500">Loading prices…</p>}
          {prices.isError && (
            <div className="border-border mt-6 rounded-lg border p-5 text-center">
              <p className="text-ink m-0 text-[15px] font-bold">Couldn’t load plans</p>
              <button
                type="button"
                onClick={() => prices.refetch()}
                className="bg-brand-800 text-on-brand mt-3 rounded-md px-4 py-2 text-[14px] font-bold"
              >
                Retry
              </button>
            </div>
          )}
          {prices.isSuccess && list.length === 0 && (
            <p className="mt-6 text-center text-[14px] text-neutral-500">No plans available for this class yet.</p>
          )}
          {list.length > 0 && (
            <>
              <p className="text-ink font-display mt-4 text-[19px] leading-5 font-bold lg:text-xl">
                What it costs after 1 month
              </p>
              <div className="mt-4 flex flex-col gap-3">
                {basic && row(basic.name, 0, null)}
                {monthly && row(monthly.name, monthly.price, monthly.costPrice)}
                {academic && row(academic.name, academic.price, academic.costPrice, true)}
              </div>
              <p className="text-plan-applied mt-3 text-[12px] font-bold">
                Your first month is free. You pay nothing today.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="bg-brand-800 text-on-brand mt-3 w-full rounded-lg py-3.5 text-[15px] font-bold"
              >
                Got it
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Rings({ className }: { className?: string }) {
  return (
    <div className={cx('relative flex h-[150px] w-full items-center justify-center', className)}>
      <div className="bg-plan-ring-1 flex size-[130px] items-center justify-center rounded-full">
        <div className="bg-plan-ring-2 flex size-24 items-center justify-center rounded-full">
          <div className="bg-plan-ring-3 flex size-16 items-center justify-center rounded-full">
            <Check aria-hidden className="text-plan-check size-8" strokeWidth={3} />
          </div>
        </div>
      </div>
    </div>
  );
}

/** /welcome — shown once after sign-up: the free Topper month, a coupon or referral code, then the dashboard. */
/** Picks the exam (URL, then the student's target exam) and its exam_id from the backend catalog. */
export function Welcome() {
  const params = useSearchParams();
  const user = useCurrentUser();
  const catalog = useExamCatalog();
  const exam = useMemo(
    () =>
      examFromCatalog(catalog.data, params.get('exam')) ??
      examFromCatalog(catalog.data, user.data?.targetExam) ??
      examFromCatalog(catalog.data, DEFAULT_EXAM),
    [catalog.data, params, user.data?.targetExam],
  );

  if (catalog.isError)
    return <StatusScreen title="We couldn't load your exams" description={userMessage(catalog.error)} />;
  if (!exam) return <PageSpinner />;
  return <WelcomeContent exam={exam} />;
}

function WelcomeContent({ exam }: { exam: ExamConfig }) {
  const router = useRouter();
  const params = useSearchParams();
  const plan = useActivePlan(exam);
  // Leaving goes to the page a website link pointed to, else the dashboard.
  const dashboard = afterSignupPath() ?? routes.dashboard(exam.slug);
  const planId = plan.data?.planId ?? null;
  const classId = Number(params.get('class_id')) || plan.data?.classId || null;
  const expiry = plan.data?.expiryDate ?? read('prepzy-plan-expiry-date');
  // Crash course sign-ups start Basic on a fixed-calendar plan (no free Topper month): the screen shows that plan
  // (welcome-crash.tsx). Crash plans take no extension coupons, so only the referral code is offered.
  const crash = exam.category === 'crash-course';
  const crashToday = useQuery({
    queryKey: crashKeys.today(exam.examId, plan.data?.classId ?? 0),
    queryFn: () => crashApi.today(exam, plan.data!.classId),
    enabled: crash && !!plan.data,
    retry: false,
  });
  const subtitle = crash
    ? crashWelcomeLine(exam, crashToday.data)
    : 'Your AI teachers are ready. Everything is set up for you!';

  const [tab, setTab] = useState<'coupon' | 'referral'>(crash ? 'referral' : 'coupon');
  const [coupon, setCoupon] = useState({
    code: '',
    busy: false,
    error: '',
    months: null as number | null,
    expiry: null as string | null,
    applied: false,
  });
  const [referral, setReferral] = useState({
    code: '',
    busy: false,
    error: '',
    applied: false,
    credit: null as number | null,
  });
  const [benefit, setBenefit] = useState<{ referrerName: string; joiningCredit: number } | null>(null);
  const [dialog, setDialog] = useState<'limits' | 'pricing' | null>(null);

  // Shown once, right after sign-up; a later visit goes straight to the dashboard (see shared/lib/welcome-visit).
  useEffect(() => {
    if (!shouldShowWelcome()) router.replace(dashboard);
  }, [router, dashboard]);

  // Back button leaves onboarding for the dashboard.
  useEffect(() => {
    const onPop = () => router.replace(dashboard);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [router, dashboard]);

  const applyReferral = async (override?: string) => {
    const code = (override ?? referral.code).trim();
    if (!code) return;
    setReferral((state) => ({ ...state, code, busy: true, error: '', applied: false }));
    try {
      const credit = await plansApi.applyReferral(code, exam.examId);
      write(REFERRAL_CODE_KEY, null);
      setReferral((state) => ({ ...state, busy: false, applied: true, credit }));
    } catch (error) {
      setReferral((state) => ({ ...state, busy: false, error: userMessage(error, 'Invalid referral code') }));
    }
  };

  // A code that arrived through a referral link is checked and applied without a click.
  const autoApplied = useRef(false);
  useEffect(() => {
    if (autoApplied.current) return;
    autoApplied.current = true;
    void (async () => {
      const already = await plansApi.referralStatus().catch(() => false);
      if (already) {
        setReferral((state) => ({ ...state, applied: true }));
        write(REFERRAL_CODE_KEY, null);
        return;
      }
      const stored = read(REFERRAL_CODE_KEY);
      if (!stored) return;
      setReferral((state) => ({ ...state, code: stored }));
      setTab('referral');
      const valid = await plansApi.validateReferral(stored).catch(() => null);
      if (valid) {
        setBenefit(valid);
        await applyReferral(stored);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on arrival
  }, []);

  const applyCoupon = async () => {
    const code = coupon.code.trim();
    if (!code) return;
    setCoupon((state) => ({ ...state, busy: true, error: '', applied: false }));
    try {
      // The server extends the newest eligible plan of this exam (the free Topper month).
      const result = await plansApi.extend(exam, code);
      setCoupon((state) => ({
        ...state,
        busy: false,
        applied: true,
        months: result.months,
        expiry: result.expiryDate,
      }));
    } catch (error) {
      setCoupon((state) => ({ ...state, busy: false, error: userMessage(error, 'Invalid coupon code') }));
    }
  };

  const ends = expiry ? `Ends ${formatShortDate(expiry)}` : 'Free for 1 month';
  const tabClass = (active: boolean) =>
    cx(
      'relative flex-1 rounded-[10px] px-4 py-2 text-[13.5px] font-bold whitespace-nowrap transition-all',
      active ? 'bg-surface text-brand shadow-[0_2px_6px_rgba(61,52,139,0.15)]' : 'text-plan-tab-text bg-transparent',
    );

  return (
    <div data-theme={exam.theme} className="bg-plan-welcome h-dvh overflow-hidden lg:flex">
      <Confetti pieces={130} />
      <main className="flex h-dvh w-full flex-col">
        <div className="flex-1 overflow-y-auto px-6 pt-0 pb-8 sm:px-10 lg:py-10">
          <div className="flex min-h-full items-start lg:items-center">
            <div className="mx-auto w-full max-w-4xl">
              <div className="flex flex-col items-center text-center">
                <div className="from-brand-500 via-brand-800 to-brand relative -mx-6 w-[calc(100%+48px)] overflow-hidden rounded-b-[28px] bg-linear-155 px-6 pt-6 pb-16 lg:hidden">
                  <Image
                    src="/brand/logo-white.png"
                    alt="Prepzy"
                    width={110}
                    height={37}
                    className="relative z-10 h-auto w-[110px]"
                  />
                  <Rings className="z-10" />
                  <h1 className="font-display text-on-brand relative z-10 text-[28px] font-bold">
                    You&apos;re all set!
                  </h1>
                  <p className="font-display text-on-brand/75 relative z-10 mt-1 text-[15px]">{subtitle}</p>
                </div>
                <div className="hidden w-full flex-col items-center lg:flex">
                  <Rings />
                  <p className="text-ink font-display text-[32px] font-bold">You&apos;re all set!</p>
                  <p className="font-display text-md mt-1 text-neutral-500">{subtitle}</p>
                </div>

                <div className="bg-surface shadow-card relative z-10 -mt-10 w-full rounded-lg px-3 py-3 text-left lg:mt-6 lg:w-[720px]">
                  {crash ? (
                    <CrashPlanCard exam={exam} today={crashToday.data} />
                  ) : (
                    <>
                      <div className="mb-2 flex items-start justify-between gap-1">
                        <div className="flex items-center gap-3">
                          <span className="bg-accent-400 flex size-11 shrink-0 items-center justify-center rounded-md">
                            <TrendingUp aria-hidden className="text-on-brand size-5" strokeWidth={2.2} />
                          </span>
                          <div>
                            <p className="text-ink font-display m-0 text-lg font-bold">Topper plan active</p>
                            <p className="text-plan-fresh font-display m-0 text-[15px] font-semibold">
                              Free for 1 month
                            </p>
                          </div>
                        </div>
                        <span className="border-plan-line bg-plan-panel hidden items-center gap-1.5 rounded-sm border-2 px-3 py-1.5 sm:flex">
                          <CalendarDays aria-hidden className="text-plan-deep size-3.5" />
                          <span className="text-plan-deep text-[12px] font-semibold whitespace-nowrap">{ends}</span>
                        </span>
                      </div>
                      <div className="border-plan-line border-t pt-2">
                        <p className="text-foreground-soft m-0 text-[13px] leading-normal">
                          Video lectures, smart tests, past papers and Atlas, with 10× the daily limits of Basic.
                        </p>
                      </div>
                      <span className="bg-plan-panel mt-3 flex items-center gap-1.5 rounded-sm px-3 py-1.5 sm:hidden">
                        <CalendarDays aria-hidden className="text-plan-deep size-3.5" />
                        <span className="text-plan-deep text-[12px] font-semibold whitespace-nowrap">{ends}</span>
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="bg-surface shadow-card mx-auto mt-4 w-full rounded-lg p-4 text-center lg:w-[720px]">
                <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center">
                  {crash ? (
                    <span className="bg-plan-tab flex shrink-0 rounded-[10px] p-1">
                      <span className={tabClass(true)}>Referral code</span>
                    </span>
                  ) : (
                    <div role="tablist" aria-label="Code type" className="bg-plan-tab flex shrink-0 rounded-[10px] p-1">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={tab === 'coupon'}
                        onClick={() => setTab('coupon')}
                        className={tabClass(tab === 'coupon')}
                      >
                        Coupon code
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={tab === 'referral'}
                        onClick={() => setTab('referral')}
                        className={tabClass(tab === 'referral')}
                      >
                        Referral code
                        {benefit && !referral.applied && tab !== 'referral' && (
                          <span className="bg-accent-400 absolute -top-1 -right-1 size-2.5 rounded-full" />
                        )}
                      </button>
                    </div>
                  )}
                  {tab === 'coupon' ? (
                    <CodeInput
                      value={coupon.code}
                      placeholder="Enter coupon code"
                      applied={coupon.applied}
                      busy={coupon.busy}
                      onChange={(code) => setCoupon((state) => ({ ...state, code, applied: false, error: '' }))}
                      onApply={applyCoupon}
                    />
                  ) : (
                    <CodeInput
                      value={referral.code}
                      placeholder="Enter referral code"
                      applied={referral.applied}
                      busy={referral.busy}
                      onChange={(code) => setReferral((state) => ({ ...state, code, applied: false, error: '' }))}
                      onApply={() => applyReferral()}
                    />
                  )}
                </div>
                {tab === 'referral' && benefit && !referral.applied && (
                  <Banner tone="info">
                    🎉 You have a referral code from <span className="font-bold">{benefit.referrerName}</span> — apply
                    it to get ₹{benefit.joiningCredit} in credits!
                  </Banner>
                )}
                {tab === 'coupon' && coupon.applied && coupon.months && coupon.expiry && (
                  <Banner tone="ok">
                    {coupon.months} extra months added. Your Basic plan now runs till{' '}
                    <span>{formatShortDate(coupon.expiry)}</span>.
                  </Banner>
                )}
                {tab === 'coupon' && coupon.error && <Banner tone="error">{coupon.error}</Banner>}
                {tab === 'referral' && referral.applied && referral.credit != null && (
                  <Banner tone="ok">₹{referral.credit} credited to your wallet!</Banner>
                )}
                {tab === 'referral' && referral.error && <Banner tone="error">{referral.error}</Banner>}
                <p className="m-0 mt-3 text-[12px] text-neutral-500">
                  {tab === 'coupon'
                    ? 'Your first plan is already free. This coupon code will extend your plan validity.'
                    : "Enter a friend's referral code and you'll both earn Prepzy coins."}
                </p>
              </div>

              <button
                type="button"
                onClick={() => router.replace(dashboard)}
                className="bg-accent-400 text-ink font-display lg:bg-brand lg:text-on-brand text-md mx-auto mt-4 block w-full rounded-lg py-3.5 text-center font-bold hover:shadow-lg lg:w-[720px]"
              >
                Go to my dashboard
              </button>
              <div className="mt-3 flex items-center justify-center gap-6">
                <button
                  type="button"
                  onClick={() => setDialog('limits')}
                  className="text-brand text-[14px] font-bold hover:underline"
                >
                  {crash ? 'Basic vs Topper limits' : 'See Usage limits'}
                </button>
                <button
                  type="button"
                  onClick={() => setDialog('pricing')}
                  disabled={!crash && !classId}
                  className="text-brand text-[14px] font-bold hover:underline"
                >
                  See pricing
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
      {dialog === 'limits' && crash && <CrashLimitsDialog onClose={() => setDialog(null)} />}
      {dialog === 'limits' && !crash && <LimitsDialog exam={exam} onClose={() => setDialog(null)} />}
      {dialog === 'pricing' && crash && <CrashPricingDialog today={crashToday.data} onClose={() => setDialog(null)} />}
      {dialog === 'pricing' && !crash && classId && (
        <PricingDialog exam={exam} classId={classId} planId={planId} onClose={() => setDialog(null)} />
      )}
    </div>
  );
}
