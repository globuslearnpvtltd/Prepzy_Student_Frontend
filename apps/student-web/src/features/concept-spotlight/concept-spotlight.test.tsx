import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { examDesignFor, type ExamConfig } from '@/shared/config/exams';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { toConceptCard } from './api';
import { ConceptSpotlight } from './components/concept-spotlight';

const advantage: ExamConfig = {
  ...examDesignFor({ name: 'Prepzy Advantage', examSlice: 'prepzy-advantage', category: 'prepzy-advantage' })!,
  examId: 11,
};
const CARD_URL = `${API}/api/v4/dashboard/prepzy-advantage/11/concept-card`;

const rawCard = (extra: Record<string, unknown> = {}) => ({
  id: 7,
  title: "Newton's third law",
  subject_name: 'Physics',
  chapter_name: 'Laws of motion',
  try_it: {
    prompt: 'Why does a rocket rise when it pushes gas down?',
    image_url: 'https://cdn.test/rocket.png',
    body: ['Push sphere A into sphere B. Watch what happens to both forces.', 'However hard A pushes, B pushes back.'],
    remember_line: 'Every push gets an equal push back, on the other body.',
  },
  why_it_matters: {
    key_idea: 'Forces always come in pairs.',
    examples: [
      { label: 'Rocket', text: 'It pushes hot gas down, and the gas pushes it up.' },
      { label: 'Swimming', text: 'Your hands push water back, and the water pushes you forward.' },
    ],
  },
  quick_check: {
    question: 'A cricket bat hits a ball with a force of 50 N. What force does the ball apply on the bat?',
    options: [
      { key: 'A', text: '0 N', is_correct: false, misconception: 'Forces come in pairs.' },
      { key: 'B', text: '50 N', is_correct: true, feedback: 'The ball pushes back on the bat with the same 50 N.' },
      { key: 'C', text: '24 N', is_correct: false, feedback: 'Half is not how pairs work.' },
    ],
    explanation: '<p>Equal and opposite.</p>',
  },
  attempt: null,
  ...extra,
});

const cardHandler = (data: unknown) => http.get(CARD_URL, () => HttpResponse.json({ success: true, data }));

describe('toConceptCard', () => {
  it('maps the contract, the tag and the table column names (misconception, explanation_images)', () => {
    const card = toConceptCard({
      ...rawCard(),
      try_it: { prompt: 'Try', explanation_images: '["https://cdn.test/a.png"]', body: ['x'] },
    })!;
    expect(card.tag).toBe('Physics · Laws of motion');
    expect(card.tryIt).toEqual({ prompt: 'Try', imageUrl: 'https://cdn.test/a.png', body: ['x'], rememberLine: '' });
    expect(card.quickCheck!.options[0]).toEqual({
      key: 'A',
      text: '0 N',
      isCorrect: false,
      feedback: 'Forces come in pairs.',
    });
    expect(card.answeredKey).toBeNull();
  });

  it('leaves out incomplete steps, and drops cards with nothing to show', () => {
    const card = toConceptCard({
      ...rawCard(),
      why_it_matters: { key_idea: '', examples: [] },
      quick_check: { question: 'Q?', options: [{ key: 'A', text: 'only', is_correct: false }] },
    })!;
    expect(card.whyItMatters).toBeNull();
    expect(card.quickCheck).toBeNull();
    expect(toConceptCard({ id: 1, title: 'Empty' })).toBeNull();
    expect(toConceptCard({ id: 0, title: 'No id', try_it: { prompt: 'x' } })).toBeNull();
    expect(toConceptCard(null)).toBeNull();
  });

  it('reads the list title and the answer explanation, with defaults', () => {
    const card = toConceptCard(rawCard())!;
    expect(card.whyItMatters!.examplesTitle).toBe('Where you see it');
    expect(card.quickCheck!.explanation).toBe('<p>Equal and opposite.</p>');
    const mistakes = toConceptCard(
      rawCard({
        why_it_matters: {
          key_idea: '',
          examples_title: 'Common mistakes',
          examples: [{ label: '', text: 'Mixing up pairs.' }],
        },
      }),
    )!;
    expect(mistakes.whyItMatters).toEqual({
      keyIdea: '',
      examplesTitle: 'Common mistakes',
      examples: [{ label: '', text: 'Mixing up pairs.' }],
    });
  });

  it('keeps a saved answer only when it is one of the options', () => {
    expect(toConceptCard(rawCard({ attempt: { selected_key: 'B' } }))!.answeredKey).toBe('B');
    expect(toConceptCard(rawCard({ attempt: { selected_key: 'Z' } }))!.answeredKey).toBeNull();
  });
});

