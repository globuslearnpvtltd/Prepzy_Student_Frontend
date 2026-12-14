import { captchaField } from '@/shared/lib/captcha';
import { env } from '@/shared/config/env';
import { PORTALS } from '@/shared/config/portals';
import { createApiClient } from '@/shared/lib/api-client';
import { assertOk, unwrapData } from '@/shared/lib/unwrap';

/**
 * The partner API may live on its own host (NEXT_PUBLIC_PARTNER_API_URL, defaulting to the main API). On plain
 * `localhost` the main API is used, as in the previous app: the partner host (api.prepzy.local) only resolves with
 * a hosts-file entry, which partners.localhost setups have and plain localhost ones usually don't.
 */
export function partnerBaseUrl(hostname: string | null | undefined): string {
  return hostname === 'localhost' ? env.apiUrl : env.partnerApiUrl;
}

export const partnerClient = createApiClient(
  partnerBaseUrl(typeof window === 'undefined' ? null : window.location.hostname),
);

const portal = PORTALS.partners;
/** Partner pages always carry the base path, so links work on partners.prepzy.ai and on the main host. */
export const partnerRoutes = {
  login: portal.login,
  signup: `${portal.basePath}/signup`,
  dashboard: portal.home,
  payouts: `${portal.basePath}/payouts`,
  bankDetails: `${portal.basePath}/bank-details`,
} as const;

type Envelope<T> = { success?: boolean; message?: string; error?: string; data?: T };

export type KycStatus = 'pending' | 'submitted' | 'verified' | 'rejected';
export type FriendStatus = 'joined' | 'paid' | 'blocked';
/** `settled` means paid. */
export type PayoutStatus = 'requested' | 'approved' | 'rejected' | 'settled';

export interface PartnerNextTier {
  tierNumber: number;
  /** Percent */
  rate: number;
  /** The tier starts at this paid student of the academic year */
  startsAt: number;
  /** More paid students this year to reach it */
  studentsToGo: number;
}

/** One commission tier: from the `startsAt`-th paid student of the academic year, each paid student earns `rate`%. */
export interface PartnerTier {
  tierNumber: number;
  startsAt: number;
  rate: number;
}

/** list_price: the plan price before discounts; after_discount: the price the student paid. Never GST. */
export type CommissionBase = 'list_price' | 'after_discount';

/**
 * What the partner earns per paid student (worked out by the backend). By default the commission tiers: the partner
 * type's rates, or rates set for this partner (`ratesSource`); `rate` is what their next paid student earns. A partner
 * with an old negotiated rate keeps it on purchases paid up to `until` (source 'legacy'); after that `tiers` apply.
 */
export type PartnerCommission =
  | {
      source: 'tier';
      ratesSource: 'type' | 'partner';
      commissionBase: CommissionBase;
      rate: number;
      tierNumber: number;
      tierCount: number;
      /** "2026-27" (April to March) */
      academicYear: string;
      previousAcademicYear: string;
      paidThisYear: number;
      paidLastYear: number;
      /** The tier comes from last year's paid students */
      carriedFromLastYear: boolean;
      nextTier: PartnerNextTier | null;
      tiers: PartnerTier[];
      /** When each of this academic year's paid students counted, oldest first (the graph) */
      paidReferralDates: string[];
    }
  | {
      source: 'legacy';
      type: 'percent';
      rate: number;
      floor: number | null;
      cap: number | null;
      /** Last day the old rate applies, "YYYY-MM-DD" */
      until: string;
      commissionBase: CommissionBase;
      tiers: PartnerTier[];
    }
  | { source: 'legacy'; type: 'fixed'; fixedAmount: number; until: string; commissionBase: CommissionBase; tiers: PartnerTier[] };

export interface PartnerProfile {
  name: string;
  typeName: string | null;
  /** The partner type's track */
  track: 'individual' | 'institution';
  kycStatus: KycStatus;
  /** Null when no tiers are set */
  commission: PartnerCommission | null;
}

/**
 * The partner's money. `balance` is credited commission and all of it can be requested (`available` is the same).
 * `pendingCommission` is in the referred students' refund window and not in the balance yet. `pendingUnsettled` is
 * the open payout request: still in the balance, taken from it only when it is paid.
 */
export interface PartnerSummary {
  code: string;
  shareLink: string;
  balance: number;
  available: number;
  lifetimeEarned: number;
  lifetimePaidOut: number;
  pendingUnsettled: number;
  pendingCommission: number;
  friendCount: number;
  /** Prepzy credits every student who joins with the link gets */
  friendJoinCredit: number;
  minPayoutAmount: number;
  /** Payout requests are paid within this many working days (null when not set) */
  payoutWithinDays: number | null;
  /** Days a commission stays pending (the refund window) before it is credited */
  payoutHoldDays: number;
}

