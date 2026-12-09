import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { usePlanSelection } from '@/features/auth';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { testExam } from '@/test/exams';
import { AdvantageOfferPopup, istDay, markSeen, seenToday } from './advantage-offer';

const cbse = testExam('cbse');
const jac = { ...cbse, label: 'Jharkhand Board' };

const offer = (extra: Record<string, unknown> = {}) => ({
  exam: { exam_id: 11, exam_slice: 'prepzy-advantage', title: 'Prepzy Advantage' },
  class: { class_id: 2, class_title: 'CLASS 10', stream_name: null },
  other_board: false,
  subjects: [
    {
      subject_id: 3,
      subject_name: 'MATHEMATICS',
      books: [
        { course_id: 203, title: 'R.D. Sharma' },
        { course_id: 208, title: 'R.S. Aggarwal' },
      ],
    },
    { subject_id: 5, subject_name: 'SOCIAL SCIENCE', books: [{ course_id: 206, title: "S. Chand's" }] },
  ],
  plan: { plan_id: 24, price_id: 61, duration_months: 12, price: 1249, cost_price: null, valid_till: '2027-04-29T23:30:00.000Z' },
  ...extra,
});

let offerCalls = 0;
function handlers(data: unknown = offer(), classId = 2) {
  offerCalls = 0;
  server.use(
    http.get(`${API}/api/v4/student/account`, () =>
      HttpResponse.json({ success: true, data: { account_id: 7, first_name: 'Aarav', class_id: 99 } }),
    ),
    http.get(`${API}/api/v4/student/plans/active`, () =>
      HttpResponse.json({
        success: true,
        data: {
          plans: [
            { plan_id: 1, class_id: classId, class_name: 'CLASS 10', duration_months: 12, expiry_date: '2099-03-31', status: 'active' },
          ],
        },
      }),
    ),
    http.get(`${API}/api/v4/dashboard/board/1/classes/:classId/advantage-offer`, ({ params }) => {
      offerCalls += 1;
      return HttpResponse.json({ success: true, data: Number(params.classId) === classId ? data : null });
    }),
  );
}

beforeEach(() => {
  window.localStorage.clear();
  usePlanSelection.setState({ planId: null });
});

