import type { CommissionBase, PartnerProfile, PartnerTier } from './api';

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** ₹1,250 · ₹50.5 */
export const inr = (value: number | string | null | undefined) => currency.format(Number(value ?? 0) || 0);

/** 05 Oct 2026, or — when missing. */
export const formatDate = (value: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

/** A calendar day "2027-03-31" (no time zone), moved by `addDays`: "31 Mar 2027". Empty when it isn't a date. */
export function formatDay(value: string, addDays = 0): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return '';
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + addDays);
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** +91 98765 43210 */
export const formatPhone = (phone: string) => `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`;

/** Keeps the 10-digit local number, so a pasted "+91 98765 43210" or "098765 43210" still fits. */
export function toTenDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits.slice(0, 10);
}

/** Names take letters only; single spaces are kept so "Mary Ann" still fits. */
export const toNameChars = (raw: string) =>
  raw.replace(/[^A-Za-z ]/g, '').replace(/ {2,}/g, ' ').replace(/^ /, '');

/** Drops the protocol for display; the copied value keeps it. */
export const displayLink = (link: string) => link.replace(/^https?:\/\//, '');

export function initials(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .map((word) => word[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return letters || 'P';
}

/** 10 → "10%", 12.5 → "12.5%" */
export const percent = (rate: number) => `${Number(rate.toFixed(2))}%`;

/** 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st … */
export function ordinal(n: number): string {
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

/** "Commission 10%" (the rate the next paid student earns), "₹300 per paid student" or "No commission set yet". */
export function arrangement(profile: PartnerProfile): string {
  const commission = profile.commission;
  if (!commission) return 'No commission set yet';
  if (commission.source === 'legacy' && commission.type === 'fixed') return `${inr(commission.fixedAmount)} per paid student`;
  return `Commission ${percent(commission.rate)}`;
}

/** What a commission percentage is taken of, in plain words. */
export const commissionBaseText = (base: CommissionBase) =>
  base === 'after_discount'
    ? 'of the price the student paid, excluding GST'
    : 'of the plan price before discounts, excluding GST';

/** "10% / 15% / 20%" */
export const tierRates = (tiers: PartnerTier[]) => tiers.map((tier) => percent(tier.rate)).join(' / ');

/** Paid students a tier covers: "1–9", or "25+" for the top tier. */
export function tierRange(tiers: PartnerTier[], index: number): string {
  const start = Math.max(1, tiers[index]?.startsAt ?? 1);
  const next = tiers[index + 1];
  if (!next) return `${start}+`;
  const end = next.startsAt - 1;
  return end > start ? `${start}–${end}` : `${start}`;
}

const ENTRY_LABELS: Record<string, string> = {
  grant_conversion: 'Commission credited',
  grant_signup: 'Signup credit',
  grant_manual: 'Adjustment by Prepzy',
  payout_settle: 'Payout paid',
  payout_reserve: 'Payout requested',
  payout_return: 'Payout returned',
  reversal: 'Commission taken back',
  expiry: 'Expired',
};

/** A statement line in plain words; the note when the type is unknown. */
export const describeEntry = (row: { reason: string | null; entryType: string }) =>
  ENTRY_LABELS[row.entryType] ?? (row.reason || row.entryType);

/** Prepzy's note on an adjustment, shown under it. */
export const entryNote = (row: { reason: string | null; entryType: string }) =>
  row.entryType === 'grant_manual' ? row.reason : null;

/** The WhatsApp message; `credit` is what every student who joins with the link gets (₹0 leaves it out). */
export const shareMessage = (link: string, credit = 0) =>
  `Hey! Prepzy is like a 24x7 tutor for CBSE and NEET. Video lessons for every chapter, and its AI tutor Atlas solves any doubt step by step, even from a photo of your question, all straight from the NCERT book.\n\nJoin with my link and you get 30 days of the full Topper plan free${credit > 0 ? ` + ${inr(credit)} in Prepzy credits` : ''}:\n${link}`;

/** "28 Nov 2026"; empty when missing. */
export const longDate = (value: string | Date | null | undefined) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

/** "28 Nov"; empty when missing. */
export const shortDate = (value: string | Date | null | undefined) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

/** "Abhishek" from "Abhishek Jaiswal". */
export const firstName = (name: string | null | undefined) => (name ?? '').trim().split(/\s+/)[0] ?? '';

/** ₹ with paise always shown: "₹1,736.18", "₹0.00" (the balance cards). */
const exact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (value: number | null | undefined) => exact.format(Number(value ?? 0) || 0);

export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}
