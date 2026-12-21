'use client';

import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import type { FriendCommission, PartnerCommission, PartnerFriend } from '../api';
import { firstName, initials, longDate, money, ordinal, percent, shortDate } from '../format';

type Filter = 'all' | 'signed' | 'bought';

const FILTER_LABELS: Record<Filter, string> = { all: 'All', signed: 'No purchase yet', bought: 'Bought a plan' };

/** A student "bought a plan" once any payment of theirs earned (or was refunded before earning) a commission. */
const boughtAPlan = (friend: PartnerFriend) => friend.status === 'paid' || friend.commissions.length > 0;

const credited = (friend: PartnerFriend) =>
  friend.commissions.filter((c) => c.state === 'credited').reduce((sum, c) => sum + c.amount, 0);

/** The commission that counts now: pending or credited (refunded ones are history). */
const activeCommission = (friend: PartnerFriend) =>
  friend.commissions.find((c) => c.state === 'pending' || c.state === 'credited') ?? null;

/** Under the amount on the closed row: "+₹76.14 pending", "Refunded", "No purchase yet", or nothing. */
function rowSubline(friend: PartnerFriend): string {
  const active = activeCommission(friend);
  if (active?.state === 'pending') return `+${money(active.amount)} pending`;
  if (active) return '';
  const latest = friend.commissions[0];
  if (latest?.state === 'cancelled') return 'Refunded';
  if (latest?.state === 'reversed') return 'Taken back';
  return boughtAPlan(friend) ? '' : 'No purchase yet';
}

/** "CBSE · Topper CBSE Monthly", or "NEET · joined 24 Nov". */
function rowLine(friend: PartnerFriend): string {
  const plan = (activeCommission(friend) ?? friend.commissions[0])?.planName;
  const exam = friend.examName ?? 'Exam not chosen yet';
  if (plan) return `${exam} · ${plan}`;
  const joined = shortDate(friend.attributedAt);
  return joined ? `${exam} · joined ${joined}` : exam;
}

const baseWords = (c: FriendCommission) =>
  c.commissionBase === 'after_discount' ? 'price paid before GST' : 'plan price before GST';

/** "₹588.82 paid (₹89.82 GST) · 15% of ₹499 plan price before GST" or "₹799 paid · refunded 16 Nov". */
function purchaseDetail(c: FriendCommission): string {
  const paid =
    c.paidAmount !== null
      ? `${money(c.paidAmount)} paid${c.gstAmount !== null && c.gstAmount > 0 ? ` (${money(c.gstAmount)} GST)` : ''}`
      : null;
  if (c.state === 'cancelled')
    return [paid, c.cancelledAt ? `refunded ${shortDate(c.cancelledAt)}` : 'refunded'].filter(Boolean).join(' · ');
  const how =
    c.rate !== null && c.baseAmount !== null
      ? `${percent(c.rate)} of ${money(c.baseAmount)} ${baseWords(c)}`
      : c.rate === null
        ? 'fixed commission'
        : null;
  return [paid, how].filter(Boolean).join(' · ');
}

/** "Credits on 5 Dec", "Credited 29 Oct", "Cancelled, not credited", "Taken back 20 Oct". */
function purchaseWhen(c: FriendCommission): string {
  if (c.state === 'pending') return c.creditsAt ? `Credits on ${shortDate(c.creditsAt)}` : 'Pending';
  if (c.state === 'cancelled') return 'Cancelled, not credited';
  if (c.state === 'reversed') return c.reversedAt ? `Taken back ${shortDate(c.reversedAt)}` : 'Taken back';
  return c.creditedAt ? `Credited ${shortDate(c.creditedAt)}` : 'Credited';
}

/** A line under the purchases explaining the one thing worth knowing about this student, if any. */
function rowNote(friend: PartnerFriend, commission: PartnerCommission | null): string {
  const name = firstName(friend.name) || 'This student';
  const active = activeCommission(friend);
  if (!boughtAPlan(friend)) return `The first paid plan ${name} buys earns you commission.`;
  if (!active) {
    const latest = friend.commissions[0];
    if (latest?.state === 'reversed')
      return `${name} was refunded after the refund window, so the commission was taken back and ${name} doesn't count towards your tier.`;
    if (latest?.state === 'cancelled')
      return `Refunded within the refund window, so no commission was credited and ${name} doesn't count towards your tier. If ${name} buys a plan again, that plan earns you commission.`;
    return '';
  }
  // The student who reached a higher tier: "Your 10th paid referral this year, so your commission moved to 15%"
  const tiers = commission?.source === 'tier' ? commission.tiers : [];
  const reached = tiers.find(
    (tier) =>
      tier.tierNumber > 1 && tier.tierNumber === active.tierNumber && tier.startsAt === active.paidReferralNumber,
  );
  if (reached && active.rate !== null) {
    return `Your ${ordinal(reached.startsAt)} paid referral this year, so your commission moved to ${percent(active.rate)} from this purchase.`;
  }
  return '';
}