describe('Advantage offer popup (board dashboard)', () => {
  it('shows Prepzy Advantage for the class on screen with its books', async () => {
    handlers();
    renderWithProviders(<AdvantageOfferPopup />, { exam: cbse });

    const dialog = await screen.findByRole('dialog', { name: 'Prepzy Advantage · Class 10' });
    expect(dialog).toHaveTextContent('New on Prepzy');
    expect(dialog).toHaveTextContent('Mathematics · based on R.D. Sharma and R.S. Aggarwal');
    expect(dialog).toHaveTextContent("Social Science · based on S. Chand's");
    // The price line was taken out of the popup (main, "removed basic plan").
    expect(dialog).not.toHaveTextContent('₹1,249');
    expect(dialog).not.toHaveTextContent('Works with any board');
    expect(screen.getByRole('link', { name: "See what's inside" })).toHaveAttribute(
      'href',
      '/purchase?exam=prepzy-advantage&CLASSID=2',
    );
    // seen today (for this class) as soon as it opens
    expect(seenToday(7, 2)).toBe(true);
    expect(seenToday(7, 5)).toBe(false);
  });

  it('closes with Maybe later', async () => {
    handlers();
    renderWithProviders(<AdvantageOfferPopup />, { exam: cbse });
    await screen.findByRole('dialog');
    await userEvent.click(screen.getByRole('button', { name: 'Maybe later' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('a board that reuses another board\'s classes: "Works with any board, including …"', async () => {
    handlers(offer({ other_board: true }));
    renderWithProviders(<AdvantageOfferPopup />, { exam: jac });
    expect(await screen.findByRole('dialog')).toHaveTextContent('Works with any board, including Jharkhand Board.');
  });

  it('once a day: not asked again the same day, shown again the next day', async () => {
    handlers();
    markSeen(7, 2);
    const { unmount } = renderWithProviders(<AdvantageOfferPopup />, { exam: cbse });
    await waitFor(() => expect(screen.queryByText('Prepzy')).not.toBeInTheDocument());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(offerCalls).toBe(0);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    unmount();

    window.localStorage.setItem('advantageOfferSeen:7:2', '2000-01-01');
    renderWithProviders(<AdvantageOfferPopup />, { exam: cbse });
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('nothing when the backend has no offer for the class', async () => {
    handlers(null);
    renderWithProviders(<AdvantageOfferPopup />, { exam: cbse });
    await waitFor(() => expect(offerCalls).toBe(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(seenToday(7, 2)).toBe(false);
  });

  it('India date decides the day', () => {
    expect(istDay(new Date('2026-12-07T18:29:00.000Z'))).toBe('2026-12-07');
    expect(istDay(new Date('2026-12-07T18:31:00.000Z'))).toBe('2026-12-08');
  });
});

// The class switcher: a student with CBSE plans for Class 10 (plan 1) and Class 12 PCM (plan 2).
describe('Advantage offer popup, class by class', () => {
  const CLASS_10 = offer();
  const CLASS_12_PCM = offer({ class: { class_id: 5, class_title: 'CLASS 12', stream_name: 'PCM' } });
  const calls: number[] = [];

  /** `offers`: what the backend answers per class (null = the student has Advantage for it). */
  function twoClasses(offers: Record<number, unknown>, plans = [
    { plan_id: 1, class_id: 2, class_name: 'CLASS 10' },
    { plan_id: 2, class_id: 5, class_name: 'CLASS 12' },
  ], accountClass = 99) {
    calls.length = 0;
    server.use(
      http.get(`${API}/api/v4/student/account`, () =>
        HttpResponse.json({ success: true, data: { account_id: 7, first_name: 'Aarav', class: accountClass } }),
      ),
      http.get(`${API}/api/v4/student/plans/active`, () =>
        HttpResponse.json({
          success: true,
          data: { plans: plans.map((plan) => ({ ...plan, duration_months: 12, expiry_date: '2099-03-31', status: 'active' })) },
        }),
      ),
      http.get(`${API}/api/v4/dashboard/board/1/classes/:classId/advantage-offer`, ({ params }) => {
        calls.push(Number(params.classId));
        return HttpResponse.json({ success: true, data: offers[Number(params.classId)] ?? null });
      }),
    );
  }
  const switchTo = (planId: number) => act(() => usePlanSelection.getState().select(planId));
  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));

  it('Class 10 on the free tier (no plan), no Advantage for Class 10: the Class 10 popup', async () => {
    twoClasses({ 2: CLASS_10 }, [], 2);
    renderWithProviders(<AdvantageOfferPopup />, { exam: cbse });
    expect(await screen.findByRole('dialog', { name: 'Prepzy Advantage · Class 10' })).toBeInTheDocument();
    expect(calls).toEqual([2]);
  });

  it('Advantage for Class 12 PCM: no popup on Class 12 PCM, and it stays due for when that changes', async () => {
    twoClasses({ 2: CLASS_10, 5: null });
    usePlanSelection.setState({ planId: 2 });
    renderWithProviders(<AdvantageOfferPopup />, { exam: cbse });
    await waitFor(() => expect(calls).toEqual([5]));
    await settle();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(seenToday(7, 5)).toBe(false);

    // …but switching to Class 10 (no Advantage for it) shows Class 10's
    switchTo(1);
    expect(await screen.findByRole('dialog', { name: 'Prepzy Advantage · Class 10' })).toBeInTheDocument();
  });

  it('Advantage for neither: each class gets its popup once a day on switching, not again on switching back', async () => {
    twoClasses({ 2: CLASS_10, 5: CLASS_12_PCM });
    renderWithProviders(<AdvantageOfferPopup />, { exam: cbse });

    expect(await screen.findByRole('dialog', { name: 'Prepzy Advantage · Class 10' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Maybe later' }));

    switchTo(2);
    const pcm = await screen.findByRole('dialog', { name: 'Prepzy Advantage · Class 12 PCM' });
    expect(screen.getByRole('link', { name: "See what's inside" })).toHaveAttribute(
      'href',
      '/purchase?exam=prepzy-advantage&CLASSID=5',
    );
    expect(pcm).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Maybe later' }));

    // back to Class 10, then Class 12 PCM again: both already seen today
    switchTo(1);
    await settle();
    switchTo(2);
    await settle();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(calls).toEqual([2, 5]);
    expect([seenToday(7, 2), seenToday(7, 5)]).toEqual([true, true]);
  });

  it('a class seen today is skipped without asking the backend; another class is still shown', async () => {
    twoClasses({ 2: CLASS_10, 5: CLASS_12_PCM });
    markSeen(7, 2);
    renderWithProviders(<AdvantageOfferPopup />, { exam: cbse });
    await settle();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    switchTo(2);
    expect(await screen.findByRole('dialog', { name: 'Prepzy Advantage · Class 12 PCM' })).toBeInTheDocument();
    expect(calls).toEqual([5]);
  });
});