/**
 * pending: in the student's refund window (not in the balance); credited; cancelled: refunded in the window, never
 * credited; reversed: taken back after a later refund.
 */
export type CommissionState = 'pending' | 'credited' | 'cancelled' | 'reversed';

/** One commission a referred student's payment earned, with the payment behind it. */
export interface FriendCommission {
  state: CommissionState;
  amount: number;
  /** Percent of `baseAmount`; null for an old fixed-amount rate */
  rate: number | null;
  commissionBase: CommissionBase;
  /** What the rate was applied to (never GST) */
  baseAmount: number | null;
  planName: string | null;
  /** What the student paid, GST included */
  paidAmount: number | null;
  gstAmount: number | null;
  boughtAt: string | null;
  creditsAt: string | null;
  creditedAt: string | null;
  cancelledAt: string | null;
  reversedAt: string | null;
  tierNumber: number | null;
  /** The student's place in the academic year's paid count */
  paidReferralNumber: number | null;
}

/** One referred student, with the commission on their first plan (null before they buy). */
export interface PartnerFriend {
  id: number;
  status: FriendStatus;
  attributedAt: string | null;
  paidAt: string | null;
  name: string | null;
  phone: string | null;
  examName: string | null;
  commissionAmount: number | null;
  /** Percent, when the commission was a percentage */
  commissionRate: number | null;
  /** In the student's refund window: not in the balance yet */
  commissionPending: boolean;
  /** When a pending commission is credited */
  commissionCreditsAt: string | null;
  /** Each commission their payments earned, newest first (the first paid plan, plus earlier refunded ones) */
  commissions: FriendCommission[];
}

/** Commission in its refund window: not in the balance, credited on `creditsAt`. */
export interface PartnerPendingCommission {
  id: number;
  amount: number;
  commissionRate: number | null;
  studentName: string | null;
  examName: string | null;
  boughtAt: string | null;
  creditsAt: string | null;
}

/** A credit or debit of the balance (pending commission is listed apart). */
export interface PartnerStatementRow {
  id: number;
  entryType: string;
  amount: number;
  balanceAfter: number;
  reason: string | null;
  createdAt: string | null;
}

export interface Payout {
  id: number;
  amount: number;
  status: PayoutStatus;
  rejectionReason: string | null;
  /** The bank's UTR, once paid */
  bankReference: string | null;
  requestedAt: string | null;
  /** When it was last approved, paid or rejected (the CMS keeps one review date) */
  reviewedAt: string | null;
}

export interface PayoutsData {
  payouts: Payout[];
  minPayoutAmount: number;
  /** Payout requests are paid within this many working days (null when not set) */
  payoutWithinDays: number | null;
  /** Days a commission stays pending (the refund window) before it is credited */
  payoutHoldDays: number;
}

/** Masked values only: the API never returns the full account number or PAN. */
export interface BankDetails {
  accountHolderName: string;
  accountNumberMasked: string | null;
  ifscCode: string;
  panMasked: string | null;
  /** When the details were last saved (sent for review) */
  updatedAt: string | null;
  /** When Prepzy verified them (null until verified) */
  verifiedAt: string | null;
}

export interface PartnerType {
  id: number;
  name: string;
}

export interface SignupInput {
  firstName: string;
  lastName: string;
  phone: string;
}

export interface SignupDetailsInput {
  partnerTypeId: number;
  email: string;
  city: string;
  /** Partners are 18 or older: the backend refuses anything but true */
  adultConfirmed: true;
  /** A parent signing up for their child (the parent is the partner) */
  registeredForChild: boolean;
}

export interface BankDetailsInput {
  accountHolderName: string;
  bankAccountNumber: string;
  ifscCode: string;
  pan: string;
}

/** POST /payouts: nothing is taken from the balance until the payout is paid, so `balance` is unchanged. */
export interface PayoutRequestResult {
  payoutId: number;
  balance: number;
  amount: number;
}

type Row = Record<string, unknown>;
const asRow = (value: unknown): Row => (value && typeof value === 'object' ? (value as Row) : {});
const rows = (value: unknown): Row[] =>
  Array.isArray(value) ? value.filter((row): row is Row => !!row && typeof row === 'object') : [];
const num = (value: unknown): number => {
  const parsed = Number(value);
  return value === null || value === undefined || value === '' || !Number.isFinite(parsed) ? 0 : parsed;
};
/** A number, or null when there is none. */
const numOrNull = (value: unknown): number | null =>
  value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value.trim() : typeof value === 'number' ? String(value) : null;
const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;

const KYC: readonly KycStatus[] = ['pending', 'submitted', 'verified', 'rejected'];
const BASES: readonly CommissionBase[] = ['list_price', 'after_discount'];

/** A minimum, maximum or number of days of 0 or none means not set. */
const limit = (value: unknown): number | null => (num(value) > 0 ? num(value) : null);

