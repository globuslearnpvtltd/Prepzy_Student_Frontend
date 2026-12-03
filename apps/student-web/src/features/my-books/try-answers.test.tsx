import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { TryAnswerNotes } from './components/try-answer-notes';
import { withTryAnswers } from './components/try-answers';

// The content team's notes (shapes taken from real Prepzy Advantage chapters).
const QA =
  '<h3>Short Answer Question</h3><p><strong>Question:</strong> What does Mandela mean by freedom?</p>' +
  '<p><strong>Answer:</strong> Freedom from hatred and fear.</p><h3>Long Answer Question</h3>';
const SOLUTION =
  '<h3>Example 1: Identify the axis.</h3><p>Points: A(0, 2), B(-3, 0)</p><p><strong>Solution:</strong></p>' +
  '<ul><li>B is on the X-axis</li></ul><p>A is on the Y-axis.</p><h3>Example 2: Quadrants</h3>';
const KEY =
  '<h3>Practice Set</h3><ul><li>Level 1: Is 5 real?</li></ul><h3>Answer Key</h3><ul><li>Level 1: Yes.</li></ul>' +
  '<h3>Quick Reference</h3><p>Real numbers …</p>';

const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html').body;

describe('withTryAnswers (LRN-04: try before the answer)', () => {
  it('hides an "Answer:" paragraph behind a slot, and keeps the question shown', () => {
    const out = withTryAnswers(QA);
    expect(out.count).toBe(1);
    const body = parse(out.html);
    const box = body.querySelector('[data-try-answer="0"]')!;
    expect(box.hasAttribute('hidden')).toBe(true);
    expect(box.textContent).toContain('Freedom from hatred');
    expect(body.querySelector('[data-try-slot="0"]')!.getAttribute('data-try-kind')).toBe('answer');
    // The slot sits right after the question; the next heading is not hidden.
    expect(body.querySelector('[data-try-slot="0"]')!.previousElementSibling!.textContent).toContain('Question:');
    expect(box.textContent).not.toContain('Long Answer Question');
  });

  it('a "Solution:" takes everything up to the next heading (lists and paragraphs)', () => {
    const body = parse(withTryAnswers(SOLUTION).html);
    const box = body.querySelector('[data-try-answer="0"]')!;
    expect(body.querySelector('[data-try-slot="0"]')!.getAttribute('data-try-kind')).toBe('solution');
    expect(box.textContent).toContain('B is on the X-axis');
    expect(box.textContent).toContain('A is on the Y-axis.');
    expect(box.textContent).not.toContain('Example 2');
    expect(body.textContent).toContain('Points: A(0, 2)');
  });

  it('hides the answer key (heading and list) but not the practice set or the next section', () => {
    const body = parse(withTryAnswers(KEY).html);
    const box = body.querySelector('[data-try-answer="0"]')!;
    expect(body.querySelector('[data-try-slot="0"]')!.getAttribute('data-try-kind')).toBe('key');
    expect(box.textContent).toContain('Answer Key');
    expect(box.textContent).toContain('Level 1: Yes.');
    expect(box.textContent).not.toContain('Quick Reference');
    expect(box.textContent).not.toContain('Is 5 real?');
  });

  it('leaves notes without questions as they are', () => {
    const html = '<h2>Intro</h2><p>Every body continues in its state of rest.</p>';
    expect(withTryAnswers(html)).toEqual({ html, count: 0 });
  });

  it('keeps a whole document whole (its own <head> styles stay)', () => {
    const out = withTryAnswers(`<html><head><style>.x{color:red}</style></head><body>${QA}</body></html>`);
    expect(out.html).toContain('<style>.x{color:red}</style>');
    expect(out.count).toBe(1);
  });
});

describe('TryAnswerNotes', () => {
  it('shows "Try it yourself" with a box to write in; the answer appears only after "Show answer"', async () => {
    render(<TryAnswerNotes html={QA + KEY} />);

    expect(await screen.findAllByText('Try it yourself')).toHaveLength(2);
    expect(screen.getByText(/Freedom from hatred/)).not.toBeVisible();
    await userEvent.type(screen.getByRole('textbox', { name: 'Your answer' }), 'Not being afraid');

    const show = screen.getByRole('button', { name: 'Show answer' });
    expect(show).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(show);
    await waitFor(() => expect(screen.getByText(/Freedom from hatred/)).toBeVisible());
    expect(screen.getByRole('button', { name: 'Hide answer' })).toHaveAttribute('aria-expanded', 'true');
    // What the student wrote stays.
    expect(screen.getByRole('textbox', { name: 'Your answer' })).toHaveValue('Not being afraid');

    // The answer key has no box to write in: try the practice set, then show the key.
    expect(screen.getByText(/Level 1: Yes\./)).not.toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Show answer key' }));
    await waitFor(() => expect(screen.getByText(/Level 1: Yes\./)).toBeVisible());
  });
});