function Purchase({ commission: c }: { commission: FriendCommission }) {
  const grey = c.state !== 'credited';
  const struck = c.state === 'cancelled' || c.state === 'reversed';
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[12px] px-3.5 py-3 ${
        grey
          ? 'bg-neutral-0 text-partner-grey border border-dashed border-neutral-300'
          : 'bg-partner-canvas text-brand-950'
      }`}
    >
      <div className="min-w-0 flex-[1_1_240px]">
        <div className="text-[13px] font-semibold">
          {[shortDate(c.boughtAt), c.planName ?? 'Plan'].filter(Boolean).join(' · ')}
        </div>
        <div className="mt-0.5 text-[12px] leading-[17px]">{purchaseDetail(c)}</div>
      </div>
      <div className="text-right">
        <div className={`text-[14px] font-bold whitespace-nowrap ${struck ? 'line-through' : ''}`}>
          {struck ? money(c.amount) : `+${money(c.amount)}`}
        </div>
        <div className="text-[12px]">{purchaseWhen(c)}</div>
      </div>
    </div>
  );
}

function ReferralRow({
  friend,
  commission,
  open,
  onToggle,
}: {
  friend: PartnerFriend;
  commission: PartnerCommission | null;
  open: boolean;
  onToggle: () => void;
}) {
  const name = friend.name ?? 'Student';
  const note = rowNote(friend, commission);
  const sub = rowSubline(friend);
  const panelId = `partner-referral-${friend.id}`;
  return (
    <li className={`bg-neutral-0 rounded-[16px] border ${open ? 'border-brand-700' : 'border-partner-border'}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        className="text-brand-950 flex w-full flex-wrap items-center gap-3 rounded-[16px] px-4 py-3.5 text-left"
      >
        <span
          className="bg-brand-50 text-brand-700 grid h-10 w-10 shrink-0 place-items-center rounded-full text-[13px] font-bold"
          aria-hidden
        >
          {initials(name)}
        </span>
        <span className="min-w-0 flex-[1_1_180px]">
          <span className="block text-[14px] font-semibold">{name}</span>
          <span className="text-partner-grey mt-0.5 block text-[12px]">{rowLine(friend)}</span>
        </span>
        <span className="ml-auto flex items-center gap-3">
          <span className="text-right">
            <span className="block text-[15px] font-bold whitespace-nowrap">{money(credited(friend))}</span>
            {sub && <span className="text-partner-grey block text-[12px] whitespace-nowrap">{sub}</span>}
          </span>
          <ChevronDown
            size={18}
            aria-hidden
            className={`text-partner-grey shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </span>
      </button>
      {open && (
        <div id={panelId} className="flex flex-col gap-2.5 px-4 pb-4">
          <div className="border-partner-border text-partner-grey flex flex-wrap gap-x-6 gap-y-2 border-t pt-3 text-[12px]">
            <span>
              Joined <strong className="text-brand-950">{longDate(friend.attributedAt) || '—'}</strong>
            </span>
            {friend.phone && <span>{friend.phone}</span>}
            <span>Earns you commission on their first paid plan</span>
          </div>
          {friend.commissions.map((c, index) => (
            <Purchase key={`${c.state}-${c.boughtAt ?? index}-${index}`} commission={c} />
          ))}
          {note && <p className="text-partner-grey m-0 text-[12px] leading-[1.6]">{note}</p>}
        </div>
      )}
    </li>
  );
}

/** "Your referrals": one row per student, filtered by whether they bought a plan; tap a row for its purchase. */
export function ReferralList({
  friends,
  commission,
}: {
  friends: PartnerFriend[];
  commission: PartnerCommission | null;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<number | null>(null);
  const counts: Record<Filter, number> = {
    all: friends.length,
    signed: friends.filter((f) => !boughtAPlan(f)).length,
    bought: friends.filter(boughtAPlan).length,
  };
  const shown = friends.filter((f) => filter === 'all' || (filter === 'bought') === boughtAPlan(f));
  return (
    <section
      aria-labelledby="partner-referrals-title"
      className="border-partner-border bg-neutral-0 flex flex-col gap-4 rounded-[20px] border p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="partner-referrals-title" className="text-brand-950 m-0 text-[18px] font-bold">
          Your referrals
        </h2>
        <div role="group" aria-label="Filter referrals" className="flex max-w-full gap-2 overflow-x-auto">
          {(Object.keys(FILTER_LABELS) as Filter[]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={`min-h-10 shrink-0 rounded-full border px-3.5 text-[13px] font-semibold ${
                filter === key
                  ? 'border-brand-700 bg-brand-700 text-neutral-0'
                  : 'border-partner-border bg-neutral-0 text-brand-950'
              }`}
            >
              {FILTER_LABELS[key]} · {counts[key]}
            </button>
          ))}
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="text-partner-grey m-0 py-4 text-center text-[13px]">No referrals here yet.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {shown.map((friend) => (
            <ReferralRow
              key={friend.id}
              friend={friend}
              commission={commission}
              open={open === friend.id}
              onToggle={() => setOpen(open === friend.id ? null : friend.id)}
            />
          ))}
        </ul>
      )}
      <p className="text-partner-grey m-0 text-[12px]">
        Showing {shown.length} of {counts[filter]} · Commission credited; pending amounts are greyed until the refund
        window ends.
      </p>
    </section>
  );
}
