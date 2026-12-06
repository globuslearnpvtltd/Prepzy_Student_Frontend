import { http, HttpResponse } from 'msw';
import { API, server } from '@/test/server';
import { partnerApi, toProfile, toSummary } from './api';
import { arrangement, commissionBaseText, describeEntry, entryNote, formatDay, initials, ordinal, percent, tierRange, tierRates } from './format';

const V4 = `${API}/api/v4/partners`;
const ok = (data: unknown = null) => HttpResponse.json({ success: true, data });
const tiers = [
  { tier_number: 2, starts_at: 10, rate: 15 },
  { tier_number: 1, starts_at: 1, rate: 10 },
  { tier_number: 3, starts_at: 25, rate: '20.00' },
];

describe('partner formatting edge cases', () => {
  it('describes the commission from the backend commission, not the old profile fields', () => {
    expect(arrangement(toProfile({ commission: { source: 'legacy', type: 'fixed', fixed_amount: 300, until: '2027-03-31' } }))).toBe('₹300 per paid student');
    expect(arrangement(toProfile({ commission: { source: 'legacy', type: 'fixed' } }))).toBe('₹0 per paid student');
    expect(arrangement(toProfile({ commission: { source: 'legacy', type: 'percent', rate: 12.5 } }))).toBe('Commission 12.5%');
    expect(arrangement(toProfile({ commission: { source: 'tier', rate: '15.00', tier_number: 2 } }))).toBe('Commission 15%');
    // The old top-level fields are gone: on their own they mean nothing is set
    expect(arrangement(toProfile({ commission_type: 'percent', commission_rate: '12.00' }))).toBe('No commission set yet');
    // The old institution shape is no longer sent
    expect(arrangement(toProfile({ commission: { source: 'custom', type: 'percent', rate: 25 } }))).toBe('No commission set yet');
    expect(arrangement(toProfile({ commission: { source: 'other' } }))).toBe('No commission set yet');
    expect(initials('  ')).toBe('P');
  });

  it('reads an old negotiated rate (0 or none = no limit) with the tiers that follow it, and a missing next tier', () => {
    expect(
      toProfile({
        commission: { source: 'legacy', type: 'percent', rate: 25, floor: 0, cap: '500.00', until: '2027-03-31', commission_base: 'after_discount', tiers },
      }).commission,
    ).toEqual({
      source: 'legacy',
      type: 'percent',
      rate: 25,
      floor: null,
      cap: 500,
      until: '2027-03-31',
      commissionBase: 'after_discount',
      tiers: [
        { tierNumber: 1, startsAt: 1, rate: 10 },
        { tierNumber: 2, startsAt: 10, rate: 15 },
        { tierNumber: 3, startsAt: 25, rate: 20 },
      ],
    });
    expect(toProfile({ commission: { source: 'legacy', type: 'fixed', fixed_amount: '300', commission_base: 'odd' } }).commission).toEqual({
      source: 'legacy',
      type: 'fixed',
      fixedAmount: 300,
      until: '',
      commissionBase: 'list_price',
      tiers: [],
    });
    expect(toProfile({ commission: { source: 'tier', rate: 20, next_tier: null, tiers } }).commission).toMatchObject({
      ratesSource: 'type',
      commissionBase: 'list_price',
      tierNumber: 1,
      tierCount: 3,
      carriedFromLastYear: false,
      nextTier: null,
    });
    expect(toProfile({ commission: { source: 'tier', rates_source: 'partner', tiers: 'bad' } }).commission).toMatchObject({
      ratesSource: 'partner',
      tiers: [],
    });
  });

  it('reads the summary money, falling back to the balance when `available` is missing', () => {
    expect(toSummary({ balance: '800.50', pendingCommission: '120', payoutWithinDays: 0, minPayoutAmount: '500' })).toMatchObject({
      balance: 800.5,
      available: 800.5,
      pendingCommission: 120,
      minPayoutAmount: 500,
      payoutWithinDays: null,
    });
    expect(toSummary({ balance: 800, available: 700, payoutWithinDays: '3' })).toMatchObject({ available: 700, payoutWithinDays: 3 });
  });

  it('writes ordinals, percentages, dates, the commission base and the tier rates', () => {
    expect([1, 2, 3, 4, 10, 11, 12, 13, 21, 22, 23, 25, 101, 111, 112].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '10th', '11th', '12th', '13th', '21st', '22nd', '23rd', '25th', '101st', '111th', '112th',
    ]);
    expect(percent(10)).toBe('10%');
    expect(percent(12.345)).toBe('12.35%');
    expect(formatDay('2027-03-31')).toBe('31 Mar 2027');
    expect(formatDay('2027-03-31', 1)).toBe('1 Apr 2027');
    expect(formatDay('soon')).toBe('');
    expect(commissionBaseText('list_price')).toBe('of the plan price before discounts, excluding GST');
    expect(commissionBaseText('after_discount')).toBe('of the price the student paid, excluding GST');
    const list = toProfile({ commission: { source: 'tier', tiers } }).commission!;
    const sorted = list.tiers;
    expect(tierRates(sorted)).toBe('10% / 15% / 20%');
    expect(sorted.map((_, i) => tierRange(sorted, i))).toEqual(['1–9', '10–24', '25+']);
    expect(tierRange([{ tierNumber: 1, startsAt: 0, rate: 5 }, { tierNumber: 2, startsAt: 2, rate: 8 }], 0)).toBe('1');
  });

  it('labels statement lines in plain words', () => {
    const line = (entryType: string, reason: string | null = 'Partner commission credited (refund window over)') => ({ entryType, reason });
    expect(describeEntry(line('grant_conversion'))).toBe('Commission credited');
    expect(describeEntry(line('payout_settle'))).toBe('Payout paid');
    expect(describeEntry(line('payout_reserve'))).toBe('Payout requested');
    expect(describeEntry(line('payout_return'))).toBe('Payout returned');
    expect(describeEntry(line('reversal'))).toBe('Commission taken back');
    expect(describeEntry(line('grant_manual', 'Festival bonus'))).toBe('Adjustment by Prepzy');
    expect(entryNote(line('grant_manual', 'Festival bonus'))).toBe('Festival bonus');
    expect(entryNote(line('grant_conversion'))).toBeNull();
    expect(describeEntry(line('custom', 'Something else'))).toBe('Something else');
    expect(describeEntry(line('custom', null))).toBe('custom');
  });
});

