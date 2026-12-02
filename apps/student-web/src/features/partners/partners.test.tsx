import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { env } from '@/shared/config/env';
import { navigation } from '@/test/setup';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import {
  partnerBaseUrl,
  partnerRoutes,
  toBankDetails,
  toFriends,
  toPartnerTypes,
  toPayouts,
  toPendingCommission,
  toProfile,
  toStatement,
  toSummary,
} from './api';
import { formatCity, suggestCities } from './cities';
import { PartnerBankDetails } from './components/bank-details';
import { PartnerDashboard } from './components/dashboard';
import { PartnerLogin } from './components/login-screen';
import { TermsPanel, TermsSidebarCard } from './components/partnership-terms';
import { PartnerPayouts } from './components/payouts';
import { PartnerSignup } from './components/signup-screen';
import { arrangement, describeEntry, displayLink, formatDate, formatPhone, inr, initials, toNameChars, toTenDigits } from './format';
import { bankDetailsSchema, payoutSchema, signupDetailsSchema } from './schemas';

const V4 = `${API}/api/v4/partners`;

const rawTiers = [
  { tier_number: 1, starts_at: 1, rate: 10 },
  { tier_number: 2, starts_at: 10, rate: 15 },
  { tier_number: 3, starts_at: 25, rate: 20 },
];
const rawProfile = {
  partner_name: 'Anita Sharma',
  partner_type_name: 'Teacher',
  kyc_status: 'verified',
  partner_track: 'individual',
  commission: {
    source: 'tier',
    rates_source: 'type',
    type: 'percent',
    commission_base: 'list_price',
    rate: 10,
    tier_number: 1,
    tier_count: 3,
    academic_year: '2026-27',
    previous_academic_year: '2025-26',
    paid_students_this_year: 0,
    paid_students_last_year: 0,
    carried_from_last_year: false,
    next_tier: { tier_number: 2, rate: 15, starts_at: 10, students_to_go: 10 },
    tiers: rawTiers,
    paid_referral_dates: [],
  },
};
const rawLegacy = {
  source: 'legacy',
  type: 'percent',
  rate: 15,
  floor: null,
  cap: 1500,
  until: '2027-03-31',
  commission_base: 'list_price',
  tiers: rawTiers,
};
const rawSummary = {
  code: 'ANITA50',
  shareLink: 'https://prepzy.ai/r/ANITA50',
  tier: 'paid',
  balance: 1250,
  lifetimeEarned: 2250,
  lifetimePaidOut: 1000,
  friendCount: 3,
  friendJoinCredit: 25,
  pendingUnsettled: 0,
  pendingCommission: 300,
  available: 1250,
  minPayoutAmount: 500,
  payoutWithinDays: 3,
  payoutHoldDays: 15,
};
const rawFriends = [
  { id: 1, status: 'paid', attributed_at: '2026-10-04T10:00:00Z', paid_at: '2026-10-10T10:00:00Z', friend_name: 'Riya Verma', friend_phone: '+91 98••• ••210', exam_name: 'CBSE', commission_amount: 450, commission_rate: 15, commission_pending: false, commission_credits_at: null,
    commissions: [{ state: 'credited', amount: 450, rate: 15, commission_type: 'percent', commission_base: 'list_price', base_amount: 3000, plan_name: 'Topper CBSE Full Year', paid_amount: 3540, gst_amount: 540, bought_at: '2026-10-10T10:00:00Z', credits_at: null, credited_at: '2026-10-25T10:00:00Z', cancelled_at: null, reversed_at: null, tier_number: 2, paid_referral_number: 10 }] },
  { id: 2, status: 'paid', attributed_at: '2026-11-01T10:00:00Z', paid_at: '2026-11-25T10:00:00Z', friend_name: 'Kabir Singh', friend_phone: '+91 91••• ••789', exam_name: 'NEET', commission_amount: '300.00', commission_rate: 10, commission_pending: true, commission_credits_at: '2026-12-10T10:00:00Z',
    commissions: [
      { state: 'pending', amount: 300, rate: 10, commission_type: 'percent', commission_base: 'list_price', base_amount: 3000, plan_name: 'NEET 2027', paid_amount: 2950, gst_amount: 450, bought_at: '2026-11-25T10:00:00Z', credits_at: '2026-12-10T10:00:00Z', credited_at: null, cancelled_at: null, reversed_at: null, tier_number: 1, paid_referral_number: 3 },
      { state: 'cancelled', amount: 120, rate: 10, commission_type: 'percent', commission_base: 'list_price', base_amount: 1200, plan_name: 'NEET Monthly', paid_amount: 1416, gst_amount: 216, bought_at: '2026-11-05T10:00:00Z', credits_at: null, credited_at: null, cancelled_at: '2026-11-12T10:00:00Z', reversed_at: null, tier_number: 1, paid_referral_number: 2 },
    ] },
  { id: 3, status: 'weird', attributed_at: null, paid_at: null, friend_name: '', friend_phone: null, exam_name: null, commission_amount: null, commission_rate: null, commission_pending: false, commission_credits_at: null },
];
const rawStatement = [
  { id: 3, entry_type: 'grant_manual', amount: '50.00', balance_after: '1250.00', reason: 'Festival bonus', created_at: '2026-10-28T10:00:00Z' },
  { id: 2, entry_type: 'grant_conversion', amount: '450.00', balance_after: '1200.00', reason: 'Partner commission credited (refund window over)', created_at: '2026-10-25T10:00:00Z' },
  { id: 1, entry_type: 'payout_settle', amount: '-1000.00', balance_after: '750.00', reason: null, created_at: '2026-09-18T10:00:00Z' },
];
const rawPending = [
  { id: 7, amount: 300, commission_rate: 10, student_name: 'Kabir Singh', exam_name: 'NEET', bought_at: '2026-11-25T10:00:00Z', credits_at: '2026-12-10T10:00:00Z' },
];
const rawPayouts = (payouts: unknown[], minPayoutAmount = 500, payoutWithinDays: number | null = 3) => ({
  success: true,
  data: { payouts, minPayoutAmount, payoutWithinDays, kycStatus: 'verified' },
});

function partnerHandlers(overrides: { profile?: unknown; summary?: unknown; payouts?: unknown; pending?: unknown } = {}) {
  return [
    http.get(`${V4}/profile`, () => HttpResponse.json({ success: true, data: overrides.profile ?? rawProfile })),
    http.get(`${V4}/summary`, () => HttpResponse.json({ success: true, data: overrides.summary ?? rawSummary })),
    http.get(`${V4}/friends`, () => HttpResponse.json({ success: true, data: rawFriends })),
    http.get(`${V4}/statement`, () => HttpResponse.json({ success: true, data: rawStatement })),
    http.get(`${V4}/pending-commission`, () => HttpResponse.json({ success: true, data: overrides.pending ?? rawPending })),
    http.get(`${V4}/payouts`, () => HttpResponse.json(overrides.payouts ?? rawPayouts([]))),
  ];
}

