'use client';

import type { PartnerCommission, PartnerProfile, PartnerTier } from '../api';
import { formatDay, inr, longDate, percent, tierRates } from '../format';
import { PARTNER_TERMS_URL } from './chrome';

type TierCommission = Extract<PartnerCommission, { source: 'tier' }>;

const IST_MS = 330 * 60 * 1000;
const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** 1 April of `year`, 00:00 India time, as a timestamp. */
const aprilFirst = (year: number) => Date.UTC(year, 3, 1) - IST_MS;
const monthStart = (year: number, month: number) => Date.UTC(year, month, 1) - IST_MS;

/** "2026-27" → 2026; the current academic year when it can't be read. */
export function academicStartYear(label: string, now: Date = new Date()): number {
  const match = /^(\d{4})/.exec(label);
  if (match) return Number(match[1]);
  const ist = new Date(now.getTime() + IST_MS);
  return ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
}

/** "April 2026 – March 2027" */
export const academicYearSpan = (startYear: number) =>
  `${MONTH_NAMES[3]} ${startYear} – ${MONTH_NAMES[2]} ${startYear + 1}`;

/** "Individual" / "Institution" */
const trackLabel = (track: PartnerProfile['track']) => (track === 'institution' ? 'Institution' : 'Individual');

const chipClass =
  'bg-neutral-0 border-accent-400 rounded-[8px] border px-2 py-[3px] text-[11px] leading-[16px] font-semibold text-brand-950';

const box = { left: 48, right: 620, base: 186, top: 30 };

/**
 * Paid referrals this academic year as a step line (April to March), with a dashed line where each higher tier
 * starts and today's count marked. The same students the tier count uses.
 */
export function PaidReferralsChart({ commission, now = new Date() }: { commission: TierCommission; now?: Date }) {
  const startYear = academicStartYear(commission.academicYear, now);
  const start = aprilFirst(startYear);
  const end = aprilFirst(startYear + 1);
  const x = (time: number) =>
    box.left + ((Math.min(Math.max(time, start), end) - start) / (end - start)) * (box.right - box.left);

  const count = commission.paidThisYear;
  const topStart = commission.tiers.length > 0 ? commission.tiers[commission.tiers.length - 1]!.startsAt : 0;
  const maxCount = Math.max(3, count + 2, topStart + 3);
  const y = (n: number) => box.base - (n * (box.base - box.top)) / maxCount;

  const times = commission.paidReferralDates
    .map((value) => new Date(value).getTime())
    .filter((time) => Number.isFinite(time))
    .sort((a, b) => a - b);
  const today = x(now.getTime());
  let line = `M${box.left},${box.base}`;
  times.forEach((time, index) => {
    line += ` H${x(time).toFixed(1)} V${y(index + 1).toFixed(1)}`;
  });
  line += ` H${today.toFixed(1)}`;
  const pointY = y(times.length);

  const label = `${count} · ${longDate(now)}`;
  const labelWidth = 116;
  const labelX = Math.min(Math.max(today - labelWidth / 2, box.left), box.right - labelWidth);
  const labelY = Math.max(pointY - 40, 4);

  return (
    <svg
      role="img"
      aria-label={`Paid referrals this academic year: ${label}`}
      viewBox="0 0 640 214"
      className="block h-auto w-full"
    >
      <line x1={box.left} x2={box.right} y1={box.base} y2={box.base} className="stroke-partner-border" />
      {commission.tiers.slice(1).map((tier) => (
        <g key={tier.tierNumber}>
          <line
            x1={box.left}
            x2={box.right}
            y1={y(tier.startsAt)}
            y2={y(tier.startsAt)}
            className="stroke-accent-400"
            strokeWidth={1.5}
            strokeDasharray="5 5"
          />
          <text x={box.left + 4} y={y(tier.startsAt) - 6} fontSize={11} fontWeight={600} className="fill-brand-950">
            {tier.startsAt} paid referrals → {percent(tier.rate)}
          </text>
        </g>
      ))}
      <path d={`${line} V${box.base} Z`} className="fill-brand-50" />
      <path d={line} fill="none" className="stroke-brand-700" strokeWidth={2.5} strokeLinejoin="round" />
      <circle cx={today} cy={pointY} r={6} className="fill-brand-700 stroke-neutral-0" strokeWidth={2} />
      <rect x={labelX} y={labelY} width={labelWidth} height={26} rx={8} className="fill-brand-700" />
      <text
        x={labelX + labelWidth / 2}
        y={labelY + 17}
        fontSize={12}
        fontWeight={600}
        textAnchor="middle"
        className="fill-neutral-0"
      >
        {label}
      </text>
      {MONTHS.map((month, index) => (
        <text
          key={month}
          x={x(monthStart(startYear, 3 + index)) + 2}
          y={206}
          fontSize={11}
          className="fill-partner-grey"
        >
          {month}
        </text>
      ))}
    </svg>
  );
}

