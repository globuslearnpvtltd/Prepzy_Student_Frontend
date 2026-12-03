'use client';

import { cx } from '@prepzy/design-system';
import Link from 'next/link';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { MaskIcon } from '../kit';
import type { WorkbookAttempt } from '../../workbook-api';
import { WB } from './parts';

// Prepzy Advantage · "Your Workbook attempts" (Figma 455:5057): every submitted attempt, newest first (LATEST). Picking
// an attempt opens its solutions; "View Solutions" opens the selected one (the latest at first).

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Kolkata',
});
const formatDate = (iso: string | null) => {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : dateFormat.format(date);
};

export function AttemptsCard({
  attempts,
  reviewHref,
  closeHref,
  kind = 'Workbook',
  sheet = false,
}: {
  attempts: WorkbookAttempt[];
  /** An attempt's solutions. */
  reviewHref: (attemptId: number) => string;
  /** Back to the start screen (Try Again): the ✕ and "Go Back". */
  closeHref: string;
  /** Whose attempts: "Your Workbook attempts" / "Your Practice test attempts". */
  kind?: 'Workbook' | 'Practice test';
  /** Phones: the content of a bottom sheet (Figma M · 08.5): no card, no picture, an eyebrow. */
  sheet?: boolean;
}) {
  const [selected, setSelected] = useState(attempts[0]?.attemptId ?? null);
  // The scroll thumb (as % of the list's height), or null while everything fits.
  const listRef = useRef<HTMLOListElement>(null);
  const [thumb, setThumb] = useState<{ top: number; height: number } | null>(null);
  const measure = useCallback(() => {
    const list = listRef.current;
    if (!list || list.scrollHeight <= list.clientHeight + 1) {
      setThumb(null);
      return;
    }
    setThumb({
      top: (list.scrollTop / list.scrollHeight) * 100,
      height: (list.clientHeight / list.scrollHeight) * 100,
    });
  }, []);
  useLayoutEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure, attempts]);
  return (
    <section
      aria-labelledby="wb-attempts"
      className={cx(
        'bg-surface relative flex w-full flex-col items-center',
        sheet
          ? 'gap-3.5 px-4 pt-3 pb-5'
          : 'max-w-[512px] gap-4 rounded-[32px] p-6 shadow-[0_20px_25px_-5px_rgba(226,232,240,0.5),0_8px_10px_-6px_rgba(226,232,240,0.5)] sm:p-10',
      )}
    >
      {sheet ? (
        <p className="text-accent-400 m-0 text-[12px] font-semibold tracking-[1px] uppercase">{kind} · Your attempts</p>
      ) : (
        <>
          <Link
            href={closeHref}
            aria-label="Close"
            className="border-spotlight-tile bg-surface absolute top-6 right-6 flex size-10 items-center justify-center rounded-[12px] border hover:bg-neutral-50"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
            <img src={`${WB}/icon-close.svg`} alt="" aria-hidden width={18} height={18} />
          </Link>
          {/* eslint-disable-next-line @next/next/no-img-element -- static illustration */}
          <img src={`${WB}/attempts.svg`} alt="" aria-hidden width={180} height={100} className="h-[100px] w-[180px]" />
        </>
      )}
      <div className={cx('flex flex-col items-center text-center', sheet ? 'gap-2' : 'gap-3')}>
        <h1
          id="wb-attempts"
          className={cx('m-0 font-bold text-neutral-900', sheet ? 'text-[22px] leading-7' : 'text-[24px] leading-8')}
        >
          Your {kind} attempts
        </h1>
        <p
          className={cx(
            'text-spotlight-text m-0 max-w-[430px]',
            sheet ? 'text-[15px] leading-[22px]' : 'text-[16px] leading-[26px]',
          )}
        >
          Your attempts are saved. Choose your attempt and view solution.
        </p>
      </div>

      {attempts.length ? (
        <div className="flex w-full gap-4">
          <ol
            ref={listRef}
            aria-label="Attempts"
            onScroll={measure}
            className={cx(
              'm-0 flex min-w-0 flex-1 [scrollbar-width:none] list-none flex-col gap-2 overflow-y-auto p-0 [&::-webkit-scrollbar]:hidden',
              // In a sheet the sheet scrolls.
              !sheet && 'max-h-[216px]',
            )}
          >
            {attempts.map((attempt, i) => {
              const active = attempt.attemptId === selected;
              const date = formatDate(attempt.attemptedAt);
              return (
                <li key={attempt.attemptId}>
                  <Link
                    href={reviewHref(attempt.attemptId)}
                    aria-current={active ? 'true' : undefined}
                    onFocus={() => setSelected(attempt.attemptId)}
                    onMouseEnter={() => setSelected(attempt.attemptId)}
                    className={cx(
                      'flex w-full items-center gap-3.5 rounded-[16px] border-[1.5px] py-3 pr-3.5 pl-3 transition-colors',
                      active
                        ? 'border-brand-700 bg-neutral-50'
                        : 'border-spotlight-tile bg-surface hover:border-brand-175',
                    )}
                  >
                    <span
                      className={cx(
                        'flex size-10 shrink-0 items-center justify-center rounded-[12px] text-[13px] font-bold',
                        active ? 'bg-brand-700 text-on-brand' : 'bg-spotlight-tile text-spotlight-muted',
                      )}
                    >
                      #{attempt.number}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex items-center gap-2">
                        <span className="text-[15px] font-semibold text-neutral-900">Attempt {attempt.number}</span>
                        {i === 0 && (
                          <span className="bg-spotlight-track text-brand-700 flex h-5 items-center rounded-[10px] px-2 text-[10px] font-bold tracking-[0.4px]">
                            LATEST
                          </span>
                        )}
                      </span>
                      {date && <span className="text-spotlight-muted text-[12px]">{date}</span>}
                    </span>
                    <span className={cx('shrink-0 font-bold', active && sheet ? 'text-brand-700' : 'text-neutral-900')}>
                      <span className="text-[20px]">{attempt.obtained}</span>
                      <span className="text-spotlight-caption text-[13px] font-semibold">/{attempt.total}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
          {thumb && (
            // Figma's always-visible track: purple thumb on a pale rail (native scrollbars hide on Windows).
            <span aria-hidden className="bg-spotlight-tile relative w-[10px] shrink-0 overflow-hidden rounded-[14px]">
              <span
                className="bg-brand-700 absolute left-0 w-full rounded-[14px]"
                style={{ top: `${thumb.top}%`, height: `${thumb.height}%` }}
              />
            </span>
          )}
        </div>
      ) : (
        <p className="text-spotlight-muted m-0 text-[14px]">
          You haven&apos;t submitted this {kind === 'Workbook' ? 'workbook' : 'practice test'} yet.
        </p>
      )}

      {selected !== null && (
        <Link
          href={reviewHref(selected)}
          className={cx(
            'bg-brand-700 text-on-brand hover:bg-brand-800 flex w-full items-center justify-center gap-1 px-6 text-[16px] font-bold',
            sheet ? 'h-[52px] rounded-[14px]' : 'h-14 rounded-[16px]',
          )}
        >
          {sheet ? 'View Solution' : 'View Solutions'}
          <MaskIcon src="/illustrations/prepzy-advantage/icon-cta-arrow.svg" size={18} />
        </Link>
      )}
      <Link
        href={closeHref}
        className={cx(
          'border-spotlight-tile flex w-full items-center justify-center border text-[15px] font-semibold text-neutral-900 hover:bg-neutral-50',
          sheet ? 'h-[52px] rounded-[14px]' : 'h-[54px] rounded-[16px] shadow-[0_10px_10px_rgba(166,90,10,0.22)]',
        )}
      >
        {sheet ? 'Back' : 'Go Back'}
      </Link>
    </section>
  );
}