const toTiers = (raw: unknown): PartnerTier[] =>
  rows(raw)
    .map((row) => ({ tierNumber: num(row.tier_number), startsAt: num(row.starts_at), rate: num(row.rate) }))
    .filter((tier) => tier.tierNumber > 0)
    .sort((a, b) => a.tierNumber - b.tierNumber);

export function toCommission(raw: unknown): PartnerCommission | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = asRow(raw);
  const commissionBase = oneOf(row.commission_base, BASES, 'list_price');
  const tiers = toTiers(row.tiers);
  if (row.source === 'tier') {
    const next = row.next_tier && typeof row.next_tier === 'object' ? asRow(row.next_tier) : null;
    return {
      source: 'tier',
      ratesSource: oneOf(row.rates_source, ['type', 'partner'] as const, 'type'),
      commissionBase,
      rate: num(row.rate),
      tierNumber: num(row.tier_number) || 1,
      tierCount: num(row.tier_count) || tiers.length,
      academicYear: text(row.academic_year) ?? '',
      previousAcademicYear: text(row.previous_academic_year) ?? '',
      paidThisYear: num(row.paid_students_this_year),
      paidLastYear: num(row.paid_students_last_year),
      carriedFromLastYear: row.carried_from_last_year === true,
      nextTier: next
        ? { tierNumber: num(next.tier_number), rate: num(next.rate), startsAt: num(next.starts_at), studentsToGo: num(next.students_to_go) }
        : null,
      tiers,
      paidReferralDates: (Array.isArray(row.paid_referral_dates) ? row.paid_referral_dates : [])
        .map(text)
        .filter((value): value is string => value !== null),
    };
  }
  if (row.source === 'legacy') {
    const until = text(row.until) ?? '';
    if (row.type === 'fixed') return { source: 'legacy', type: 'fixed', fixedAmount: num(row.fixed_amount), until, commissionBase, tiers };
    return { source: 'legacy', type: 'percent', rate: num(row.rate), floor: limit(row.floor), cap: limit(row.cap), until, commissionBase, tiers };
  }
  return null;
}

export function toProfile(raw: unknown): PartnerProfile {
  const row = asRow(raw);
  return {
    name: text(row.partner_name) ?? 'Partner',
    typeName: text(row.partner_type_name),
    track: oneOf(row.partner_track, ['individual', 'institution'] as const, 'individual'),
    kycStatus: oneOf(row.kyc_status, KYC, 'pending'),
    commission: toCommission(row.commission),
  };
}

export function toSummary(raw: unknown): PartnerSummary {
  const row = asRow(raw);
  const balance = num(row.balance);
  return {
    code: text(row.code) ?? '',
    shareLink: text(row.shareLink) ?? '',
    balance,
    available: row.available === undefined || row.available === null ? balance : num(row.available),
    lifetimeEarned: num(row.lifetimeEarned),
    lifetimePaidOut: num(row.lifetimePaidOut),
    pendingUnsettled: num(row.pendingUnsettled),
    pendingCommission: num(row.pendingCommission),
    friendCount: num(row.friendCount),
    friendJoinCredit: num(row.friendJoinCredit),
    minPayoutAmount: num(row.minPayoutAmount),
    payoutWithinDays: limit(row.payoutWithinDays),
    payoutHoldDays: num(row.payoutHoldDays),
  };
}

const STATES: readonly CommissionState[] = ['pending', 'credited', 'cancelled', 'reversed'];

const toFriendCommissions = (raw: unknown): FriendCommission[] =>
  rows(raw).map((row) => ({
    state: oneOf(row.state, STATES, 'credited'),
    amount: num(row.amount),
    rate: numOrNull(row.rate),
    commissionBase: oneOf(row.commission_base, BASES, 'list_price'),
    baseAmount: numOrNull(row.base_amount),
    planName: text(row.plan_name),
    paidAmount: numOrNull(row.paid_amount),
    gstAmount: numOrNull(row.gst_amount),
    boughtAt: text(row.bought_at),
    creditsAt: text(row.credits_at),
    creditedAt: text(row.credited_at),
    cancelledAt: text(row.cancelled_at),
    reversedAt: text(row.reversed_at),
    tierNumber: numOrNull(row.tier_number),
    paidReferralNumber: numOrNull(row.paid_referral_number),
  }));

export const toFriends = (raw: unknown): PartnerFriend[] =>
  rows(raw).map((row) => {
    const pending = row.commission_pending === true;
    return {
      id: num(row.id),
      status: oneOf(row.status, ['joined', 'paid', 'blocked'] as const, 'joined'),
      attributedAt: text(row.attributed_at),
      paidAt: text(row.paid_at),
      name: text(row.friend_name),
      phone: text(row.friend_phone),
      examName: text(row.exam_name),
      commissionAmount: numOrNull(row.commission_amount),
      commissionRate: numOrNull(row.commission_rate),
      commissionPending: pending,
      commissionCreditsAt: pending ? text(row.commission_credits_at) : null,
      commissions: toFriendCommissions(row.commissions),
    };
  });

