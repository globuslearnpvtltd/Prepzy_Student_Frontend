'use client';

import { Link2, Rocket, ShieldAlert } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { partnerRoutes, type Payout, type PartnerCommission, type PartnerProfile, type PartnerSummary } from '../api';
import {
  commissionBaseText,
  copyText,
  displayLink,
  firstName,
  inr,
  longDate,
  money,
  percent,
  shareMessage,
  shortDate,
} from '../format';
import {
  usePartnerFriends,
  usePartnerProfile,
  usePartnerSummary,
  usePayouts,
  useUnfinishedSignupRedirect,
} from '../hooks';
import { academicStartYear, TermsPanel } from './partnership-terms';
import { ReferralList } from './referral-list';
import { PartnerLoadError, PartnerLoading, PartnerShell } from './shell';

const eyebrow = 'text-[12px] font-semibold tracking-[1px] uppercase';
const whatsappButton =
  'bg-brand-700 text-neutral-0 hover:bg-partner-hover flex min-h-12 items-center justify-center gap-2 rounded-[12px] px-5 text-[14px] font-semibold no-underline transition-colors';

const whatsappHref = (summary: PartnerSummary) =>
  `https://wa.me/?text=${encodeURIComponent(shareMessage(summary.shareLink, summary.friendJoinCredit))}`;