/** "Commission 15%", "₹300 per paid student" or "Commission not set yet". */
export function commissionHeadline(commission: PartnerCommission | null): string {
  if (!commission) return 'Commission not set yet';
  if (commission.source === 'legacy' && commission.type === 'fixed')
    return `${inr(commission.fixedAmount)} per paid student`;
  return `Commission ${percent(commission.rate)}`;
}

/** What follows an old negotiated rate: "From 1 Apr 2027: 10% / 15% / 20% by paid referrals". */
const afterLegacy = (until: string, tiers: PartnerTier[]) => {
  const from = formatDay(until, 1);
  const rates = tiers.length > 0 ? `${tierRates(tiers)} by paid referrals` : 'commission by paid referrals';
  return from ? `From ${from}: ${rates}` : `Then ${rates}`;
};

/** Home page card: the commission and tier, and the paid referrals graph for this academic year. Nothing else. */
export function TermsPanel({ profile, now = new Date() }: { profile: PartnerProfile; now?: Date }) {
  const { commission } = profile;
  const big = !commission
    ? null
    : commission.source === 'legacy' && commission.type === 'fixed'
      ? inr(commission.fixedAmount)
      : percent(commission.rate);
  return (
    <section
      aria-label="Your partnership terms"
      className="border-partner-border bg-neutral-0 min-w-0 flex-[2_1_460px] rounded-[20px] border p-6"
    >
      <div className="text-brand-700 mb-3 text-[12px] font-semibold tracking-[1.5px] uppercase">
        Your partnership terms
      </div>
      {!commission || big === null ? (
        <p className="text-partner-grey m-0 text-[14px]">Your commission will show here once Prepzy sets it.</p>
      ) : (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-3">
            <span className="text-partner-grey text-[14px]">Commission</span>
            <span className="text-brand-700 text-[32px] leading-none font-bold">{big}</span>
            {commission.source === 'tier' ? (
              <span className="bg-brand-50 border-partner-border text-brand-950 rounded-full border px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap">
                Tier {commission.tierNumber}
              </span>
            ) : (
              <span className="bg-brand-50 border-partner-border text-brand-950 rounded-full border px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap">
                Until {formatDay(commission.until)}
              </span>
            )}
          </div>
          {commission.source === 'tier' ? (
            <>
              <PaidReferralsChart commission={commission} now={now} />
              <div className="text-partner-grey mt-1 text-[12px]">
                Paid referrals, {academicYearSpan(academicStartYear(commission.academicYear, now))}
              </div>
            </>
          ) : (
            <p className="text-partner-grey m-0 text-[13px] leading-[20px]">
              {afterLegacy(commission.until, commission.tiers)}
            </p>
          )}
        </>
      )}
    </section>
  );
}

/** Sidebar card: the commission, the tier and the partner's type and track. */
export function TermsSidebarCard({ profile }: { profile: PartnerProfile }) {
  const { commission } = profile;
  return (
    <section
      aria-label="Your partnership terms"
      className="border-accent-400 bg-partner-amber-soft mt-auto flex flex-col gap-2 rounded-[16px] border p-5"
    >
      <div className="text-brand-950 text-[11px] font-semibold tracking-[1.5px] uppercase">Your partnership terms</div>
      <div className="text-brand-950 text-[18px] leading-[1.3] font-bold">{commissionHeadline(commission)}</div>
      <div className="flex flex-wrap gap-1.5">
        {commission?.source === 'tier' && <span className={chipClass}>Tier {commission.tierNumber}</span>}
        {commission?.source === 'legacy' && <span className={chipClass}>Until {formatDay(commission.until)}</span>}
        <span className={chipClass}>
          {profile.typeName ? `${profile.typeName} · ` : ''}
          {trackLabel(profile.track)}
        </span>
      </div>
      <a
        href={PARTNER_TERMS_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="text-brand-700 mt-1 text-[12px] font-semibold"
      >
        Partner Terms
      </a>
    </section>
  );
}