async function typeOtp(user: ReturnType<typeof userEvent.setup>, code: string) {
  for (const [i, digit] of [...code].entries()) await user.type(screen.getByLabelText(`Digit ${i + 1}`), digit);
}

describe('partner api normalisers and formatting', () => {
  it('normalises backend rows', () => {
    const tiers = [
      { tierNumber: 1, startsAt: 1, rate: 10 },
      { tierNumber: 2, startsAt: 10, rate: 15 },
      { tierNumber: 3, startsAt: 25, rate: 20 },
    ];
    expect(toProfile(rawProfile)).toEqual({
      name: 'Anita Sharma',
      typeName: 'Teacher',
      track: 'individual',
      kycStatus: 'verified',
      commission: {
        source: 'tier',
        ratesSource: 'type',
        commissionBase: 'list_price',
        rate: 10,
        tierNumber: 1,
        tierCount: 3,
        academicYear: '2026-27',
        previousAcademicYear: '2025-26',
        paidThisYear: 0,
        paidLastYear: 0,
        carriedFromLastYear: false,
        nextTier: { tierNumber: 2, rate: 15, startsAt: 10, studentsToGo: 10 },
        tiers,
        paidReferralDates: [],
      },
    });
    expect(toProfile({ ...rawProfile, commission: rawLegacy }).commission).toEqual({
      source: 'legacy',
      type: 'percent',
      rate: 15,
      floor: null,
      cap: 1500,
      until: '2027-03-31',
      commissionBase: 'list_price',
      tiers,
    });
    expect(toProfile({ kyc_status: 'odd' })).toMatchObject({ name: 'Partner', kycStatus: 'pending', commission: null });
    expect(toSummary(rawSummary)).toEqual({
      code: 'ANITA50',
      shareLink: 'https://prepzy.ai/r/ANITA50',
      balance: 1250,
      available: 1250,
      lifetimeEarned: 2250,
      lifetimePaidOut: 1000,
      pendingUnsettled: 0,
      pendingCommission: 300,
      friendCount: 3,
      friendJoinCredit: 25,
      minPayoutAmount: 500,
      payoutWithinDays: 3,
      payoutHoldDays: 15,
    });
    expect(toSummary(null)).toEqual({
      code: '',
      shareLink: '',
      balance: 0,
      available: 0,
      lifetimeEarned: 0,
      lifetimePaidOut: 0,
      pendingUnsettled: 0,
      pendingCommission: 0,
      friendCount: 0,
      friendJoinCredit: 0,
      minPayoutAmount: 0,
      payoutWithinDays: null,
      payoutHoldDays: 0,
    });
    const friends = toFriends(rawFriends);
    expect(friends[0]).toEqual({
      id: 1,
      status: 'paid',
      attributedAt: '2026-10-04T10:00:00Z',
      paidAt: '2026-10-10T10:00:00Z',
      name: 'Riya Verma',
      phone: '+91 98••• ••210',
      examName: 'CBSE',
      commissionAmount: 450,
      commissionRate: 15,
      commissionPending: false,
      commissionCreditsAt: null,
      commissions: [expect.objectContaining({ state: 'credited', amount: 450, planName: 'Topper CBSE Full Year' })],
    });
    expect(friends[1]).toMatchObject({ commissionAmount: 300, commissionPending: true, commissionCreditsAt: '2026-12-10T10:00:00Z' });
    expect(friends[2]).toMatchObject({ status: 'joined', name: null, commissionAmount: null, commissionRate: null, commissionPending: false });
    expect(toFriends('nope')).toEqual([]);
    expect(toPendingCommission(rawPending)).toEqual([
      { id: 7, amount: 300, commissionRate: 10, studentName: 'Kabir Singh', examName: 'NEET', boughtAt: '2026-11-25T10:00:00Z', creditsAt: '2026-12-10T10:00:00Z' },
    ]);
    expect(toPendingCommission([{ id: 8 }])).toEqual([
      { id: 8, amount: 0, commissionRate: null, studentName: null, examName: null, boughtAt: null, creditsAt: null },
    ]);
    expect(toStatement(rawStatement)[2]).toMatchObject({ amount: -1000, balanceAfter: 750, entryType: 'payout_settle' });
    expect(toPayouts({ payouts: [{ id: 1, amount: '600.00', status: 'bad' }], minPayoutAmount: '500' })).toEqual({
      minPayoutAmount: 500,
      payoutWithinDays: null,
      payoutHoldDays: 0,
      payouts: [{ id: 1, amount: 600, status: 'requested', rejectionReason: null, bankReference: null, requestedAt: null, reviewedAt: null }],
    });
    expect(toBankDetails({ bankDetails: null })).toBeNull();
    expect(toBankDetails({ bankDetails: { accountHolderName: 'A', bankAccountNumberMasked: 'XX12', ifscCode: 'HDFC0000123', panMasked: null } })).toEqual({
      accountHolderName: 'A',
      accountNumberMasked: 'XX12',
      ifscCode: 'HDFC0000123',
      panMasked: null,
      updatedAt: null,
      verifiedAt: null,
    });
    expect(toPartnerTypes([{ id: 1, name: 'Parent' }, { id: 0, name: 'x' }, { id: 2 }])).toEqual([{ id: 1, name: 'Parent' }]);
  });

  it('formats money in INR, dates, phones and names', () => {
    expect(inr(1250)).toBe('₹1,250');
    expect(inr('50.5')).toBe('₹50.5');
    expect(inr(null)).toBe('₹0');
    expect(formatDate(null)).toBe('—');
    expect(formatDate('not a date')).toBe('—');
    expect(formatDate('2026-10-05T10:00:00Z')).toMatch(/05 Oct 2026/);
    expect(formatPhone('9876543210')).toBe('+91 98765 43210');
    expect(toTenDigits('+91 98765 43210')).toBe('9876543210');
    expect(toTenDigits('098765 43210')).toBe('9876543210');
    expect(toTenDigits('12345678901234')).toBe('1234567890');
    expect(toNameChars(' Mary  Ann3')).toBe('Mary Ann');
    expect(initials('anita sharma')).toBe('AS');
    expect(initials('  ')).toBe('P');
    expect(displayLink('https://prepzy.ai/r/X')).toBe('prepzy.ai/r/X');
    expect(describeEntry({ reason: null, entryType: 'grant_conversion' })).toBe('Commission credited');
    expect(describeEntry({ reason: null, entryType: 'custom' })).toBe('custom');
    const profile = toProfile(rawProfile);
    expect(arrangement(profile)).toBe('Commission 10%');
    expect(arrangement(toProfile({ ...rawProfile, commission: rawLegacy }))).toBe('Commission 15%');
    expect(
      arrangement({
        ...profile,
        commission: { source: 'legacy', type: 'fixed', fixedAmount: 300, until: '2027-03-31', commissionBase: 'list_price', tiers: [] },
      }),
    ).toBe('₹300 per paid student');
    expect(arrangement({ ...profile, commission: null })).toBe('No commission set yet');
  });

  it('suggests cities, narrowing by state after a comma', () => {
    expect(suggestCities('')).toEqual([]);
    expect(formatCity(suggestCities('hyd')[0]!)).toBe('Hyderabad, Telangana');
    expect(suggestCities('aurangabad, bih').map(formatCity)).toEqual(['Aurangabad, Bihar']);
    expect(suggestCities('a').length).toBeLessThanOrEqual(8);
  });

  it('uses the partner API host, and the main API on plain localhost like the previous app', () => {
    expect(partnerBaseUrl('partners.prepzy.ai')).toBe(env.partnerApiUrl);
    expect(partnerBaseUrl(null)).toBe(env.partnerApiUrl);
    expect(partnerBaseUrl('localhost')).toBe(env.apiUrl);
    expect(partnerRoutes).toEqual({
      login: '/partners/login',
      signup: '/partners/signup',
      dashboard: '/partners/dashboard',
      payouts: '/partners/payouts',
      bankDetails: '/partners/bank-details',
    });
  });
});