function useCopied() {
  const [copied, setCopied] = useState(false);
  const copy = async (value: string) => {
    if (!(await copyText(value))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return { copied, copy };
}

/** "10–20%" from the tier rates; one rate when they are all the same. */
function rateSpan(commission: PartnerCommission | null): string | null {
  const tiers = commission?.tiers ?? [];
  if (tiers.length === 0) return null;
  const rates = tiers.map((tier) => tier.rate);
  const low = Math.min(...rates);
  const high = Math.max(...rates);
  return low === high ? percent(low) : `${Number(low.toFixed(2))}–${percent(high)}`;
}

/** "10% to start, rising to 15% and 20% as more of your students buy a plan." */
function risingRates(commission: PartnerCommission | null): string {
  const tiers = commission?.tiers ?? [];
  if (tiers.length < 2) return '';
  const later = tiers.slice(1).map((tier) => percent(tier.rate));
  const list = later.length > 1 ? `${later.slice(0, -1).join(', ')} and ${later[later.length - 1]}` : later[0];
  return `: ${percent(tiers[0]!.rate)} to start, rising to ${list} as more of your students buy a plan`;
}

const holdText = (days: number) => (days > 0 ? `${days} days after each purchase` : 'straight after each purchase');

const lastPaid = (payouts: Payout[]) => payouts.find((payout) => payout.status === 'settled') ?? null;
const openPayout = (payouts: Payout[]) =>
  payouts.find((payout) => payout.status === 'requested' || payout.status === 'approved') ?? null;

/** Balance, pending commission, paid out, and the payout card. */
function MoneyCards({ summary, payouts }: { summary: PartnerSummary; payouts: Payout[] }) {
  const last = lastPaid(payouts);
  const open = openPayout(payouts);
  const card = 'flex-[1_1_200px] rounded-[20px] p-5';
  return (
    <div className="flex flex-wrap gap-4">
      <div className={`${card} border-partner-border bg-neutral-0 border`}>
        <div className={`${eyebrow} text-brand-700`}>Balance</div>
        <div className="text-brand-950 mt-1.5 text-[26px] leading-tight font-bold">{money(summary.balance)}</div>
        <div className="text-partner-grey mt-1 text-[12px]">Ready to withdraw</div>
      </div>
      <div className={`${card} bg-partner-canvas border border-dashed border-neutral-400`}>
        <div className={`${eyebrow} text-partner-grey`}>Pending</div>
        <div className="text-partner-grey mt-1.5 text-[26px] leading-tight font-bold">
          {money(summary.pendingCommission)}
        </div>
        <div className="text-partner-grey mt-1 text-[12px]">
          {summary.payoutHoldDays > 0
            ? `Credited after the ${summary.payoutHoldDays}-day refund window`
            : 'Credited after the refund window'}
        </div>
      </div>
      <div className={`${card} border-partner-border bg-neutral-0 border`}>
        <div className={`${eyebrow} text-brand-700`}>Paid out to date</div>
        <div className="text-brand-950 mt-1.5 text-[26px] leading-tight font-bold">
          {money(summary.lifetimePaidOut)}
        </div>
        <div className="text-partner-grey mt-1 text-[12px]">
          {last
            ? `Last payout ${money(last.amount)}${last.reviewedAt ? ` on ${shortDate(last.reviewedAt)}` : ''}`
            : 'No payouts yet'}
        </div>
      </div>
      <div className={`${card} bg-brand-700 text-neutral-0 flex flex-col gap-2.5`}>
        <div className={`${eyebrow} text-accent-400`}>Payout</div>
        <div className="text-[13px] leading-[19px]">
          {open
            ? `Your request for ${money(open.amount)} is in progress.`
            : `Request any amount from ${inr(summary.minPayoutAmount)} up to your balance.`}
        </div>
        <Link
          href={partnerRoutes.payouts}
          className="bg-neutral-0 text-brand-700 mt-auto flex min-h-11 items-center justify-center rounded-[12px] text-[14px] font-semibold no-underline"
        >
          {open ? 'See your payout' : 'Request payout'}
        </Link>
      </div>
    </div>
  );
}

/** The share link with Copy, and WhatsApp (the only two ways to share). */
function LinkCard({ summary }: { summary: PartnerSummary }) {
  const { copied, copy } = useCopied();
  return (
    <section
      aria-label="Your partner link"
      className="border-partner-border bg-neutral-0 flex-[1_1_300px] self-start rounded-[20px] border p-6"
    >
      <div className="text-brand-700 mb-3 text-[12px] font-semibold tracking-[1.5px] uppercase">Your partner link</div>
      <div className="border-partner-border flex items-center gap-2 rounded-[12px] border py-1.5 pr-1.5 pl-3.5">
        <span className="text-brand-950 min-w-0 flex-1 truncate text-[14px] font-semibold" title={summary.shareLink}>
          {displayLink(summary.shareLink)}
        </span>
        <button
          type="button"
          onClick={() => void copy(summary.shareLink)}
          className="bg-brand-50 text-brand-700 min-h-10 shrink-0 rounded-[10px] px-3.5 text-[13px] font-semibold"
        >
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>
      <a href={whatsappHref(summary)} target="_blank" rel="noopener noreferrer" className={`${whatsappButton} mt-3`}>
        <Image
          src="/illustrations/referral/whatsapp.svg"
          alt=""
          width={18}
          height={18}
          className="brightness-0 invert"
        />
        Share on WhatsApp
      </a>
      <p className="text-partner-grey mt-3 mb-0 text-[12px]">Works for every exam.</p>
    </section>
  );
}

/** First steps for a partner with no referrals: share, KYC, how it works, and their terms. */
function NewPartner({ profile, summary }: { profile: PartnerProfile; summary: PartnerSummary }) {
  const { copied, copy } = useCopied();
  const span = rateSpan(profile.commission);
  const needsKyc = profile.kycStatus === 'pending' || profile.kycStatus === 'rejected';
  const credit = summary.friendJoinCredit;
  const steps = [
    { title: 'Share your link', desc: 'One link works for every exam a student picks.' },
    {
      title: 'They join with your link',
      desc: `New Prepzy accounts created with your link are linked to you.${credit > 0 ? ` Each student gets ${inr(credit)} in Prepzy credits.` : ''}`,
    },
    {
      title: 'They pay, you earn',
      desc: `${span ?? 'Commission'} ${commissionBaseText(profile.commission?.commissionBase ?? 'list_price')}, on each student's first paid plan.`,
    },
    {
      title: 'Request a payout',
      desc: `Commission is credited ${holdText(summary.payoutHoldDays)}. Request a payout once your balance is ${inr(summary.minPayoutAmount)} or more.`,
    },
  ];
  return (
    <>
      <section className="border-partner-border bg-neutral-0 rounded-[20px] border p-6 text-center">
        <span
          className="bg-brand-50 text-brand-700 mx-auto grid h-16 w-16 place-items-center rounded-[20px]"
          aria-hidden
        >
          <Rocket size={28} />
        </span>
        <h2 className="text-brand-950 mt-5 mb-2 text-[20px] font-bold">No referrals yet</h2>
        <p className="text-partner-grey mx-auto mt-0 mb-5 max-w-[520px] text-[14px] leading-[21px]">
          Share your link with students and parents. You earn commission when they buy their first plan
          {risingRates(profile.commission)}.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <a href={whatsappHref(summary)} target="_blank" rel="noopener noreferrer" className={whatsappButton}>
            Share on WhatsApp
          </a>
          <button
            type="button"
            onClick={() => void copy(summary.shareLink)}
            className="border-brand-700 text-brand-700 flex min-h-12 items-center gap-2 rounded-[12px] border px-5 text-[14px] font-semibold"
          >
            <Link2 size={16} aria-hidden />
            {copied ? 'Link copied!' : 'Copy link'}
          </button>
          <span className="bg-brand-50 text-brand-700 rounded-full px-4 py-2 text-[13px] font-semibold">
            Balance {inr(summary.balance)}
          </span>
        </div>
      </section>

      {needsKyc && (
        <section className="border-accent-400 bg-partner-amber-soft flex flex-wrap items-center gap-4 rounded-[20px] border p-5">
          <ShieldAlert size={22} className="text-partner-amber shrink-0" aria-hidden />
          <div className="min-w-0 flex-[1_1_260px]">
            <div className="text-brand-950 text-[15px] font-bold">Add your PAN and bank account</div>
            <div className="text-partner-grey text-[13px] leading-[19px]">
              You need verified PAN and bank details to request a payout. Add them now so you&apos;re ready.
            </div>
          </div>
          <Link
            href={partnerRoutes.bankDetails}
            className="bg-brand-700 text-neutral-0 flex min-h-11 items-center rounded-[12px] px-5 text-[14px] font-semibold no-underline"
          >
            Add KYC details
          </Link>
        </section>
      )}

      <div className="flex flex-wrap gap-6">
        <section
          aria-label="How it works"
          className="border-partner-border bg-neutral-0 min-w-0 flex-[1_1_300px] rounded-[20px] border p-6"
        >
          <div className="text-brand-700 mb-4 text-[12px] font-semibold tracking-[1.5px] uppercase">How it works</div>
          <ol className="m-0 flex list-none flex-col gap-4 p-0">
            {steps.map((step, index) => (
              <li key={step.title} className="flex items-start gap-3">
                <span className="bg-brand-700 text-neutral-0 grid h-7 w-7 shrink-0 place-items-center rounded-full text-[12px] font-bold">
                  {index + 1}
                </span>
                <div>
                  <div className="text-brand-950 text-[14px] font-bold">{step.title}</div>
                  <div className="text-partner-grey text-[13px] leading-[19px]">{step.desc}</div>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <TermsPanel profile={profile} />
      </div>
    </>
  );
}

/** Partner home: money cards, partnership terms, the share link and the referred students (or the first steps). */
export function PartnerDashboard() {
  const profile = usePartnerProfile();
  const summary = usePartnerSummary();
  const friends = usePartnerFriends();
  const payouts = usePayouts();
  const unfinished = useUnfinishedSignupRedirect(profile.error);

  if (unfinished || profile.isPending || summary.isPending) return <PartnerLoading />;
  if (profile.isError || summary.isError) {
    return (
      <PartnerLoadError
        onRetry={() => {
          void profile.refetch();
          void summary.refetch();
        }}
      />
    );
  }

  const data = summary.data;
  const isActive = data.friendCount > 0 || data.balance > 0 || data.lifetimeEarned > 0 || data.pendingCommission > 0;
  const commission = profile.data.commission;
  const now = new Date();
  const startYear = academicStartYear(commission?.source === 'tier' ? commission.academicYear : '', now);
  const yearLabel = `${startYear}–${String((startYear + 1) % 100).padStart(2, '0')}`;

  return (
    <PartnerShell profile={profile.data} active="dashboard">
      <div className="flex flex-col gap-6">
        {isActive ? (
          <>
            <div>
              <h1 className="text-brand-950 m-0 text-[24px] leading-tight font-bold sm:text-[28px]">
                Welcome back, {firstName(profile.data.name) || profile.data.name}
              </h1>
              <p className="text-partner-grey mt-1.5 mb-0 text-[14px]">
                Your referrals in {yearLabel}, as of {longDate(now)}.
              </p>
            </div>
            <MoneyCards summary={data} payouts={payouts.data?.payouts ?? []} />
            <div className="flex flex-wrap gap-6">
              <TermsPanel profile={profile.data} now={now} />
              <LinkCard summary={data} />
            </div>
            <ReferralList friends={friends.data ?? []} commission={commission} />
          </>
        ) : (
          <>
            <div>
              <h1 className="text-brand-950 m-0 text-[24px] leading-tight font-bold sm:text-[28px]">
                Welcome, {profile.data.name}
              </h1>
              <p className="text-partner-grey mt-1.5 mb-0 text-[14px]">Share your link and start earning.</p>
            </div>
            <NewPartner profile={profile.data} summary={data} />
          </>
        )}
      </div>
    </PartnerShell>
  );
}
