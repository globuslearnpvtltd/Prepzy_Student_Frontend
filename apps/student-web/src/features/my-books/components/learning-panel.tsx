'use client';

import { cx } from '@prepzy/design-system';
import Link from 'next/link';
import { useState } from 'react';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import { JOURNEY_STEPS, type JourneyStep, type NotesPage } from '../api';
import { ASSETS, MaskIcon } from './kit';

// The chapter column of the notes and workbook pages (Figma 05.1–05.3, 06.1): the chapter card with "Change chapter",
// then the book's chapters or the chapter's learning journey.

const pad = (n: number) => String(n).padStart(2, '0');

/** Chapter card (with "Change chapter") above the chapter picker or the learning journey. */
export function LearningPanel({
  page,
  chapterHref,
  current,
}: {
  page: NotesPage;
  /** Where a chapter in "Change chapter" goes (the notes page by default). */
  chapterHref?: (moduleId: number) => string;
  /** The journey step this page is (highlighted with NOW); without it, the first step not completed. */
  current?: JourneyStep;
}) {
  const [picking, setPicking] = useState(false);
  return (
    <aside aria-label="Chapter" className="flex w-full shrink-0 flex-col gap-3.5 lg:sticky lg:top-4 lg:w-[287px]">
      <div className="bg-brand-700 relative flex flex-col overflow-hidden rounded-[24px] shadow-[0_18px_30px_-22px_rgba(61,52,139,0.85)]">
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:18px_18px]"
        />
        <span
          aria-hidden
          className="to-advantage-chapter-shade/85 pointer-events-none absolute inset-0 bg-linear-to-b from-transparent"
        />
        <div className="relative flex items-center justify-between px-5 pt-5 pb-3">
          <span className="text-accent-400 text-[11px] font-bold tracking-[0.9px] uppercase">{page.subjectName}</span>
          <span className="text-on-brand border-neutral-0/15 bg-neutral-0/10 flex h-6 items-center rounded-[12px] border px-2.5 text-[11px] font-bold">
            CH {pad(page.chapter.number)}
          </span>
        </div>
        <p className="text-on-brand relative m-0 px-5 py-3 text-[20px] leading-[27px] font-bold tracking-[-0.2px]">
          {page.chapter.title}
        </p>
        <button
          type="button"
          aria-expanded={picking}
          aria-controls="chapter-picker"
          onClick={() => setPicking((value) => !value)}
          className="text-on-brand border-neutral-0/10 bg-neutral-0/5 hover:bg-neutral-0/10 relative flex h-[46px] items-center gap-2.5 border-t pr-4 pl-5 text-left text-[13px] font-semibold"
        >
          <MaskIcon src={`${ASSETS}/icon-list.svg`} size={16} />
          <span className="flex-1">Change chapter</span>
          <span className="bg-neutral-0/15 flex size-[26px] items-center justify-center rounded-[8px]">
            <MaskIcon
              src={`${ASSETS}/icon-chevron-small.svg`}
              size={16}
              className={cx('transition-transform', picking && 'rotate-180')}
            />
          </span>
        </button>
      </div>
      {picking ? (
        <ChapterPicker page={page} chapterHref={chapterHref} />
      ) : (
        <JourneyPanel page={page} current={current} />
      )}
    </aside>
  );
}