describe('partner schemas', () => {
  it('validates IFSC, PAN and account number like the previous app', () => {
    const ok = bankDetailsSchema.safeParse({ accountHolderName: 'Anita', bankAccountNumber: '123456789', ifscCode: 'hdfc0000123', pan: 'abcpv1234x' });
    expect(ok.success && ok.data).toMatchObject({ ifscCode: 'HDFC0000123', pan: 'ABCPV1234X' });
    const bad = bankDetailsSchema.safeParse({ accountHolderName: ' ', bankAccountNumber: '12', ifscCode: 'HDFC1000123', pan: 'ABC' });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues.map((issue) => issue.message)).toEqual([
      'Full legal name is required',
      'Enter a valid account number (9-18 digits)',
      'Enter a valid IFSC code',
      'Enter a valid PAN (e.g. ABCPV1234X)',
    ]);
  });

  it('checks the payout amount against the minimum and the balance', () => {
    const schema = payoutSchema(500, 1250);
    expect(schema.safeParse({ amount: '600' }).success).toBe(true);
    expect(schema.safeParse({ amount: '100' }).error?.issues[0]?.message).toBe('The minimum payout is ₹500');
    expect(schema.safeParse({ amount: '1250' }).success).toBe(true);
    expect(schema.safeParse({ amount: '5000' }).error?.issues[0]?.message).toBe('That is more than your balance');
    expect(schema.safeParse({ amount: 'abc' }).success).toBe(false);
  });

  it('requires a partner type, a valid email, a city and the 18+ confirmation', () => {
    const result = signupDetailsSchema.safeParse({ partnerTypeId: 0, email: 'x', city: '', adultConfirmed: false, registeredForChild: false });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      'Please choose what describes you best.',
      'Please enter a valid email address.',
      'Please enter your city and state.',
      'Please confirm you are 18 or older.',
    ]);
    const ok = signupDetailsSchema.safeParse({ partnerTypeId: 2, email: 'a@b.in', city: 'Pune', adultConfirmed: true, registeredForChild: true });
    expect(ok.data).toEqual({ partnerTypeId: 2, email: 'a@b.in', city: 'Pune', adultConfirmed: true, registeredForChild: true });
  });
});

