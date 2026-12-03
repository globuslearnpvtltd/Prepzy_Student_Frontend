import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { examDesignFor, type ExamConfig } from '@/shared/config/exams';
import { navigationFor } from '@/shared/config/navigation';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { fileSize } from './api';
import { SocratesUsageNote } from './components/usage-note';

// Prepzy Advantage Socrates pieces left after Ask Socrates became the doubt solver: file sizes for the workbook's
// uploads and the day's Socrates counter.

const advantage: ExamConfig = {
  ...examDesignFor({ name: 'Prepzy Advantage', examSlice: 'prepzy-advantage', category: 'prepzy-advantage' })!,
  examId: 11,
};
const BASE = `${API}/api/v4/dashboard/prepzy-advantage/11/socrates`;

const account = http.get(`${API}/api/v4/student/account`, () =>
  HttpResponse.json({ success: true, data: { account_id: 7, first_name: 'Varshika', last_name: 'S' } }),
);
const plans = http.get(`${API}/api/v4/student/plans/active`, () =>
  HttpResponse.json({
    success: true,
    data: {
      plans: [
        {
          plan_id: 25,
          class_id: 4,
          class_name: 'CLASS 11',
          duration_months: 12,
          expiry_date: '2099-01-01',
          status: 'active',
        },
      ],
    },
  }),
);

beforeEach(() => {
  server.use(account, plans);
});

describe('Socrates helpers', () => {
  it('sizes files', () => {
    expect(fileSize(1.2 * 1024 * 1024)).toBe('1.2 MB');
    expect(fileSize(640 * 1024)).toBe('640 KB');
  });

  it('Ask Socrates in the Prepzy Advantage sidebar opens the doubt solver (as on CBSE), after Refer & Earn', () => {
    const items = navigationFor({ category: 'prepzy-advantage' });
    expect(items.map((item) => item.label).slice(-2)).toEqual(['Refer & Earn', 'Ask Socrates']);
    expect(items.find((item) => item.key === 'ask-socrates')?.href('prepzy-advantage')).toBe(
      '/prepzy-advantage/doubt-solver',
    );
  });
});

describe('SocratesUsageNote (LRN-14: a quiet counter from 80% of the day)', () => {
  const usage = (used: number, limit: number | null) =>
    server.use(http.get(`${BASE}/usage`, () => HttpResponse.json({ success: true, data: { limit, used } })));

  it('stays quiet below 80% and for an unlimited plan', async () => {
    usage(19, 25);
    const { unmount } = renderWithProviders(<SocratesUsageNote />, { exam: advantage });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('status')).toBeNull();
    unmount();

    usage(40, null);
    renderWithProviders(<SocratesUsageNote />, { exam: advantage });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows "N of M used today" from 80%, and "All M used" at the limit', async () => {
    usage(20, 25);
    const { unmount } = renderWithProviders(<SocratesUsageNote />, { exam: advantage });
    expect(await screen.findByRole('status')).toHaveTextContent('20 of 25 Socrates helps used today · resets at 5 AM');
    unmount();

    usage(25, 25);
    renderWithProviders(<SocratesUsageNote />, { exam: advantage });
    expect(await screen.findByRole('status')).toHaveTextContent('All 25 Socrates helps used today · resets at 5 AM');
  });
});