/** Figma 05.1 — every chapter of the book; the current one highlighted. */
function ChapterPicker({ page, chapterHref }: { page: NotesPage; chapterHref?: (moduleId: number) => string }) {
  const exam = useExam();
  const hrefOf = chapterHref ?? ((moduleId: number) => routes.chapterNotes(exam.slug, page.courseId, moduleId));
  return (
    <nav
      id="chapter-picker"
      aria-label="Chapters"
      className="border-spotlight-tile bg-surface flex flex-col rounded-[18px] border px-3 py-4 shadow-[0_26px_48px_-18px_rgba(30,23,80,0.4)]"
    >
      <p className="text-spotlight-body m-0 px-3 py-2 text-[11px] font-bold tracking-[0.8px] uppercase">
        {page.subjectName} · {page.chapters.length} {page.chapters.length === 1 ? 'chapter' : 'chapters'}
      </p>
      <ol className="m-0 flex max-h-[330px] list-none flex-col overflow-y-auto p-0">
        {page.chapters.map((chapter) => {
          const current = chapter.moduleId === page.chapter.moduleId;
          return (
            <li key={chapter.moduleId}>
              <Link
                href={hrefOf(chapter.moduleId)}
                aria-current={current ? 'page' : undefined}
                className={cx(
                  'flex min-h-[42px] items-center gap-2.5 rounded-[11px] border px-2.5 py-1.5 text-[12px]',
                  current
                    ? 'border-spotlight-tile text-brand-700 bg-neutral-50 font-semibold'
                    : 'border-transparent text-neutral-900 hover:bg-neutral-50',
                )}
              >
                <span className={cx('w-[26px] shrink-0 font-bold', !current && 'text-spotlight-caption')}>
                  {pad(chapter.number)}
                </span>
                <span className="min-w-0 flex-1 truncate leading-[18px]">{chapter.title}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

const STEP_LABEL: Record<JourneyStep, string> = { notes: 'Notes', workbook: 'Workbook', practiceTest: 'Practice test' };
const STEP_ICON: Record<JourneyStep, { src: string; size: number }> = {
  notes: { src: `${ASSETS}/icon-notes.svg`, size: 20 },
  workbook: { src: `${ASSETS}/icon-workbook.svg`, size: 18 },
  practiceTest: { src: `${ASSETS}/icon-test.svg`, size: 18 },
};

/**
 * Figma 05.2 / 05.3 / 09.1 — "Your learning journey": completed steps, "You are here" (NOW), up next, upcoming. Every
 * step opens its page (notes, workbook, practice test) of this chapter.
 */
function JourneyPanel({ page, current: currentPage }: { page: NotesPage; current?: JourneyStep }) {
  const exam = useExam();
  const steps = page.chapter.steps;
  const here = currentPage ?? JOURNEY_STEPS.find((step) => steps[step] !== 'completed') ?? null;
  const next = here ? (JOURNEY_STEPS[JOURNEY_STEPS.indexOf(here) + 1] ?? null) : null;
  const hrefOf: Record<JourneyStep, string> = {
    notes: routes.chapterNotes(exam.slug, page.courseId, page.chapter.moduleId),
    workbook: routes.chapterWorkbook(exam.slug, page.courseId, page.chapter.moduleId),
    practiceTest: routes.chapterPractice(exam.slug, page.courseId, page.chapter.moduleId),
  };
  return (
    <section
      aria-labelledby="journey-title"
      className="border-spotlight-tile bg-surface flex flex-col gap-3 rounded-[24px] border px-4 pt-[18px] pb-4"
    >
      <h2 id="journey-title" className="m-0 text-[14px] leading-5 font-semibold text-neutral-900">
        Your learning journey
      </h2>
      <ol className="m-0 flex list-none flex-col gap-0.5 p-0">
        {JOURNEY_STEPS.map((step) => {
          const done = steps[step] === 'completed';
          const current = step === here;
          const sub = current && !done ? 'You are here' : done ? 'Completed' : step === next ? 'Up next' : 'Upcoming';
          return (
            <li key={step}>
              <Link
                href={hrefOf[step]}
                aria-current={current ? 'page' : undefined}
                className={cx(
                  'flex min-h-16 items-center gap-3.5 rounded-[16px] border p-3 transition-colors',
                  current ? 'border-spotlight-tile bg-neutral-50' : 'border-transparent hover:bg-neutral-50',
                )}
              >
                {done || current ? (
                  <span className="bg-brand-700 text-on-brand flex size-11 shrink-0 items-center justify-center rounded-full shadow-[0_10px_16px_-8px_rgba(61,52,139,0.7),0_0_0_5px_white]">
                    {done ? (
                      <MaskIcon src={`${ASSETS}/icon-check-small.svg`} size={18} />
                    ) : (
                      <MaskIcon {...STEP_ICON[step]} />
                    )}
                  </span>
                ) : (
                  <span className="border-spotlight-tile bg-surface text-spotlight-caption flex size-10 shrink-0 items-center justify-center rounded-full border-2">
                    <MaskIcon {...STEP_ICON[step]} size={18} />
                  </span>
                )}
                <span className="flex min-w-0 flex-1 flex-col gap-px">
                  <span
                    className={cx(
                      'leading-5 font-semibold',
                      done || current ? 'text-brand-700 text-[16px]' : 'text-spotlight-text text-[15px]',
                    )}
                  >
                    {STEP_LABEL[step]}
                  </span>
                  <span
                    className={cx(
                      'text-[12px] leading-4',
                      done || current
                        ? 'text-spotlight-muted font-medium'
                        : step === next
                          ? 'text-spotlight-text'
                          : 'text-spotlight-caption',
                    )}
                  >
                    {sub}
                  </span>
                </span>
                {current && (
                  <span className="bg-brand-700 text-on-brand flex h-[22px] items-center rounded-[11px] px-[9px] text-[10px] font-semibold">
                    NOW
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
