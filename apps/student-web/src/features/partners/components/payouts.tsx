'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Check } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { ApiError } from '@/shared/lib/errors';
import { partnerRoutes, type BankDetails, type KycStatus, type Payout, type PayoutStatus } from '../api';
import { inr, longDate, money, shortDate } from '../format';
import {
  useBankDetails,
  usePartnerProfile,
  usePartnerSummary,
  usePayouts,
  usePendingCommission,
  useRequestPayout,
} from '../hooks';
import { payoutSchema, type PayoutValues } from '../schemas';
import { errorText } from './chrome';
import { PartnerLoadError, PartnerLoading, PartnerShell } from './shell';

const card = 'rounded-[20px] border border-partner-border bg-neutral-0 p-6';
const eyebrow = 'text-[12px] font-semibold tracking-[1.5px] text-brand-700 uppercase';
/** Why a request can't be made yet: info (a request is open), warn (KYC or the minimum), plain (a new partner). */
const NOTICE = {
  info: 'rounded-[12px] bg-brand-50 px-4 py-3 text-[13px] leading-[19px] text-brand-950',
  warn: 'rounded-[12px] border border-partner-amber-line bg-partner-amber-soft px-4 py-3 text-[13px] leading-[19px] text-brand-950',
  plain: 'rounded-[12px] border border-partner-border bg-neutral-0 px-4 py-3 text-[13px] leading-[19px] text-brand-950',
} as const;

const STATUS_BADGE: Record<PayoutStatus, string> = {
  requested: 'bg-partner-tile text-brand-700',
  approved: 'bg-partner-tile text-brand-700',
  settled: 'bg-partner-ok-soft text-partner-ok',
  rejected: 'bg-partner-red-soft text-partner-red',
};

/** `settled` means the money reached the partner's bank. */
const STATUS_LABEL: Record<PayoutStatus, string> = {
  requested: 'In progress',
  approved: 'In progress',
  settled: 'Paid',
  rejected: 'Rejected',
};

const KYC_LABEL: Record<KycStatus, string> = {
  pending: 'Not verified',
  submitted: 'Under review',
  verified: 'Verified',
  rejected: 'Not verified',
};

function KycChip({ status }: { status: KycStatus }) {
  const tone =
    status === 'verified'
      ? 'border-partner-ok-line bg-partner-ok-soft text-partner-ok'
      : 'border-partner-amber-line bg-partner-amber-soft text-partner-amber';
  return (
    <span className={`rounded-full border px-2.5 py-0.5 text-[12px] font-semibold ${tone}`}>{KYC_LABEL[status]}</span>
  );
}

const workingDays = (days: number) => `${days} working ${days === 1 ? 'day' : 'days'}`;
const isOpen = (payout: Payout) => payout.status === 'requested' || payout.status === 'approved';

/** "HDFC ••4471" from the IFSC and the masked account number; null without bank details. */
export function bankLabel(bank: BankDetails | null | undefined): string | null {
  if (!bank) return null;
  const last4 = (bank.accountNumberMasked ?? '').replace(/\D/g, '').slice(-4);
  const code = bank.ifscCode.slice(0, 4).toUpperCase();
  return [code, last4 ? `••${last4}` : null].filter(Boolean).join(' ') || null;
}

/** The refusal in plain words; for too little balance, how much can be requested and what is still pending. */
function payoutErrorText(error: unknown): string {
  if (error instanceof ApiError && error.code === 'INSUFFICIENT_BALANCE') {
    const details = (error.details && typeof error.details === 'object' ? error.details : {}) as {
      balance?: unknown;
      pending?: unknown;
    };
    const balance = Number(details.balance);
    const pending = Number(details.pending);
    if (details.balance !== undefined && details.balance !== null && Number.isFinite(balance)) {
      return pending > 0
        ? `You can request up to ${inr(balance)}. ${inr(pending)} is still pending and is added to your balance when each student's refund window ends.`
        : `You can request up to ${inr(balance)}.`;
    }
  }
  return errorText(error, 'Something went wrong. Please try again.');
}

