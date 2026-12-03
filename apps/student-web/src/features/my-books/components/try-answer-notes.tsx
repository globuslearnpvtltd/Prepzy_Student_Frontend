'use client';

import { cx } from '@prepzy/design-system';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NotesHtml } from '@/features/notes/ui';
import { withTryAnswers, type TryKind } from './try-answers';

interface Slot {
  element: HTMLElement;
  index: number;
  kind: TryKind;
}

const sameSlots = (a: Slot[], b: Slot[]) =>
  a.length === b.length && a.every((slot, i) => slot.element === b[i]!.element);

/**
 * Prepzy Advantage chapter notes (test case LRN-04): every answer, solution and answer key in the notes is hidden
 * behind "Try it yourself" — the student writes their own answer first, then shows the book's. Only the Advantage
 * notes use this; the CBSE / NEET notes reader is unchanged.
 */
export function TryAnswerNotes({ html }: { html: string }) {
  const prepared = useMemo(() => withTryAnswers(html), [html]);
  const box = useRef<HTMLDivElement>(null);
  const [slots, setSlots] = useState<Slot[]>([]);

  useEffect(() => {
    const root = box.current;
    if (!root) return;
    const find = () => {
      const found = Array.from(root.querySelectorAll<HTMLElement>('[data-try-slot]'), (element) => ({
        element,
        index: Number(element.dataset.trySlot),
        kind: (element.dataset.tryKind as TryKind) ?? 'answer',
      }));
      setSlots((current) => (sameSlots(current, found) ? current : found));
    };
    find();
    // The notes render a moment later when they have maths (MathJax loads on demand): pick the slots up then.
    const observer = new MutationObserver(find);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [prepared.html]);

  // The same element every render, so revealing an answer never re-renders (or re-typesets) the notes.
  const notes = useMemo(() => <NotesHtml html={prepared.html} />, [prepared.html]);

  return (
    <div ref={box} className="min-w-0">
      {notes}
      {slots.map((slot) =>
        createPortal(<TryIt index={slot.index} kind={slot.kind} root={box} />, slot.element, `try-${slot.index}`),
      )}
    </div>
  );
}

const COPY: Record<TryKind, { show: string; hide: string; prompt: string }> = {
  answer: { show: 'Show answer', hide: 'Hide answer', prompt: 'Write your answer first, then check it.' },
  solution: { show: 'Show solution', hide: 'Hide solution', prompt: 'Work it out first, then check the solution.' },
  key: {
    show: 'Show answer key',
    hide: 'Hide answer key',
    prompt: 'Try the practice questions above first, then check your answers.',
  },
};

function TryIt({ index, kind, root }: { index: number; kind: TryKind; root: React.RefObject<HTMLDivElement | null> }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const copy = COPY[kind];
  const answerId = `try-answer-${index}`;

  // The answer is in the notes HTML (so its maths is typeset with the rest); revealing shows its box.
  useEffect(() => {
    root.current?.querySelector(`[data-try-answer="${index}"]`)?.toggleAttribute('hidden', !open);
  }, [open, index, root]);

  return (
    // Spans, not <p>: the notes' own stylesheet spaces paragraphs.
    <div className="border-spotlight-tile my-3 flex flex-col gap-2.5 rounded-[14px] border bg-neutral-50 p-3.5">
      <span className="text-accent-400 block text-[12px] font-semibold tracking-[0.6px] uppercase">
        Try it yourself
      </span>
      <span className="text-spotlight-text block text-[13px] leading-5">{copy.prompt}</span>
      {kind !== 'key' && (
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={3}
          aria-label="Your answer"
          placeholder="Your answer…"
          className="border-spotlight-tile bg-surface focus:border-brand-175 w-full resize-y rounded-[10px] border px-3 py-2 text-[14px] leading-5 text-neutral-900 outline-none"
        />
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={answerId}
        onClick={() => setOpen((value) => !value)}
        className={cx(
          'flex h-10 items-center justify-center self-start rounded-[12px] px-4 text-[14px] font-semibold transition-colors',
          open
            ? 'border-spotlight-tile bg-surface text-brand-700 border'
            : 'bg-brand-700 text-on-brand hover:bg-brand-800',
        )}
      >
        {open ? copy.hide : copy.show}
      </button>
    </div>
  );
}
