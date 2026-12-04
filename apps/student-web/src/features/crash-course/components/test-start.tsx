'use client';

import { Check, ChevronRight, History } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { AttemptsDrawer } from '@/features/learn/ui';
import type { ItemResult } from '../api';
import { buttonClass, Card, Eyebrow, SerifTitle, StudentArt } from './kit';

/** How every crash test is taken (the NEET-style player with board question types, AI-graded). */
export const PLAYER_RULES = [
  'One question at a time: answer, mark for review, move on. The palette shows where you are.',
  'Type your answer, write it on the pad, or add a photo of your page.',
] as const;

/** One past attempt, as the "Your attempts" drawer lists it (newest first). */
export interface StartAttempt extends ItemResult {
  attemptNumber: number;
  attemptDate: string | null;
}

/**
 * The one start page every crash test uses (chapter tests, papers, revise question sets; user, 2026-12-01/02: all
 * crash exams follow the same design): eyebrow, title, a line, stat tiles (questions / time / last score / attempts),
 * Start / Resume / Take it again, "Your attempts" (the shared right-hand drawer of the CBSE test pages, each attempt
 * with Review attempt) and the rules in a "Before you start" panel.
 */
export function TestStartCard({
  eyebrow,
  title,
  line,
  rules,
  stats = [],
  start,
  attempts,
  reviewHref,
  empty,
  attemptsOpen,
  onAttemptsOpenChange,
}: {
  eyebrow: string;
  title: string;
  line?: string | null;
  rules: readonly string[];
  /** Tiles under the title ("Questions 14", "Time 15 min"); the last score and attempt count are added from `attempts`. */
  stats?: { label: string; value: string }[];
  /** null: nothing to start (`empty` says why). */
  start: { href: string; label: string } | null;
  /** Newest first. */
  attempts: StartAttempt[];
  reviewHref: (attemptId: string) => string;
  empty?: ReactNode;
  attemptsOpen: boolean;
  onAttemptsOpenChange: (open: boolean) => void;
}) {
  const latest = attempts[0] ?? null;
  const tiles = [
    ...stats,
    ...(latest ? [{ label: 'Last score', value: `${latest.marksObtained}/${latest.totalMarks}` }] : []),
    ...(attempts.length ? [{ label: 'Attempts', value: String(attempts.length) }] : []),
  ];
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-5 p-5 md:flex-row md:items-center md:gap-8 md:p-8">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <Eyebrow className="text-[14px]">{eyebrow}</Eyebrow>
          <SerifTitle as="h1" className="text-[26px] leading-[1.2] md:text-[32px]">
            {title}
          </SerifTitle>
          {line && <p className="text-crash-muted m-0 text-[16px]">{line}</p>}
          {start ? (
            <>
              {tiles.length > 0 && (
                <dl className="m-0 mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {tiles.map((tile) => (
                    <div key={tile.label} className="bg-brand-25 flex flex-col gap-0.5 rounded-[12px] px-4 py-3">
                      <dt className="text-crash-muted text-[12px] font-semibold tracking-[0.4px] uppercase">
                        {tile.label}
                      </dt>
                      <dd className="text-crash-ink m-0 text-[20px] leading-7 font-semibold">{tile.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <div className="mt-3 flex flex-wrap gap-3">
                <Link href={start.href} className={buttonClass('primary', 'lg')}>
                  {start.label}
                </Link>
                {attempts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onAttemptsOpenChange(true)}
                    aria-haspopup="dialog"
                    className={buttonClass('outline', 'lg')}
                  >
                    <History aria-hidden className="size-5" />
                    Your attempts
                    <ChevronRight aria-hidden className="size-4" />
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="text-crash-ink m-0 mt-2">{empty}</div>
          )}
        </div>
        <StudentArt className="hidden w-[220px] shrink-0 md:block" />
      </div>
      {start && rules.length > 0 && (
        <div className="border-crash-line bg-canvas border-t px-5 py-5 md:px-8">
          <h2 className="text-crash-ink m-0 mb-3 text-[16px] font-semibold">Before you start</h2>
          <ul className="m-0 grid list-none gap-x-8 gap-y-2.5 p-0 lg:grid-cols-2">
            {rules.map((rule) => (
              <li key={rule} className="text-crash-body flex items-start gap-2.5 text-[15px] leading-6">
                <span className="bg-crash-done-soft mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full">
                  <Check aria-hidden className="text-crash-done size-3.5" />
                </span>
                {rule}
              </li>
            ))}
          </ul>
        </div>
      )}
      <AttemptsDrawer
        open={attemptsOpen}
        onOpenChange={onAttemptsOpenChange}
        subtitle={title}
        attempts={attempts.map((attempt) => ({
          attemptId: String(attempt.attemptId),
          attemptNumber: attempt.attemptNumber,
          score: `${attempt.marksObtained}/${attempt.totalMarks}`,
          date: attempt.attemptDate,
        }))}
        emptyMessage="Take this test. Your score and answers will show up here."
        reviewHref={reviewHref}
        footer={
          start ? (
            <Link href={start.href} className={`${buttonClass('primary')} w-full`}>
              {start.label}
            </Link>
          ) : undefined
        }
      />
    </Card>
  );
}