/**
 * Requested → Approved → Paid, with the dates we have: the request date, and the review date on the step it belongs
 * to (the CMS keeps one review date, so an approval date isn't shown once the payout is paid).
 */
export function PayoutStepper({ payout }: { payout: Payout }) {
  if (payout.status === 'rejected') {
    return (
      <div className="border-partner-red-line bg-partner-red-soft text-partner-red rounded-[12px] border px-4 py-3 text-[13px]">
        This request was rejected{payout.reviewedAt ? ` on ${shortDate(payout.reviewedAt)}` : ''}. Nothing was taken
        from your balance.
      </div>
    );
  }
  const current = payout.status === 'settled' ? 2 : payout.status === 'approved' ? 1 : 0;
  const steps = [
    { label: 'Requested', date: shortDate(payout.requestedAt) },
    { label: 'Approved', date: current === 1 ? shortDate(payout.reviewedAt) : current > 1 ? 'Done' : 'Pending' },
    { label: 'Paid', date: current === 2 ? shortDate(payout.reviewedAt) : 'Pending' },
  ];
  return (
    <ol className="m-0 flex list-none items-start p-0" aria-label="Request progress">
      {steps.map((step, i) => {
        const done = i <= current;
        return (
          <Fragment key={step.label}>
            <li
              className="flex min-w-0 flex-col items-center gap-1 text-center"
              aria-current={i === current ? 'step' : undefined}
            >
              <span
                className={`grid h-7 w-7 place-items-center rounded-full ${done ? 'bg-success-500 text-neutral-0' : 'bg-partner-rule text-partner-grey'}`}
              >
                {done ? (
                  <Check size={14} strokeWidth={3} aria-label="done" />
                ) : (
                  <span className="text-[12px] font-bold">{i + 1}</span>
                )}
              </span>
              <span className={`text-[12px] font-semibold ${done ? 'text-brand-950' : 'text-partner-grey'}`}>
                {step.label}
              </span>
              <span className="text-partner-grey text-[12px]">{step.date || '—'}</span>
            </li>
            {i < steps.length - 1 && (
              <li
                aria-hidden
                className={`mt-3.5 h-[3px] flex-1 list-none ${i < current ? 'bg-success-500' : 'bg-partner-rule'}`}
              />
            )}
          </Fragment>
        );
      })}
    </ol>
  );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 text-[13px]">
      <span className="text-partner-grey">{label}</span>
      <span className="text-brand-950 text-right font-semibold">{value}</span>
    </div>
  );
}

interface RequestCardProps {
  balance: number;
  minimum: number;
  holdDays: number;
  withinDays: number | null;
  kycStatus: KycStatus;
  open: Payout | null;
  pending: number;
  pendingRange: string;
  paidTo: string | null;
}