describe('ConceptSpotlight', () => {
  it('walks through Try it, Why it matters and Quick check; a right answer is saved and shown in green', async () => {
    let saved: unknown = null;
    server.use(
      cardHandler(rawCard()),
      http.post(`${CARD_URL}/7/attempts`, async ({ request }) => {
        saved = await request.json();
        return HttpResponse.json({ success: true, data: { is_correct: true } });
      }),
    );
    renderWithProviders(<ConceptSpotlight />, { exam: advantage });

    const card = await screen.findByRole('region', { name: 'Concept spotlight' });
    expect(within(card).getByText('Physics · Laws of motion')).toBeInTheDocument();
    expect(within(card).getByText('Step 1 of 3 · Try it')).toBeInTheDocument();
    expect(within(card).getByRole('heading', { name: "Newton's third law" })).toBeInTheDocument();
    expect(within(card).getByText('REMEMBER IN ONE LINE')).toBeInTheDocument();
    expect(within(card).getByText('Every push gets an equal push back, on the other body.')).toBeInTheDocument();
    expect(card.querySelector('img[src="https://cdn.test/rocket.png"]')).not.toBeNull();
    // Step 1 has no Back button.
    expect(within(card).queryByRole('button', { name: 'Back' })).toBeNull();

    await userEvent.click(within(card).getByRole('button', { name: 'Next' }));
    expect(within(card).getByText('Step 2 of 3 · Why it matters')).toBeInTheDocument();
    expect(within(card).getByText('Forces always come in pairs.')).toBeInTheDocument();
    expect(within(card).getByText('Where you see it')).toBeInTheDocument();
    expect(within(card).getByText('Rocket:')).toBeInTheDocument();

    await userEvent.click(within(card).getByRole('button', { name: 'Back' }));
    expect(within(card).getByText('Step 1 of 3 · Try it')).toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: 'Next' }));
    await userEvent.click(within(card).getByRole('button', { name: 'Next' }));

    expect(within(card).getByText('Step 3 of 3 · Quick check')).toBeInTheDocument();
    expect(within(card).getByText('Pick one answer to check yourself.')).toBeInTheDocument();
    // Nothing after the last step: no Next there, Back stays.
    expect(within(card).queryByRole('button', { name: 'Next' })).toBeNull();
    expect(within(card).getByRole('button', { name: 'Back' })).toBeInTheDocument();

    await userEvent.click(within(card).getByRole('button', { name: /50 N/ }));
    expect(within(card).getByText('Correct.').parentElement).toHaveClass('text-success-400');
    expect(within(card).getByText('The ball pushes back on the bat with the same 50 N.')).toBeInTheDocument();
    // The card's explanation of the right answer appears once answered.
    expect(within(card).getByText('Equal and opposite.')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /50 N/ })).toHaveAttribute('aria-pressed', 'true');
    // One attempt: the options lock.
    expect(within(card).getByRole('button', { name: '0 N' })).toBeDisabled();
    await waitFor(() => expect(saved).toEqual({ selected_key: 'B' }));
  });

  it("shows a wrong answer in red with that option's feedback, even when saving fails", async () => {
    server.use(
      cardHandler(rawCard({ try_it: null, why_it_matters: null })),
      http.post(`${CARD_URL}/7/attempts`, () =>
        HttpResponse.json({ success: false, message: 'nope' }, { status: 500 }),
      ),
    );
    renderWithProviders(<ConceptSpotlight />, { exam: advantage });

    const card = await screen.findByRole('region', { name: 'Concept spotlight' });
    // Only the quick check: one step, so neither Back nor Next.
    expect(within(card).getByText('Step 1 of 1 · Quick check')).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: /^(Back|Next)$/ })).toBeNull();
    await userEvent.click(within(card).getByRole('button', { name: /24 N/ }));
    expect(within(card).getByText('Not quite.').parentElement).toHaveClass('text-spotlight-wrong');
    expect(within(card).getByText('Half is not how pairs work.')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /24 N/ })).toHaveClass('border-spotlight-wrong');
    expect(within(card).getByRole('button', { name: /24 N.*your answer, wrong/ })).toBeInTheDocument();
    // The right answer is shown in green too.
    const right = within(card).getByRole('button', { name: /50 N.*correct answer/ });
    expect(right).toHaveClass('border-success-400', 'bg-spotlight-correct-soft');
    expect(right).toHaveAttribute('aria-pressed', 'false');
    // Options neither picked nor right stay plain.
    expect(within(card).getByRole('button', { name: '0 N' })).toHaveClass('border-spotlight-tile');
  });

  it('opens an answered card with its answer already checked', async () => {
    server.use(cardHandler(rawCard({ try_it: null, why_it_matters: null, attempt: { selected_key: 'B' } })));
    renderWithProviders(<ConceptSpotlight />, { exam: advantage });
    const card = await screen.findByRole('region', { name: 'Concept spotlight' });
    expect(within(card).getByRole('button', { name: /50 N/ })).toHaveAttribute('aria-pressed', 'true');
    expect(within(card).getByText('Correct.')).toBeInTheDocument();
  });

  it.each([
    ['no card today', () => cardHandler(null)],
    [
      'the backend route is missing (404)',
      () => http.get(CARD_URL, () => HttpResponse.json({ message: 'Not found' }, { status: 404 })),
    ],
    ['the request fails', () => http.get(CARD_URL, () => HttpResponse.json({ message: 'boom' }, { status: 500 }))],
  ])('shows "Concept card coming soon" when %s', async (_, handler) => {
    server.use(handler());
    const { container } = renderWithProviders(<ConceptSpotlight />, { exam: advantage });
    await waitFor(() => expect(container.querySelector('[aria-label="Loading concept spotlight"]')).toBeNull());
    const card = screen.getByRole('region', { name: 'Concept card coming soon' });
    expect(card).toHaveTextContent(/^Concept card coming soon$/);
    expect(within(card).queryByRole('link')).toBeNull();
    expect(within(card).queryByRole('button')).toBeNull();
  });
});