describe('partner login', () => {
  it('sends the OTP, verifies it and opens the dashboard', async () => {
    const user = userEvent.setup();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${V4}/auth/login/otp`, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ success: true });
      }),
      http.post(`${V4}/auth/login/verify`, async ({ request }) => {
        const body = (await request.json()) as { otp: string };
        return body.otp === '123456'
          ? HttpResponse.json({ success: true })
          : HttpResponse.json({ success: false, message: 'Incorrect OTP', code: 'INVALID_OTP', data: null }, { status: 400 });
      }),
    );
    renderWithProviders(<PartnerLogin />);

    await user.click(screen.getByRole('button', { name: 'Get OTP on WhatsApp' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Please enter a valid 10-digit mobile number.');

    await user.click(screen.getByLabelText('Mobile number'));
    await user.paste('+91 98765 43210');
    await user.click(screen.getByRole('button', { name: 'Get OTP on WhatsApp' }));
    expect(await screen.findAllByText('Verify your number')).not.toHaveLength(0);
    expect(bodies).toEqual([{ phone: '+919876543210' }]);
    expect(screen.getByText('Resend in 30s')).toBeInTheDocument();

    await typeOtp(user, '111111');
    await user.click(screen.getByRole('button', { name: 'Verify & sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect OTP');
    expect(screen.getByLabelText('Digit 1')).toHaveValue('');

    await typeOtp(user, '123456');
    await user.click(screen.getByRole('button', { name: 'Verify & sign in' }));
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/partners/dashboard'));
  });

  it('shows the server error when the number has no partner account', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(`${V4}/auth/login/otp`, () =>
        HttpResponse.json({ success: false, message: 'No partner account found for this phone number', code: 'PARTNER_NOT_FOUND', data: null }, { status: 404 }),
      ),
    );
    renderWithProviders(<PartnerLogin />);
    await user.type(screen.getByLabelText('Mobile number'), '9876543210');
    await user.click(screen.getByRole('button', { name: 'Get OTP on WhatsApp' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No partner account found for this phone number');
    expect(screen.getByRole('link', { name: 'Become a partner' })).toHaveAttribute('href', '/partners/signup');
  });
});

describe('partner sign-up', () => {
  // A long flow (sign-up, OTP, details with the 18+ step): more than the default 5 s on a busy machine
  it('runs name + phone → OTP → details (validated) → success', { timeout: 20_000 }, async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.post(`${V4}/auth/signup/otp`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ success: true, accountId: 9 });
      }),
      http.post(`${V4}/auth/signup/verify`, () => HttpResponse.json({ success: true })),
      http.get(`${V4}/partner-types`, () => HttpResponse.json({ success: true, data: [{ id: 1, name: 'Parent' }, { id: 2, name: 'Teacher' }] })),
      http.post(`${V4}/signup-details`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ success: true, message: 'Details submitted for review' });
      }),
      http.get(`${V4}/summary`, () => HttpResponse.json({ success: true, data: rawSummary })),
    );
    renderWithProviders(<PartnerSignup />);

    await user.click(screen.getByRole('button', { name: 'Get OTP on WhatsApp' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Please enter your first name.');

    await user.type(screen.getByLabelText('First name'), 'Anita9');
    expect(screen.getByLabelText('First name')).toHaveValue('Anita');
    await user.type(screen.getByLabelText('Last name'), 'Sharma');
    await user.type(screen.getByLabelText('Mobile number'), '9876543210');
    await user.click(screen.getByRole('button', { name: 'Get OTP on WhatsApp' }));

    await typeOtp(user, '123456');
    await user.click(screen.getByRole('button', { name: 'Verify & continue' }));
    expect(sent[0]).toEqual({ firstName: 'Anita', lastName: 'Sharma', phone: '+919876543210' });

    const submit = await screen.findByRole('button', { name: 'Submit details' });
    await screen.findByRole('radio', { name: 'Teacher' });
    await user.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent('Please choose what describes you best.');

    await user.click(screen.getByRole('radio', { name: 'Teacher' }));
    await user.type(screen.getByLabelText(/^Email/), 'bad');
    await user.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent('Please enter a valid email address.');

    await user.clear(screen.getByLabelText(/^Email/));
    await user.type(screen.getByLabelText(/^Email/), 'anita@example.com');
    const city = screen.getByRole('combobox');
    await user.type(city, 'hyd');
    await user.click(await screen.findByRole('option', { name: /Hyderabad/ }));
    expect(city).toHaveValue('Hyderabad, Telangana');

    // Blocked until the 18+ box is ticked: the error sits at the box
    const adult = screen.getByRole('checkbox', { name: 'I am 18 or older' });
    expect(adult).toHaveAccessibleDescription(/For a student under 18, the parent signs up and is the partner/);
    await user.click(submit);
    expect(await screen.findByText('Please confirm you are 18 or older.')).toBeInTheDocument();
    expect(adult).toHaveAttribute('aria-invalid', 'true');
    expect(adult).toHaveAccessibleDescription(/Please confirm you are 18 or older\./);
    expect(sent).toHaveLength(1);

    await user.click(adult);
    await user.click(screen.getByRole('checkbox', { name: "I'm registering for my child (I'll be the partner)" }));
    await user.click(submit);

    expect(await screen.findAllByText('prepzy.ai/r/ANITA50')).not.toHaveLength(0);
    expect(sent[1]).toEqual({
      partnerTypeId: 2,
      email: 'anita@example.com',
      city: 'Hyderabad, Telangana',
      adultConfirmed: true,
      registeredForChild: true,
    });
    await user.click(screen.getAllByRole('button', { name: 'Go to my dashboard' })[0]!);
    expect(navigation.push).toHaveBeenCalledWith('/partners/dashboard');
  });

  it('city input supports the keyboard and free text', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(`${V4}/auth/signup/otp`, () => HttpResponse.json({ success: true })),
      http.post(`${V4}/auth/signup/verify`, () => HttpResponse.json({ success: true })),
      http.get(`${V4}/partner-types`, () => HttpResponse.json({ success: false, message: 'boom', code: 'INTERNAL_ERROR', data: null }, { status: 500 })),
      http.post(`${V4}/auth/logout`, () => HttpResponse.json({ success: true })),
    );
    renderWithProviders(<PartnerSignup />);
    await user.type(screen.getByLabelText('First name'), 'Anita');
    await user.type(screen.getByLabelText('Mobile number'), '9876543210');
    await user.click(screen.getByRole('button', { name: 'Get OTP on WhatsApp' }));
    await typeOtp(user, '123456');
    await user.click(screen.getByRole('button', { name: 'Verify & continue' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('boom');
    const city = screen.getByRole('combobox');
    await user.type(city, 'pun');
    await user.keyboard('{ArrowDown}{ArrowUp}{Enter}');
    expect(city).not.toHaveValue('pun');
    await user.clear(city);
    await user.type(city, 'Smalltown{Escape}');
    expect(city).toHaveValue('Smalltown');

    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('heading', { name: 'Become a partner' })).toBeInTheDocument();
  });
});

describe('partnership terms', () => {
  const tierProfile = (commission: Record<string, unknown>) =>
    toProfile({ ...rawProfile, commission: { ...rawProfile.commission, ...commission } });
  const NOW = new Date('2026-11-28T10:00:00Z');

  it('sidebar card: the commission, tier, type and track, and the Partner Terms link; never "your rate"', () => {
    render(<TermsSidebarCard profile={tierProfile({ rate: 15, tier_number: 2 })} />);
    const card = screen.getByRole('region', { name: 'Your partnership terms' });
    expect(card).toHaveTextContent('Commission 15%');
    expect(within(card).getByText('Tier 2')).toBeInTheDocument();
    expect(within(card).getByText('Teacher · Individual')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Partner Terms' })).toHaveAttribute('href', `${env.parentDomain}/terms#partner-program`);
    expect(card).not.toHaveTextContent(/your rate/i);
  });

  it('sidebar card: an old negotiated rate (percent or fixed) until its date, and no commission set', () => {
    const legacy = (commission: Record<string, unknown>) => toProfile({ ...rawProfile, partner_track: 'institution', commission: { ...rawLegacy, ...commission } });
    const { rerender } = render(<TermsSidebarCard profile={legacy({})} />);
    const card = () => screen.getByRole('region', { name: 'Your partnership terms' });
    expect(card()).toHaveTextContent('Commission 15%');
    expect(within(card()).getByText('Until 31 Mar 2027')).toBeInTheDocument();
    expect(within(card()).getByText('Teacher · Institution')).toBeInTheDocument();
    rerender(<TermsSidebarCard profile={legacy({ type: 'fixed', fixed_amount: 300 })} />);
    expect(card()).toHaveTextContent('₹300 per paid student');
    rerender(<TermsSidebarCard profile={toProfile({ partner_name: 'A', commission: null })} />);
    expect(card()).toHaveTextContent('Commission not set yet');
    expect(within(card()).getByText('Individual')).toBeInTheDocument();
  });

  it('home panel: commission, tier and the paid referrals graph for the academic year, with each higher tier marked', () => {
    render(
      <TermsPanel
        now={NOW}
        profile={tierProfile({
          rate: 15,
          tier_number: 2,
          paid_students_this_year: 3,
          paid_referral_dates: ['2026-05-02T10:00:00Z', '2026-09-10T10:00:00Z', '2026-11-03T10:00:00Z', 'not a date'],
        })}
      />,
    );
    const panel = screen.getByRole('region', { name: 'Your partnership terms' });
    expect(panel).toHaveTextContent('Commission15%Tier 2');
    const graph = within(panel).getByRole('img', { name: 'Paid referrals this academic year: 3 · 28 Nov 2026' });
    expect(graph).toHaveTextContent('10 paid referrals → 15%');
    expect(graph).toHaveTextContent('25 paid referrals → 20%');
    for (const month of ['Apr', 'Nov', 'Mar']) expect(within(graph).getByText(month)).toBeInTheDocument();
    // Three steps up (the unreadable date is skipped), then flat to today
    const line = graph.querySelectorAll('path')[1]!.getAttribute('d')!;
    expect(line.match(/V/g)).toHaveLength(3);
    expect(panel).toHaveTextContent('Paid referrals, April 2026 – March 2027');
  });

  it('home panel: an old negotiated rate shows its end date and the tier rates after it; no tiers shows a note', () => {
    const { rerender } = render(<TermsPanel profile={toProfile({ ...rawProfile, commission: rawLegacy })} />);
    const panel = () => screen.getByRole('region', { name: 'Your partnership terms' });
    expect(panel()).toHaveTextContent('Until 31 Mar 2027');
    expect(panel()).toHaveTextContent('From 1 Apr 2027: 10% / 15% / 20% by paid referrals');
    expect(within(panel()).queryByRole('img')).not.toBeInTheDocument();
    rerender(<TermsPanel profile={toProfile({ ...rawProfile, commission: { ...rawLegacy, until: null, tiers: [] } })} />);
    expect(panel()).toHaveTextContent('Then commission by paid referrals');
    rerender(<TermsPanel profile={toProfile({ partner_name: 'A', commission: null })} />);
    expect(panel()).toHaveTextContent('Your commission will show here once Prepzy sets it.');
  });
});