/** "Request a payout": the balance, why a request can't be made yet (if so), the amount field and the facts. */
function RequestCard({
  balance,
  minimum,
  holdDays,
  withinDays,
  kycStatus,
  open,
  pending,
  pendingRange,
  paidTo,
}: RequestCardProps) {
  const request = useRequestPayout();
  const [success, setSuccess] = useState('');
  const schema = useMemo(() => payoutSchema(minimum, balance), [minimum, balance]);
  const kycVerified = kycStatus === 'verified';
  const ready = kycVerified && !open && balance > 0 && balance >= minimum;
  // Starts at the whole balance (as in the design); the partner can lower it.
  const form = useForm<PayoutValues>({
    resolver: zodResolver(schema),
    defaultValues: { amount: ready ? String(balance) : '' },
    mode: 'onChange',
  });
  const amount = form.watch('amount');
  const canSubmit = ready && amount.trim() !== '' && form.formState.isValid;
  const fieldError = amount.trim() ? form.formState.errors.amount?.message : undefined;

  const submit = form.handleSubmit(async (values) => {
    setSuccess('');
    if (!canSubmit) return;
    try {
      await request.mutateAsync(Number(values.amount));
      setSuccess('Payout requested. It stays in your balance until it is paid.');
      form.reset({ amount: '' });
    } catch {
      // shown from request.error below
    }
  });

  const kycLink = (
    <Link href={partnerRoutes.bankDetails} className="text-brand-700 font-semibold">
      Add KYC details
    </Link>
  );
  let blocker: { tone: keyof typeof NOTICE; text: ReactNode } | null = null;
  if (open) {
    blocker = {
      tone: 'info',
      text: (
        <>
          Your request for <strong>{money(open.amount)}</strong> is in progress. You can make a new request once it is
          paid.
        </>
      ),
    };
  } else if (!kycVerified && balance <= 0) {
    blocker = {
      tone: 'plain',
      text: (
        <>
          Your balance is {inr(0)}. Commission is credited {holdDays > 0 ? `${holdDays} days` : 'soon'} after a student
          buys a plan. To request a payout you need {inr(minimum)} and verified KYC.{' '}
          {kycStatus === 'submitted' ? 'Your KYC is under review.' : kycLink}
        </>
      ),
    };
  } else if (!kycVerified) {
    blocker = {
      tone: 'warn',
      text:
        kycStatus === 'submitted' ? (
          <>Your KYC is under review. You can request a payout once it is verified.</>
        ) : (
          <>Complete KYC before you can request a payout of your balance. {kycLink}</>
        ),
    };
  } else if (balance < minimum || balance <= 0) {
    blocker = {
      tone: 'warn',
      text: (
        <>
          You need a balance of at least <strong>{inr(minimum)}</strong> to request a payout.{' '}
          {money(Math.max(0, minimum - balance))} to go.
        </>
      ),
    };
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label="Request a payout"
      className={`${card} flex min-w-0 flex-[1_1_360px] flex-col gap-4`}
    >
      <div className={eyebrow}>Request a payout</div>
      <div>
        <div className="text-partner-grey text-[12px]">Balance</div>
        <div className="text-brand-950 text-[28px] leading-tight font-bold">{money(balance)}</div>
      </div>

      {blocker ? (
        <div className={NOTICE[blocker.tone]}>{blocker.text}</div>
      ) : (
        <div>
          <label htmlFor="partner-payout-amount" className="text-brand-950 block text-[13px] font-semibold">
            Amount to withdraw
          </label>
          <div className="border-partner-input-line focus-within:border-brand-700 mt-1.5 flex items-center gap-2 rounded-[12px] border py-1.5 pr-1.5 pl-3.5">
            <span className="text-partner-grey text-[15px]" aria-hidden>
              ₹
            </span>
            <input
              id="partner-payout-amount"
              type="number"
              inputMode="decimal"
              placeholder={`Min ${inr(minimum)}`}
              aria-invalid={!!fieldError}
              aria-describedby={fieldError ? 'partner-payout-amount-error' : undefined}
              className="text-brand-950 min-w-0 flex-1 bg-transparent py-1.5 text-[15px] outline-none"
              {...form.register('amount', { onChange: () => request.reset() })}
            />
            <button
              type="button"
              onClick={() => {
                request.reset();
                form.setValue('amount', String(balance), { shouldValidate: true });
              }}
              className="bg-brand-50 text-brand-700 min-h-9 rounded-[10px] px-3 text-[13px] font-semibold"
            >
              Max
            </button>
          </div>
          {fieldError && (
            <p id="partner-payout-amount-error" className="text-partner-red mt-1 mb-0 text-[12px]">
              {fieldError}
            </p>
          )}
        </div>
      )}

      <div className="border-partner-border flex flex-col gap-2 border-t pt-4">
        <Fact label="Minimum payout" value={inr(minimum)} />
        <Fact
          label="Pending"
          value={pending > 0 && pendingRange ? `${money(pending)} · credits ${pendingRange}` : money(pending)}
        />
        <Fact label="KYC" value={<KycChip status={kycStatus} />} />
        <Fact label="Paid to" value={paidTo ?? '—'} />
      </div>

      {request.isError && (
        <p role="alert" className="text-partner-red m-0 text-[13px]">
          {payoutErrorText(request.error)}
        </p>
      )}
      {success && <p className="text-partner-ok m-0 text-[13px]">{success}</p>}

      <button
        type="submit"
        disabled={!canSubmit || request.isPending}
        className="bg-brand-700 text-neutral-0 hover:bg-partner-hover min-h-12 w-full rounded-[12px] text-[14px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50"
      >
        {request.isPending ? 'Requesting…' : 'Request payout'}
      </button>
      {ready && (
        <p className="text-partner-grey m-0 text-[12px] leading-[18px]">
          One request at a time. Prepzy checks the referrals behind it and pays
          {withinDays !== null ? ` within ${workingDays(withinDays)}` : ' it to your bank'}.
        </p>
      )}
    </form>
  );
}