export const toPendingCommission = (raw: unknown): PartnerPendingCommission[] =>
  rows(raw).map((row) => ({
    id: num(row.id),
    amount: num(row.amount),
    commissionRate: numOrNull(row.commission_rate),
    studentName: text(row.student_name),
    examName: text(row.exam_name),
    boughtAt: text(row.bought_at),
    creditsAt: text(row.credits_at),
  }));

export const toStatement = (raw: unknown): PartnerStatementRow[] =>
  rows(raw).map((row) => ({
    id: num(row.id),
    entryType: text(row.entry_type) ?? '',
    amount: num(row.amount),
    balanceAfter: num(row.balance_after),
    reason: text(row.reason),
    createdAt: text(row.created_at),
  }));

export function toPayouts(raw: unknown): PayoutsData {
  const row = asRow(raw);
  return {
    minPayoutAmount: num(row.minPayoutAmount),
    payoutWithinDays: limit(row.payoutWithinDays),
    payoutHoldDays: num(row.payoutHoldDays),
    payouts: rows(row.payouts).map((payout) => ({
      id: num(payout.id),
      amount: num(payout.amount),
      status: oneOf(payout.status, ['requested', 'approved', 'rejected', 'settled'] as const, 'requested'),
      rejectionReason: text(payout.rejection_reason),
      bankReference: text(payout.bank_reference),
      requestedAt: text(payout.requested_at),
      reviewedAt: text(payout.reviewed_at),
    })),
  };
}

export function toPayoutRequest(raw: unknown): PayoutRequestResult {
  const row = asRow(raw);
  return { payoutId: num(row.payoutId), balance: num(row.balance), amount: num(row.amount) };
}

export function toBankDetails(raw: unknown): BankDetails | null {
  const details = asRow(raw).bankDetails;
  if (!details || typeof details !== 'object') return null;
  const row = asRow(details);
  return {
    accountHolderName: text(row.accountHolderName) ?? '',
    accountNumberMasked: text(row.bankAccountNumberMasked),
    ifscCode: text(row.ifscCode) ?? '',
    panMasked: text(row.panMasked),
    updatedAt: text(row.updatedAt),
    verifiedAt: text(row.verifiedAt),
  };
}

export const toPartnerTypes = (raw: unknown): PartnerType[] =>
  rows(raw)
    .map((row) => ({ id: num(row.id), name: text(row.name) ?? '' }))
    .filter((type) => type.id > 0 && type.name);

/** The backend wants the number with its country code. */
export const withCountryCode = (phone: string) => `+91${phone}`;

/** v4 partner portal API (`partnerAccessToken` cookie). Same JSON fields as before, in the v4 envelope. */
const V4 = '/api/v4/partners';
const data = async <T>(path: string) => unwrapData(await partnerClient.get<Envelope<T>>(`${V4}${path}`));
const post = async (path: string, body?: unknown) => assertOk(await partnerClient.post<Envelope<unknown>>(`${V4}${path}`, body));
const send = async (path: string, body?: unknown) => {
  await post(path, body);
};

export const partnerApi = {
  sendLoginOtp: (phone: string, captchaToken?: string) =>
    send('/auth/login/otp', { phone: withCountryCode(phone), ...captchaField(captchaToken) }),
  verifyLoginOtp: (phone: string, otp: string) => send('/auth/login/verify', { phone: withCountryCode(phone), otp }),
  sendSignupOtp: (input: SignupInput, captchaToken?: string) =>
    send('/auth/signup/otp', { ...input, phone: withCountryCode(input.phone), ...captchaField(captchaToken) }),
  verifySignupOtp: (input: SignupInput, otp: string) =>
    send('/auth/signup/verify', { ...input, phone: withCountryCode(input.phone), otp }),
  logout: () => send('/auth/logout'),
  partnerTypes: async () => toPartnerTypes(await data('/partner-types')),
  submitSignupDetails: (input: SignupDetailsInput) => send('/signup-details', input),
  profile: async () => toProfile(await data('/profile')),
  summary: async () => toSummary(await data('/summary')),
  friends: async () => toFriends(await data('/friends')),
  statement: async () => toStatement(await data('/statement')),
  pendingCommission: async () => toPendingCommission(await data('/pending-commission')),
  payouts: async () => toPayouts(await data('/payouts')),
  requestPayout: async (amount: number) => toPayoutRequest((await post('/payouts', { amount }))?.data),
  bankDetails: async () => toBankDetails(await data('/bank-details')),
  saveBankDetails: (input: BankDetailsInput) => send('/bank-details', input),
};