describe('partnerApi requests', () => {
  it('sends phone numbers with the country code on every auth call', async () => {
    const calls: [string, unknown][] = [];
    const record = (name: string, data: unknown = null) =>
      http.post(`${V4}${name}`, async ({ request }) => {
        calls.push([name, await request.text().then((t) => (t ? JSON.parse(t) : undefined))]);
        return ok(data);
      });
    server.use(
      record('/auth/login/otp'),
      record('/auth/login/verify'),
      record('/auth/signup/otp'),
      record('/auth/signup/verify'),
      record('/auth/logout'),
      record('/signup-details'),
      record('/payouts', { payoutId: 9, balance: '1250.00', amount: 500 }),
      record('/bank-details'),
    );
    const person = { firstName: 'Asha', lastName: 'Rao', phone: '9876543210' };
    await partnerApi.sendLoginOtp('9876543210');
    await partnerApi.verifyLoginOtp('9876543210', '1234');
    await partnerApi.sendSignupOtp(person);
    await partnerApi.verifySignupOtp(person, '1234');
    await partnerApi.logout();
    await partnerApi.submitSignupDetails({ partnerTypeId: 2, email: 'a@b.in', city: 'Pune', adultConfirmed: true, registeredForChild: true });
    // Nothing leaves the balance at request: it comes back unchanged
    expect(await partnerApi.requestPayout(500)).toEqual({ payoutId: 9, balance: 1250, amount: 500 });
    await partnerApi.saveBankDetails({ accountHolderName: 'Asha', bankAccountNumber: '123', ifscCode: 'SBIN0001234', pan: 'ABCDE1234F' });
    const phone = '+919876543210';
    expect(calls).toEqual([
      ['/auth/login/otp', { phone }],
      ['/auth/login/verify', { phone, otp: '1234' }],
      ['/auth/signup/otp', { ...person, phone }],
      ['/auth/signup/verify', { ...person, phone, otp: '1234' }],
      ['/auth/logout', undefined],
      ['/signup-details', { partnerTypeId: 2, email: 'a@b.in', city: 'Pune', adultConfirmed: true, registeredForChild: true }],
      ['/payouts', { amount: 500 }],
      ['/bank-details', { accountHolderName: 'Asha', bankAccountNumber: '123', ifscCode: 'SBIN0001234', pan: 'ABCDE1234F' }],
    ]);
  });

  it('reads the portal data from the v4 envelope', async () => {
    server.use(
      http.get(`${V4}/partner-types`, () => ok([{ id: 1, name: 'Teacher' }, { id: 0, name: 'x' }])),
      http.get(`${V4}/profile`, () => ok({ partner_name: 'Asha', kyc_status: 'verified' })),
      http.get(`${V4}/summary`, () => ok({ code: 'ASHA', balance: '120.5', pendingCommission: 300, minPayoutAmount: 500, payoutWithinDays: 3 })),
      http.get(`${V4}/friends`, () =>
        ok([
          { id: 1, status: 'paid', commission_amount: '450.00', commission_rate: 15, commission_pending: false, commission_credits_at: null },
          { id: 2, status: 'paid', commission_amount: 300, commission_rate: null, commission_pending: true, commission_credits_at: '2026-12-10T10:00:00Z' },
          { id: 3, status: 'joined', commission_amount: null, commission_rate: null, commission_pending: false, commission_credits_at: '2026-12-10T10:00:00Z' },
        ]),
      ),
      http.get(`${V4}/statement`, () => ok([{ id: 1, entry_type: 'payout_settle', amount: -500 }])),
      http.get(`${V4}/pending-commission`, () =>
        ok([{ id: 7, amount: '300.00', commission_rate: '10', student_name: ' Kabir ', exam_name: 'NEET', bought_at: '2026-11-25T10:00:00Z', credits_at: '2026-12-10T10:00:00Z' }]),
      ),
      http.get(`${V4}/payouts`, () =>
        ok({ minPayoutAmount: 100, payoutWithinDays: 5, payouts: [{ id: 1, status: 'settled', amount: 200, bank_reference: 'UTR123' }] }),
      ),
      http.get(`${V4}/bank-details`, () => ok({ bankDetails: null })),
    );
    expect(await partnerApi.partnerTypes()).toEqual([{ id: 1, name: 'Teacher' }]);
    expect(await partnerApi.profile()).toMatchObject({ name: 'Asha', kycStatus: 'verified', commission: null });
    expect(await partnerApi.summary()).toMatchObject({ code: 'ASHA', balance: 120.5, available: 120.5, pendingCommission: 300, minPayoutAmount: 500, payoutWithinDays: 3 });
    const friends = await partnerApi.friends();
    expect(friends[0]).toMatchObject({ status: 'paid', commissionAmount: 450, commissionRate: 15, commissionPending: false, commissionCreditsAt: null });
    expect(friends[1]).toMatchObject({ commissionAmount: 300, commissionRate: null, commissionPending: true, commissionCreditsAt: '2026-12-10T10:00:00Z' });
    // Only a pending commission has a credit date
    expect(friends[2]).toMatchObject({ status: 'joined', commissionAmount: null, commissionPending: false, commissionCreditsAt: null });
    expect((await partnerApi.statement())[0]).toMatchObject({ entryType: 'payout_settle', amount: -500 });
    expect(await partnerApi.pendingCommission()).toEqual([
      { id: 7, amount: 300, commissionRate: 10, studentName: 'Kabir', examName: 'NEET', boughtAt: '2026-11-25T10:00:00Z', creditsAt: '2026-12-10T10:00:00Z' },
    ]);
    expect(await partnerApi.payouts()).toMatchObject({
      minPayoutAmount: 100,
      payoutWithinDays: 5,
      payouts: [{ status: 'settled', amount: 200, bankReference: 'UTR123' }],
    });
    expect(await partnerApi.bankDetails()).toBeNull();
  });

  it('fails a write the backend rejects', async () => {
    server.use(http.post(`${V4}/payouts`, () => HttpResponse.json({ success: false, message: 'Balance too low' }, { status: 400 })));
    await expect(partnerApi.requestPayout(5)).rejects.toMatchObject({ status: 400, message: 'Balance too low' });
  });
});