describe('partner dashboard', () => {
  it('shows the money cards, terms, link, and one row per student that opens to its purchase', async () => {
    const user = userEvent.setup();
    server.use(
      ...partnerHandlers({
        payouts: rawPayouts([{ id: 1, amount: '612.40', status: 'settled', requested_at: '2026-11-12T10:00:00Z', reviewed_at: '2026-11-15T10:00:00Z' }]),
      }),
    );
    renderWithProviders(<PartnerDashboard />);
    expect(await screen.findByRole('heading', { name: 'Welcome back, Anita' })).toBeInTheDocument();
    expect(screen.getByText(/^Your referrals in \d{4}–\d{2}, as of /)).toBeInTheDocument();
    expect(screen.getByText('Balance').nextSibling).toHaveTextContent('₹1,250.00');
    expect(screen.getByText('Ready to withdraw')).toBeInTheDocument();
    expect(screen.getByText('Pending').nextSibling).toHaveTextContent('₹300.00');
    expect(screen.getByText('Credited after the 15-day refund window')).toBeInTheDocument();
    expect(screen.getByText('Paid out to date').nextSibling).toHaveTextContent('₹1,000.00');
    expect(await screen.findByText('Last payout ₹612.40 on 15 Nov')).toBeInTheDocument();
    expect(screen.getByText('Request any amount from ₹500 up to your balance.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Request payout' })).toHaveAttribute('href', '/partners/payouts');
    expect(screen.queryByText(/statement/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Pending commission' })).not.toBeInTheDocument();

    // The link card: copy, and WhatsApp with the student's ₹ credit
    const link = screen.getByRole('region', { name: 'Your partner link' });
    expect(link).toHaveTextContent('prepzy.ai/r/ANITA50');
    const whatsapp = within(link).getByRole('link', { name: 'Share on WhatsApp' }).getAttribute('href')!;
    expect(decodeURIComponent(whatsapp)).toContain('30 days of the full Topper plan free + ₹25 in Prepzy credits');
    await user.click(within(link).getByRole('button', { name: 'Copy' }));
    expect(await within(link).findByText('Copied!')).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe('https://prepzy.ai/r/ANITA50');

    // Referrals: filters with counts; credited, pending and no-purchase rows
    const list = screen.getByRole('region', { name: 'Your referrals' });
    expect(within(list).getByRole('button', { name: 'All · 3' })).toHaveAttribute('aria-pressed', 'true');
    const riya = within(list).getByRole('button', { name: /Riya Verma/ });
    expect(riya).toHaveTextContent('CBSE · Topper CBSE Full Year');
    expect(riya).toHaveTextContent('₹450.00');
    const kabir = within(list).getByRole('button', { name: /Kabir Singh/ });
    expect(kabir).toHaveTextContent('₹0.00+₹300.00 pending');
    expect(within(list).getByRole('button', { name: /Student/ })).toHaveTextContent('No purchase yet');

    await user.click(riya);
    expect(riya).toHaveAttribute('aria-expanded', 'true');
    const riyaPanel = document.getElementById(riya.getAttribute('aria-controls')!)!;
    expect(riyaPanel).toHaveTextContent('10 Oct · Topper CBSE Full Year');
    expect(riyaPanel).toHaveTextContent('₹3,540.00 paid (₹540.00 GST) · 15% of ₹3,000.00 plan price before GST');
    expect(riyaPanel).toHaveTextContent('+₹450.00Credited 25 Oct');
    expect(riyaPanel).toHaveTextContent('Your 10th paid referral this year, so your commission moved to 15% from this purchase.');

    await user.click(kabir);
    expect(riya).toHaveAttribute('aria-expanded', 'false');
    const kabirPanel = document.getElementById(kabir.getAttribute('aria-controls')!)!;
    expect(kabirPanel).toHaveTextContent('+₹300.00Credits on 10 Dec');
    // An earlier plan refunded in the window: struck through, never credited
    expect(kabirPanel).toHaveTextContent('₹1,416.00 paid (₹216.00 GST) · refunded 12 Nov');
    expect(within(kabirPanel).getByText('₹120.00')).toHaveClass('line-through');
    expect(kabirPanel).toHaveTextContent('Cancelled, not credited');

    await user.click(within(list).getByRole('button', { name: 'No purchase yet · 1' }));
    expect(within(list).queryByRole('button', { name: /Riya Verma/ })).not.toBeInTheDocument();
    expect(list).toHaveTextContent('Showing 1 of 1');
    await user.click(within(list).getByRole('button', { name: /Student/ }));
    expect(list).toHaveTextContent('The first paid plan This student buys earns you commission.');
    await user.click(within(list).getByRole('button', { name: 'Bought a plan · 2' }));
    expect(within(list).queryByRole('button', { name: /Student/ })).not.toBeInTheDocument();
  });

  it('notes a refunded student and one whose commission was taken back; an open request on the payout card', async () => {
    const user = userEvent.setup();
    const base = { attributed_at: '2026-11-01T10:00:00Z', paid_at: null, friend_phone: null, exam_name: 'CBSE', commission_amount: null, commission_rate: null, commission_pending: false, commission_credits_at: null };
    const line = { amount: 100, rate: 10, commission_type: 'percent', commission_base: 'after_discount', base_amount: 1000, plan_name: null, paid_amount: null, gst_amount: null, bought_at: null, credits_at: null, credited_at: null, cancelled_at: null, reversed_at: null, tier_number: 1, paid_referral_number: 1 };
    server.use(
      http.get(`${V4}/friends`, () =>
        HttpResponse.json({
          success: true,
          data: [
            { ...base, id: 1, status: 'joined', friend_name: 'Meera S', commissions: [{ ...line, state: 'cancelled' }] },
            { ...base, id: 2, status: 'joined', friend_name: 'Om P', commissions: [{ ...line, state: 'reversed', reversed_at: '2026-11-20T10:00:00Z' }] },
          ],
        }),
      ),
      ...partnerHandlers({ payouts: rawPayouts([{ id: 3, amount: '600', status: 'requested', requested_at: '2026-11-25T10:00:00Z' }]) }),
    );
    renderWithProviders(<PartnerDashboard />);
    expect(await screen.findByText('Your request for ₹600.00 is in progress.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See your payout' })).toHaveAttribute('href', '/partners/payouts');
    const meera = await screen.findByRole('button', { name: /Meera S/ });
    expect(meera).toHaveTextContent('Refunded');
    await user.click(meera);
    expect(screen.getByText(/Refunded within the refund window, so no commission was credited and Meera doesn't count towards your tier/)).toBeInTheDocument();
    const om = screen.getByRole('button', { name: /Om P/ });
    expect(om).toHaveTextContent('Taken back');
    await user.click(om);
    const omPanel = document.getElementById(om.getAttribute('aria-controls')!)!;
    expect(omPanel).toHaveTextContent('10% of ₹1,000.00 price paid before GST');
    expect(omPanel).toHaveTextContent('Taken back 20 Nov');
    expect(omPanel).toHaveTextContent('Om was refunded after the refund window, so the commission was taken back');
  });

  it('shows the first steps for a new partner: share, KYC, how it works (our rules) and the terms', async () => {
    server.use(
      ...partnerHandlers({
        profile: { ...rawProfile, kyc_status: 'pending' },
        summary: { ...rawSummary, balance: 0, lifetimeEarned: 0, friendCount: 0, pendingCommission: 0, friendJoinCredit: 100, minPayoutAmount: 100 },
      }),
    );
    renderWithProviders(<PartnerDashboard />);
    expect(await screen.findByRole('heading', { name: 'No referrals yet' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Welcome, Anita Sharma' })).toBeInTheDocument();
    expect(screen.getByText('Share your link and start earning.')).toBeInTheDocument();
    expect(screen.getByText(/You earn commission when they buy their first plan: 10% to start, rising to 15% and 20% as more of your students buy a plan\./)).toBeInTheDocument();
    expect(screen.getByText('Balance ₹0')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add KYC details' })).toHaveAttribute('href', '/partners/bank-details');
    const steps = screen.getByRole('region', { name: 'How it works' });
    expect(steps).toHaveTextContent('New Prepzy accounts created with your link are linked to you. Each student gets ₹100 in Prepzy credits.');
    expect(steps).toHaveTextContent("10–20% of the plan price before discounts, excluding GST, on each student's first paid plan.");
    expect(steps).toHaveTextContent('Commission is credited 15 days after each purchase. Request a payout once your balance is ₹100 or more.');
    expect(steps).not.toHaveTextContent(/12 months|renewal/i);
    expect(screen.getAllByRole('region', { name: 'Your partnership terms' })).toHaveLength(2);
  });

  it('offers a retry when the account cannot be loaded', async () => {
    const user = userEvent.setup();
    let fail = true;
    server.use(
      http.get(`${V4}/summary`, () =>
        fail ? HttpResponse.json({ message: 'down' }, { status: 500 }) : HttpResponse.json({ success: true, data: rawSummary }),
      ),
      ...partnerHandlers(),
    );
    renderWithProviders(<PartnerDashboard />);
    expect(await screen.findByText("We couldn't load your partner account.")).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Welcome back, Anita' })).toBeInTheDocument();
  });

  it('sends an unfinished sign-up (no profile) back to sign-up', async () => {
    let loggedOut = false;
    server.use(
      http.get(`${V4}/profile`, () => HttpResponse.json({ success: false, message: 'Partner profile not found', code: 'PARTNER_PROFILE_NOT_FOUND', data: null }, { status: 404 })),
      ...partnerHandlers(),
      http.post(`${V4}/auth/logout`, () => {
        loggedOut = true;
        return HttpResponse.json({ success: true });
      }),
    );
    renderWithProviders(<PartnerDashboard />);
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/partners/signup'));
    expect(loggedOut).toBe(true);
  });

  it('logs out, clears the cache and returns to the partner login', async () => {
    const user = userEvent.setup();
    server.use(...partnerHandlers(), http.post(`${V4}/auth/logout`, () => HttpResponse.json({ success: true })));
    const { queryClient } = renderWithProviders(<PartnerDashboard />);
    await user.click(await screen.findByRole('button', { name: 'Logout' }));
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/partners/login'));
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });
});

describe('partner payouts', () => {
  const verifiedBank = http.get(`${V4}/bank-details`, () =>
    HttpResponse.json({
      success: true,
      data: { kycStatus: 'verified', bankDetails: { accountHolderName: 'Anita Sharma', bankAccountNumberMasked: '••••4471', ifscCode: 'HDFC0000123', panMasked: '••••234X' } },
    }),
  );
  const payouts = [
    { id: 2, amount: '400.00', status: 'rejected', rejection_reason: 'Bank name mismatch', requested_at: '2026-10-05T10:00:00Z', reviewed_at: '2026-10-07T10:00:00Z' },
    { id: 1, amount: '1000.00', status: 'settled', rejection_reason: null, bank_reference: 'HDFC2608', requested_at: '2026-08-01T10:00:00Z', reviewed_at: '2026-08-04T10:00:00Z' },
  ];

  it('requests a payout (nothing leaves the balance until it is paid) and lists the history', async () => {
    const user = userEvent.setup();
    let requested: unknown;
    server.use(
      verifiedBank,
      ...partnerHandlers({ payouts: rawPayouts(payouts) }),
      http.post(`${V4}/payouts`, async ({ request }) => {
        requested = await request.json();
        return HttpResponse.json({ success: true, message: 'Payout requested', data: { payoutId: 3, balance: 1250, amount: 600 } });
      }),
    );
    renderWithProviders(<PartnerPayouts />);
    expect(await screen.findByText('Reason: Bank name mismatch')).toBeInTheDocument();
    expect(screen.getByText(/This request was rejected on 7 Oct. Nothing was taken from your balance/)).toBeInTheDocument();
    expect(screen.getByText(/Request a payout whenever your balance is ₹500 or more. Commission is credited 15 days after each purchase./)).toBeInTheDocument();
    const form = screen.getByRole('form', { name: 'Request a payout' });
    expect(form).toHaveTextContent('Minimum payout₹500');
    expect(form).toHaveTextContent('Pending₹300.00 · credits 10 Dec');
    expect(form).toHaveTextContent('KYCVerified');
    expect(await within(form).findByText('HDFC ••4471')).toBeInTheDocument();
    expect(form).toHaveTextContent('One request at a time. Prepzy checks the referrals behind it and pays within 3 working days.');
    const history = screen.getByRole('region', { name: 'Payout history' });
    expect(history).toHaveTextContent('Paid out to date ₹1,000.00');
    expect(history).toHaveTextContent('Paid 4 Aug 2026Requested 1 Aug 2026UTR HDFC2608₹1,000.00Paid');
    expect(screen.queryByText(/statement/i)).not.toBeInTheDocument();

    const button = screen.getByRole('button', { name: 'Request payout' });
    const amount = screen.getByLabelText('Amount to withdraw');
    expect(amount).toHaveValue(1250);
    await waitFor(() => expect(button).toBeEnabled());
    await user.clear(amount);
    expect(button).toBeDisabled();
    await user.type(amount, '100');
    expect(await screen.findByText('The minimum payout is ₹500')).toBeInTheDocument();
    expect(button).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Max' }));
    expect(amount).toHaveValue(1250);
    await user.clear(amount);
    await user.type(amount, '600');
    await waitFor(() => expect(button).toBeEnabled());
    await user.click(button);
    expect(await screen.findByText('Payout requested. It stays in your balance until it is paid.')).toBeInTheDocument();
    expect(requested).toEqual({ amount: 600 });
  });

  it('says how much can be requested when the rest is still pending', async () => {
    const user = userEvent.setup();
    server.use(
      ...partnerHandlers(),
      http.post(`${V4}/payouts`, () =>
        HttpResponse.json({ success: false, message: 'x', code: 'INSUFFICIENT_BALANCE', details: { balance: 650, pending: 600 }, data: null }, { status: 400 }),
      ),
    );
    renderWithProviders(<PartnerPayouts />);
    expect(await screen.findByText('No payout requests yet.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Amount to withdraw'));
    await user.type(screen.getByLabelText('Amount to withdraw'), '700');
    await user.click(screen.getByRole('button', { name: 'Request payout' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "You can request up to ₹650. ₹600 is still pending and is added to your balance when each student's refund window ends.",
    );
  });

  it('an open request: Requested → Approved → Paid with dates, and no new request', async () => {
    server.use(
      verifiedBank,
      ...partnerHandlers({
        payouts: rawPayouts([{ id: 3, amount: '600', status: 'approved', requested_at: '2026-11-12T10:00:00Z', reviewed_at: '2026-11-13T10:00:00Z' }]),
      }),
    );
    renderWithProviders(<PartnerPayouts />);
    expect(await screen.findByText(/Your request for/)).toHaveTextContent('Your request for ₹600.00 is in progress. You can make a new request once it is paid.');
    expect(screen.queryByLabelText('Amount to withdraw')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Request payout' })).toBeDisabled();
    const latest = screen.getByRole('region', { name: 'Latest request' });
    expect(latest).toHaveTextContent('In progress');
    expect(within(latest).getByRole('list', { name: 'Request progress' })).toHaveTextContent('Requested12 NovApproved13 Nov3PaidPending');
    expect(latest).toHaveTextContent('Prepzy is checking the referrals behind this request.');
  });

  it('a paid request shows the UTR; the approval step has no date once paid', async () => {
    server.use(verifiedBank, ...partnerHandlers({ payouts: rawPayouts([payouts[1]]) }));
    renderWithProviders(<PartnerPayouts />);
    const latest = await screen.findByRole('region', { name: 'Latest request' });
    expect(within(latest).getByRole('list', { name: 'Request progress' })).toHaveTextContent('Requested1 AugApprovedDonePaid4 Aug');
    expect(latest).toHaveTextContent('UTR HDFC2608');
  });

  it('explains what is missing: KYC, KYC under review, the minimum, or a new partner with nothing yet', async () => {
    const view = async (profile: Record<string, unknown>, summary: Record<string, unknown>) => {
      server.use(...partnerHandlers({ profile: { ...rawProfile, ...profile }, summary: { ...rawSummary, ...summary } }));
      const result = renderWithProviders(<PartnerPayouts />);
      const form = await screen.findByRole('form', { name: 'Request a payout' });
      return { form, unmount: result.unmount };
    };
    let shown = await view({ kyc_status: 'pending' }, {});
    expect(shown.form).toHaveTextContent('Complete KYC before you can request a payout of your balance.');
    expect(within(shown.form).getByRole('link', { name: 'Add KYC details' })).toHaveAttribute('href', '/partners/bank-details');
    expect(shown.form).toHaveTextContent('KYCNot verified');
    expect(shown.form).toHaveTextContent('Paid to—');
    expect(screen.getByText('No payouts yet. Once your KYC is verified, request a payout of ₹500 or more.')).toBeInTheDocument();
    shown.unmount();

    shown = await view({ kyc_status: 'submitted' }, {});
    expect(shown.form).toHaveTextContent('Your KYC is under review. You can request a payout once it is verified.');
    expect(shown.form).toHaveTextContent('KYCUnder review');
    shown.unmount();

    shown = await view({}, { balance: 400 });
    expect(shown.form).toHaveTextContent('You need a balance of at least ₹500 to request a payout. ₹100.00 to go.');
    shown.unmount();

    shown = await view({ kyc_status: 'pending' }, { balance: 0, pendingCommission: 0 });
    expect(shown.form).toHaveTextContent('Your balance is ₹0. Commission is credited 15 days after a student buys a plan. To request a payout you need ₹500 and verified KYC.');
    expect(shown.form).toHaveTextContent('Pending₹0.00');
  });

  it('shows the API error when the request is refused', async () => {
    const user = userEvent.setup();
    server.use(
      ...partnerHandlers(),
      http.post(`${V4}/payouts`, () => HttpResponse.json({ success: false, message: 'Insufficient balance', code: 'INSUFFICIENT_BALANCE', data: null }, { status: 400 })),
    );
    renderWithProviders(<PartnerPayouts />);
    expect(await screen.findByText('No payout requests yet.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Amount to withdraw'));
    await user.type(screen.getByLabelText('Amount to withdraw'), '700');
    await user.click(screen.getByRole('button', { name: 'Request payout' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Insufficient balance');
  });
});

describe('partner bank details', () => {
  const bankDetails = { accountHolderName: 'Anita Sharma', bankAccountNumberMasked: 'XXXXXX4321', ifscCode: 'HDFC0000123', panMasked: 'XXXXX1234X', updatedAt: '2026-11-26T10:00:00Z', verifiedAt: '2025-12-02T10:00:00Z' };
  const bank = (kycStatus: string) => http.get(`${V4}/bank-details`, () => HttpResponse.json({ success: true, data: { kycStatus, bankDetails } }));

  it('validates the form, needs the own-name confirmation and submits upper-cased values', async () => {
    const user = userEvent.setup();
    let saved: unknown;
    server.use(
      ...partnerHandlers({ profile: { ...rawProfile, kyc_status: 'rejected' } }),
      bank('rejected'),
      http.post(`${V4}/bank-details`, async ({ request }) => {
        saved = await request.json();
        return HttpResponse.json({ success: true, message: 'Bank details submitted for review' });
      }),
    );
    renderWithProviders(<PartnerBankDetails />);
    expect(await screen.findByText('Resubmission needed')).toBeInTheDocument();
    expect(screen.getByLabelText('Full legal name')).toHaveValue('Anita Sharma');
    expect(screen.getByText(/On file: XXXXX1234X/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Your data is protected' })).toHaveTextContent('Bank-grade AES-256 encryption at rest');

    await user.clear(screen.getByLabelText('IFSC'));
    await user.type(screen.getByLabelText('IFSC'), 'hdfc1');
    await user.type(screen.getByLabelText('Bank account number'), '12ab');
    expect(screen.getByLabelText('Bank account number')).toHaveValue('12');
    await user.click(screen.getByRole('button', { name: 'Save details' }));
    expect(await screen.findByText('Enter a valid account number (9-18 digits)')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid IFSC code')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid PAN (e.g. ABCPV1234X)')).toBeInTheDocument();
    expect(saved).toBeUndefined();

    await user.clear(screen.getByLabelText('IFSC'));
    await user.type(screen.getByLabelText('IFSC'), 'sbin0001234');
    await user.type(screen.getByLabelText('Bank account number'), '3456789012');
    await user.type(screen.getByLabelText('PAN'), 'abcpv1234x');
    expect(screen.getByLabelText('PAN')).toHaveValue('ABCPV1234X');
    await user.click(screen.getByRole('button', { name: 'Save details' }));
    expect(await screen.findByText('Please confirm the PAN and bank account are in your own name.')).toBeInTheDocument();
    expect(saved).toBeUndefined();
    await user.click(screen.getByRole('checkbox', { name: /This PAN and bank account are in my own name/ }));
    await user.click(screen.getByRole('button', { name: 'Save details' }));
    expect(await screen.findByText('Bank details saved and sent for review.')).toBeInTheDocument();
    expect(saved).toEqual({ accountHolderName: 'Anita Sharma', bankAccountNumber: '123456789012', ifscCode: 'SBIN0001234', pan: 'ABCPV1234X' });
    expect(screen.getByLabelText('PAN')).toHaveValue('');
  });

  it('shows the not-submitted state and the save error', async () => {
    const user = userEvent.setup();
    server.use(
      ...partnerHandlers({ profile: { ...rawProfile, kyc_status: 'pending' } }),
      http.get(`${V4}/bank-details`, () => HttpResponse.json({ success: true, data: { kycStatus: 'pending', bankDetails: null } })),
      http.post(`${V4}/bank-details`, () => HttpResponse.json({ success: false, message: 'IFSC not recognised', code: 'BAD_REQUEST', data: null }, { status: 400 })),
    );
    renderWithProviders(<PartnerBankDetails />);
    expect(await screen.findByText('Add your PAN and bank account')).toBeInTheDocument();
    expect(screen.getByText('We verify within 2 working days.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Full legal name'), 'Anita');
    await user.type(screen.getByLabelText('Bank account number'), '123456789');
    await user.type(screen.getByLabelText('IFSC'), 'HDFC0000123');
    await user.type(screen.getByLabelText('PAN'), 'ABCPV1234X');
    await user.click(screen.getByRole('checkbox', { name: /in my own name/ }));
    await user.click(screen.getByRole('button', { name: 'Save details' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('IFSC not recognised');
  });

  it('under review: the saved details read-only, masked, and who to contact', async () => {
    server.use(...partnerHandlers({ profile: { ...rawProfile, kyc_status: 'submitted' } }), bank('submitted'));
    renderWithProviders(<PartnerBankDetails />);
    expect(await screen.findByText('Under review · submitted 26 Nov 2026')).toBeInTheDocument();
    expect(screen.getByLabelText('PAN')).toHaveValue('XXXXX1234X');
    expect(screen.getByLabelText('PAN')).toHaveAttribute('readonly');
    expect(screen.queryByRole('button', { name: 'Save details' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'contact@prepzy.ai' })).toHaveAttribute('href', 'mailto:contact@prepzy.ai');
  });

  it('verified: where payouts go, and changing the details opens the form', async () => {
    const user = userEvent.setup();
    server.use(...partnerHandlers(), bank('verified'));
    renderWithProviders(<PartnerBankDetails />);
    expect(await screen.findByText('Verified on 2 Dec 2025')).toBeInTheDocument();
    expect(screen.getByText('Payout requests are paid to HDFC ••4321.')).toBeInTheDocument();
    expect(screen.getByText(/Changing verified details sends your account back for review/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Change bank details' }));
    expect(screen.getByRole('button', { name: 'Save details' })).toBeInTheDocument();
    expect(screen.getByLabelText('PAN')).not.toHaveAttribute('readonly');
  });
});
