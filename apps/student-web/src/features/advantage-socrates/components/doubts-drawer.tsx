'use client';

import { Skeleton, cx } from '@prepzy/design-system';
import { useEffect, useMemo, useRef, useState } from 'react';
import { userMessage } from '@/shared/lib/errors';
import { dayGroup, titleCase, type DoubtSummary } from '../api';
import { ASK } from './composer';

// Prepzy Advantage · "Your doubts" (Figma 13.2): a panel over the Ask Socrates card with search, subject filters and
// the doubts grouped by day. Escape or the scrim closes it.

/** A dot colour per subject (Figma: Physics blue, Biology green); other subjects take the next free colour. */
const NAMED_DOTS: [RegExp, string][] = [
  [/physic/i, 'bg-brand-700'],
  [/bio|botany|zoology/i, 'bg-success-400'],
  [/chem/i, 'bg-accent-400'],
  [/math/i, 'bg-danger-450'],
];
const OTHER_DOTS = ['bg-advantage-wave', 'bg-neutral-350'];
const dotFor = (name: string, index: number) =>
  NAMED_DOTS.find(([pattern]) => pattern.test(name))?.[1] ?? OTHER_DOTS[index % OTHER_DOTS.length]!;

export function DoubtsDrawer({
  open,
  doubts,
  loading,
  error,
  subjects,
  activeId,
  onRetry,
  onSelect,
  onClose,
}: {
  open: boolean;
  doubts: DoubtSummary[];
  loading: boolean;
  error: unknown;
  subjects: { id: number; name: string }[];
  activeId: number | null;
  onRetry: () => void;
  onSelect: (chatId: number) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState<number | null>(null);
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    close.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const dotOf = useMemo(() => {
    const dots = new Map(subjects.map((s, i) => [s.id, dotFor(s.name, i)]));
    return (id: number | null) => (id !== null ? dots.get(id) : undefined) ?? 'bg-neutral-350';
  }, [subjects]);

  const groups = useMemo(() => {
    const words = query.trim().toLowerCase();
    const shown = doubts.filter(
      (d) =>
        (subject === null || d.subjectId === subject) &&
        (!words || d.title.toLowerCase().includes(words) || d.preview.toLowerCase().includes(words)),
    );
    const now = new Date();
    const byDay = new Map<string, DoubtSummary[]>();
    for (const doubt of shown) {
      const day = dayGroup(doubt.lastMessageAt, now);
      byDay.set(day, [...(byDay.get(day) ?? []), doubt]);
    }
    return [...byDay];
  }, [doubts, query, subject]);

  if (!open) return null;
  return (
    <div className="absolute inset-0 z-20">
      <button
        type="button"
        aria-label="Close your doubts"
        tabIndex={-1}
        onClick={onClose}
        className="bg-ask-scrim absolute inset-0 size-full cursor-default"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="your-doubts-title"
        className="bg-surface absolute inset-y-3 left-3 flex w-[min(320px,calc(100%-24px))] flex-col gap-3 overflow-hidden rounded-[20px] p-4 shadow-[0_24px_48px_0_rgba(30,24,80,0.35)] md:inset-y-6 md:left-6"
      >
        <div className="flex items-center justify-between">
          <h2 id="your-doubts-title" className="m-0 text-[16px] font-semibold text-neutral-900">
            Your doubts
          </h2>
          <button
            ref={close}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="border-spotlight-tile flex size-8 items-center justify-center rounded-[10px] border hover:bg-neutral-50"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
            <img src={`${ASK}/icon-close.svg`} alt="" aria-hidden width={14} height={14} />
          </button>
        </div>
        <label className="border-spotlight-tile flex h-[38px] shrink-0 items-center gap-2 rounded-[11px] border bg-neutral-50 px-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
          <img src={`${ASK}/icon-search.svg`} alt="" aria-hidden width={15} height={15} />
          <span className="sr-only">Search your doubts</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search your doubts"
            className="placeholder:text-ask-placeholder min-w-0 flex-1 border-0 bg-transparent text-[13px] text-neutral-900 outline-none"
          />
        </label>
        {subjects.length > 0 && (
          <div role="group" aria-label="Filter by subject" className="flex shrink-0 gap-1.5 overflow-x-auto pb-0.5">
            {[{ id: null, name: 'All' }, ...subjects].map((s) => {
              const on = subject === s.id;
              return (
                <button
                  key={s.id ?? 'all'}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setSubject(s.id)}
                  className={cx(
                    'h-7 shrink-0 rounded-[9px] border px-2.5 text-[12px] font-medium whitespace-nowrap',
                    on
                      ? 'border-brand-700 bg-brand-700 text-on-brand'
                      : 'border-spotlight-tile bg-surface text-spotlight-text hover:bg-neutral-50',
                  )}
                >
                  {s.id === null ? 'All' : titleCase(s.name)}
                </button>
              );
            })}
          </div>
        )}
        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          {loading ? (
            <div aria-label="Loading your doubts" className="flex flex-col gap-2 pt-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-[58px] w-full rounded-[12px]" />
              ))}
            </div>
          ) : error ? (
            <div role="alert" className="flex flex-col items-start gap-2 pt-3">
              <p className="text-spotlight-text m-0 text-[13px]">{userMessage(error, "Couldn't load your doubts.")}</p>
              <button type="button" onClick={onRetry} className="text-brand-700 text-[13px] font-semibold">
                Try again
              </button>
            </div>
          ) : groups.length === 0 ? (
            <p className="text-spotlight-muted m-0 pt-3 text-[13px]">
              {doubts.length ? 'No doubts match.' : 'No doubts yet. Ask your first one!'}
            </p>
          ) : (
            groups.map(([day, items]) => (
              <section key={day} aria-label={day} className="flex flex-col gap-2">
                <h3 className="text-ask-placeholder m-0 px-1 pt-2 pb-0.5 text-[12px] font-semibold tracking-[0.9px] uppercase">
                  {day}
                </h3>
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {items.map((doubt) => (
                    <li key={doubt.chatId}>
                      <button
                        type="button"
                        onClick={() => onSelect(doubt.chatId)}
                        aria-current={doubt.chatId === activeId ? 'true' : undefined}
                        className={cx(
                          'flex w-full flex-col gap-[3px] rounded-[12px] p-3 text-left transition-colors',
                          doubt.chatId === activeId ? 'bg-spotlight-tile' : 'hover:bg-neutral-50',
                        )}
                      >
                        <span className="flex w-full min-w-0 items-center gap-2">
                          <span
                            aria-hidden
                            className={cx('size-[7px] shrink-0 rounded-full', dotOf(doubt.subjectId))}
                          />
                          <span className="truncate text-[14px] font-semibold text-neutral-900">{doubt.title}</span>
                        </span>
                        {doubt.preview && (
                          <span className="text-spotlight-muted truncate pl-[15px] text-[12px]">{doubt.preview}</span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