/** The latest request: amount, date and bank, its progress (Requested → Approved → Paid) and the UTR once paid. */
function LatestRequest({ payout, paidTo }: { payout: Payout | undefined; paidTo: string | null }) {
  return (
    <section aria-label="Latest request" className={`${card} flex min-w-0 flex-[1_1_320px] flex-col gap-4 self-start`}>
      <div className={eyebrow}>Latest request</div>
      {payout ? (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-brand-950 text-[22px] leading-tight font-bold">{money(payout.amount)}</div>
              <div className="text-partner-grey text-[12px]">
                Requested {longDate(payout.requestedAt)}
                {paidTo ? ` · to ${paidTo}` : ''}
              </div>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${STATUS_BADGE[payout.status]}`}>
              {STATUS_LABEL[payout.status]}
            </span>
          </div>
          <PayoutStepper payout={payout} />
          {payout.status === 'settled' && payout.bankReference && (
            <p className="text-partner-grey m-0 text-[12px]">UTR {payout.bankReference}</p>
          )}
          {isOpen(payout) && (
            <p className="text-partner-grey m-0 text-[12px] leading-[18px]">
              Prepzy is checking the referrals behind this request. The bank reference (UTR) shows here once it is paid.
            </p>
          )}
          {payout.status === 'rejected' && payout.rejectionReason && (
            <p className="text-partner-grey m-0 text-[12px] leading-[18px]">Reason: {payout.rejectionReason}</p>
          )}
        </>
      ) : (
        <p className="text-partner-grey m-0 text-[13px]">No payout requests yet.</p>
      )}
    </section>
  );
}

const HISTORY_PAGE = 5;

function History({ payouts, paidOut, emptyText }: { payouts: Payout[]; paidOut: number; emptyText: string }) {
  const [shown, setShown] = useState(HISTORY_PAGE);
  return (
    <section aria-labelledby="partner-payout-history" className={`${card} flex flex-col gap-4`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="partner-payout-history" className="text-brand-950 m-0 text-[18px] font-bold">
          Payout history
        </h2>
        <span className="text-partner-grey text-[13px]">
          Paid out to date <strong className="text-brand-950">{money(paidOut)}</strong>
        </span>
      </div>
      {payouts.length === 0 ? (
        <p className="text-partner-grey m-0 text-[13px]">{emptyText}</p>
      ) : (
        <>
          <ul className="m-0 flex list-none flex-col p-0">
            {payouts.slice(0, shown).map((payout) => (
              <li
                key={payout.id}
                className="border-partner-border flex flex-wrap items-center gap-x-6 gap-y-1 border-t py-3 first:border-t-0"
              >
                <div className="min-w-[160px] flex-1">
                  <div className="text-brand-950 text-[14px] font-semibold">
                    {payout.status === 'settled'
                      ? `Paid ${longDate(payout.reviewedAt)}`.trim()
                      : payout.status === 'rejected'
                        ? 'Rejected'
                        : 'In progress'}
                  </div>
                  <div className="text-partner-grey text-[12px]">Requested {longDate(payout.requestedAt)}</div>
                </div>
                <div className="text-partner-grey min-w-[140px] flex-1 text-[12px]">
                  {payout.status === 'settled' && payout.bankReference
                    ? `UTR ${payout.bankReference}`
                    : (payout.rejectionReason ?? '')}
                </div>
                <div className="flex items-center gap-3">
                  <strong className="text-brand-950 text-[14px]">{money(payout.amount)}</strong>
                  <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${STATUS_BADGE[payout.status]}`}>
                    {STATUS_LABEL[payout.status]}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {payouts.length > shown && (
            <button
              type="button"
              onClick={() => setShown(shown + HISTORY_PAGE)}
              className="text-brand-700 self-center text-[13px] font-semibold"
            >
              Show earlier payouts
            </button>
          )}
        </>
      )}
    </section>
  );
}

