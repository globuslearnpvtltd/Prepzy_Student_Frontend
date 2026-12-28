import { useQuery } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { apiClient } from '@/shared/lib/api-client';
import { testExam } from '@/test/exams';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { navigation } from '@/test/setup';
import { isContentPage, PlanGate } from './plan-gate';

const exam = testExam('cbse');
const refuse = (body: object) =>
  server.use(
    http.get(`${API}/api/v4/learn/book`, () => HttpResponse.json({ success: false, ...body }, { status: 403 })),
  );

function Page() {
  const book = useQuery({ queryKey: ['book'], queryFn: () => apiClient.get('/api/v4/learn/book') });
  return <p>{book.isError ? 'Section error' : 'Book'}</p>;
}
const ui = (
  <PlanGate exam={exam}>
    <Page />
  </PlanGate>
);

describe('PlanGate', () => {
  it('replaces a course page outside the plan with links to buy its class and to the dashboard', async () => {
    navigation.pathname = '/cbse/learn/50/2';
    refuse({
      code: 'NO_ACTIVE_PLAN',
      message: "This course isn't part of your active plan.",
      details: { exam_id: 1, class_id: 10 },
    });
    renderWithProviders(ui);
    expect(await screen.findByRole('heading', { name: "This isn't in your plan" })).toBeInTheDocument();
    expect(screen.queryByText('Section error')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/purchase?exam=cbse&CLASSID=10');
    expect(screen.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute('href', '/cbse/dashboard');
  });

  it('opens the purchase page without a class when the backend names none', async () => {
    navigation.pathname = '/cbse/tests/mock/3';
    refuse({ code: 'NO_ACTIVE_PLAN', message: 'No plan', details: { class_id: null } });
    renderWithProviders(ui);
    expect(await screen.findByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/purchase?exam=cbse');
  });

  it('goes away on the next page, so a page is checked again after buying', async () => {
    navigation.pathname = '/cbse/learn/50';
    refuse({ code: 'NO_ACTIVE_PLAN', message: 'No plan' });
    const { rerender } = renderWithProviders(ui);
    await screen.findByRole('heading', { name: "This isn't in your plan" });
    server.use(http.get(`${API}/api/v4/learn/book`, () => HttpResponse.json({ success: true })));
    navigation.pathname = '/cbse/learn/51';
    rerender(
      <PlanGate exam={exam}>
        <Page />
      </PlanGate>,
    );
    expect(await screen.findByText('Book')).toBeInTheDocument();
  });

  it.each([
    ['/cbse/dashboard', 'NO_ACTIVE_PLAN'],
    ['/cbse/learn/50', 'SOMETHING_ELSE'],
  ])('leaves %s alone on a 403 %s', async (pathname, code) => {
    navigation.pathname = pathname;
    refuse({ code, message: 'No' });
    renderWithProviders(ui);
    await waitFor(() => expect(screen.getByText('Section error')).toBeInTheDocument());
  });

  it('knows the pages that show one book or test', () => {
    for (const path of [
      '/cbse/learn/5',
      '/neet/learn/5/6/practice-questions',
      '/cbse/notes/5',
      '/cbse/notes/video/4',
      '/cbse/tests/quiz/result/9',
      '/cbse/pyq-sets/3',
    ]) {
      expect(isContentPage(path)).toBe(true);
    }
    for (const path of [
      '/cbse/learn',
      '/cbse/notes',
      '/neet/tests/mock',
      '/cbse/courses/5',
      '/cbse/assessments',
      '/cbse/dashboard',
    ]) {
      expect(isContentPage(path)).toBe(false);
    }
  });
});