/** "29 Nov–5 Dec" (or one day) from the pending commissions' credit dates. */
function creditRange(dates: Array<string | null>): string {
  const times = dates
    .map((d) => (d ? new Date(d).getTime() : NaN))
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  if (times.length === 0) return '';
  const first = shortDate(new Date(times[0]!));
  const last = shortDate(new Date(times[times.length - 1]!));
  return first === last ? first : `${first}–${last}`;
}

/**
 * Request a payout (verified KYC, one open request at a time, from the minimum up to the balance) and follow its
 * progress. Nothing leaves the balance until the payout is paid.
 */
export function PartnerPayouts() {
  const profile = usePartnerProfile();
  const summary = usePartnerSummary();
  const payouts = usePayouts();
  const bank = useBankDetails();
  const pending = usePendingCommission();

  if (profile.isPending || summary.isPending || payouts.isPending) return <PartnerLoading />;
  if (profile.isError || summary.isError || payouts.isError) {
    return (
      <PartnerLoadError
        onRetry={() => {
          void profile.refetch();
          void summary.refetch();
          void payouts.refetch();
        }}
      />
    );
  }

  const list = payouts.data.payouts;
  const open = list.find(isOpen) ?? null;
  const minimum = payouts.data.minPayoutAmount;
  const holdDays = payouts.data.payoutHoldDays || summary.data.payoutHoldDays;
  const paidTo = profile.data.kycStatus === 'verified' ? bankLabel(bank.data) : null;
  const kycVerified = profile.data.kycStatus === 'verified';

  return (
    <PartnerShell profile={profile.data} active="payouts">
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-brand-950 m-0 text-[24px] leading-tight font-bold sm:text-[28px]">Payouts</h1>
          <p className="text-partner-grey mt-1.5 mb-0 text-[14px]">
            Request a payout whenever your balance is {inr(minimum)} or more.
            {holdDays > 0 ? ` Commission is credited ${holdDays} days after each purchase.` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-6">
          <RequestCard
            balance={summary.data.balance}
            minimum={minimum}
            holdDays={holdDays}
            withinDays={payouts.data.payoutWithinDays ?? summary.data.payoutWithinDays}
            kycStatus={profile.data.kycStatus}
            open={open}
            pending={summary.data.pendingCommission}
            pendingRange={creditRange((pending.data ?? []).map((row) => row.creditsAt))}
            paidTo={paidTo}
          />
          <LatestRequest payout={list[0]} paidTo={paidTo} />
        </div>
        <History
          payouts={list}
          paidOut={summary.data.lifetimePaidOut}
          emptyText={
            kycVerified
              ? `No payouts yet. Request one once you have ${inr(minimum)} or more.`
              : `No payouts yet. Once your KYC is verified, request a payout of ${inr(minimum)} or more.`
          }
        />
      </div>
    </PartnerShell>
  );
}
