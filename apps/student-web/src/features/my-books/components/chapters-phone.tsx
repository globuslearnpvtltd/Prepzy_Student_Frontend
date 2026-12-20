'use client';

import { cx } from '@prepzy/design-system';
import { ChevronLeft, ChevronUp, FileText } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import {
  basedOn,
  bookItems,
  JOURNEY_STEPS,
  type BookChapter,
  type BookDetail,
  type JourneyStep,
  type StepStatus,
} from '../api';
import { Cover } from './continue-swipe';
import { ASSETS, MaskIcon, plural, SubjectIcon } from './kit';
import { HistoryBackLink } from '@/shared/ui/history-back-link';

// Prepzy Advantage · a book's chapters on phones (Figma Web + Responsive M · 04.1 first visit, 04.1a a chapter open,
// 04.1b scrolled with the sticky progress row, 04.2 returning; 04.2a step states, 04.2b row states).

const pad = (n: number) => String(n).padStart(2, '0');

const STEP_LABEL: Record<JourneyStep, string> = { notes: 'Notes', workbook: 'Workbook', practiceTest: 'Practice test' };

/** Number tile per chapter status (Figma 04.2b). */
const NUMBER_TILE: Record<StepStatus, string> = {
  completed: 'bg-brand-700 text-on-brand',
  in_progress: 'bg-accent-400 text-on-brand',
  not_started: 'bg-neutral-50 text-spotlight-muted',
};

const CHIP: Record<'completed' | 'in_progress' | 'start', { label: string; className: string }> = {
  completed: { label: 'Completed', className: 'bg-spotlight-correct-soft text-success-400' },
  in_progress: { label: 'In progress', className: 'bg-accent-50 text-accent-400' },
  start: { label: 'Start here', className: 'bg-spotlight-tile text-brand-700' },
};

export function ChaptersPhoneView({
  book,
  open,
  onToggle,
}: {
  book: BookDetail;
  open: number | null;
  onToggle: (moduleId: number) => void;
}) {
  const exam = useExam();
  const total = book.chapters.length;
  const done = book.chapters.filter((chapter) => chapter.status === 'completed').length;
  // The line beside the chapter count counts chapters; "to go" = every chapter not completed yet (in-progress ones
  // included).
  const inProgress = book.chapters.filter((chapter) => chapter.status === 'in_progress').length;
  const toGo = total - done;
  // The bar counts the whole book's items (each chapter's Notes, Workbook, Practice test).
  const items = bookItems(book);
  // A new student (nothing started) gets "Start here" on the first chapter (Figma 04.1).
  const fresh = book.chapters.every((chapter) => chapter.status === 'not_started');

  // The progress row sticks once the book card has scrolled away (04.1b); "back to top" from a little further.
  const card = useRef<HTMLElement>(null);
  const [cardGone, setCardGone] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const element = card.current;
    const onScroll = () => setScrolled(window.scrollY > 400);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    const observer =
      element && typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(([entry]) => setCardGone(!entry!.isIntersecting), {
            rootMargin: '-70px 0px 0px 0px',
          })
        : null;
    if (element) observer?.observe(element);
    return () => {
      window.removeEventListener('scroll', onScroll);
      observer?.disconnect();
    };
  }, []);

  const byLine = [book.subjectName, book.author].filter(Boolean).join(' · ');
  const progressText =
    !items.done && !items.inProgress ? 'Not started yet' : `${pad(inProgress)} in progress · ${pad(toGo)} to go`;

  return (
    <div className="flex w-full flex-col gap-4">
      {/* The page's own top bar in the app header's place (Figma M · 04.1). */}
      <div className="bg-surface fixed inset-x-0 top-0 z-[60] flex h-[70px] items-center gap-3 px-4">
        <HistoryBackLink
          href={routes.myBooks(exam.slug, book.subjectId)}
          aria-label="Back to My Books"
          className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-neutral-50 text-neutral-900"
        >
          <ChevronLeft aria-hidden className="size-5" />
        </HistoryBackLink>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="m-0 truncate text-[17px] leading-6 font-semibold text-neutral-900">{basedOn(book.title)}</p>
          {byLine && <p className="text-spotlight-muted m-0 truncate text-[12px] leading-[18px]">{byLine}</p>}
        </div>
      </div>
      {cardGone && (
        <div className="bg-surface border-spotlight-tile fixed inset-x-0 top-[70px] z-[59] flex items-center gap-3 border-b px-4 pt-1 pb-2.5">
          <Cover src={book.image} className="h-9 w-7 rounded-[6px]" />
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="m-0 text-[14px] leading-5 font-semibold text-neutral-900">Chapters</p>
            <p className="text-spotlight-muted m-0 text-[12px] leading-4">
              {done} of {total} done
            </p>
          </div>
          <span aria-hidden className="bg-spotlight-track block h-1.5 w-[90px] shrink-0 overflow-hidden rounded-full">
            <span className="bg-accent-400 block h-full rounded-full" style={{ width: `${items.percent}%` }} />
          </span>
        </div>
      )}

      <section
        ref={card}
        aria-label={basedOn(book.title)}
        className="border-spotlight-tile bg-surface flex flex-col gap-3 rounded-[18px] border p-4"
      >
        <div className="flex gap-4">
          <Cover src={book.image} className="h-[100px] w-[72px] rounded-[10px]" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="bg-spotlight-tile text-brand-700 flex h-7 w-fit items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-semibold">
              <SubjectIcon name={book.subjectName} size={14} />
              {book.subjectName}
            </span>
            <h1 className="m-0 line-clamp-2 text-[19px] leading-[26px] font-semibold text-neutral-900">
              {basedOn(book.title)}
            </h1>
            <p className="text-spotlight-muted m-0 text-[13px] leading-[18px]">
              {[book.author, plural(total, 'chapter')].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
        <div className="border-spotlight-tile flex flex-col gap-2 border-t pt-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-spotlight-text m-0 text-[13px]">
              <strong className="text-brand-700 text-[20px] font-bold">{done}</strong> /{total} chapters done
            </p>
            <p className="text-spotlight-text m-0 text-[12.5px]">{progressText}</p>
          </div>
          <span
            role="progressbar"
            aria-label="Book items completed"
            aria-valuenow={items.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="bg-spotlight-track block h-1.5 w-full overflow-hidden rounded-full"
          >
            <span className="bg-accent-400 block h-full rounded-full" style={{ width: `${items.percent}%` }} />
          </span>
        </div>
      </section>

      <section aria-labelledby="phone-chapters" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3 pt-1">
          <h2 id="phone-chapters" className="m-0 text-[18px] leading-7 font-semibold text-neutral-900">
            Chapters
          </h2>
          <span className="text-spotlight-muted text-[12.5px]">{plural(total, 'chapter')}</span>
        </div>
        {total === 0 ? (
          <p className="text-spotlight-body m-0 text-[14px] leading-6">
            This book&apos;s chapters will appear here once they are added.
          </p>
        ) : (
          <ol className="m-0 flex list-none flex-col gap-3 p-0">
            {book.chapters.map((chapter, index) => (
              <PhoneChapterRow
                key={chapter.moduleId}
                chapter={chapter}
                courseId={book.courseId}
                chip={chapter.status !== 'not_started' ? chapter.status : fresh && index === 0 ? 'start' : null}
                open={open === chapter.moduleId}
                onToggle={() => onToggle(chapter.moduleId)}
              />
            ))}
          </ol>
        )}
      </section>

      {scrolled && (
        <button
          type="button"
          aria-label="Back to top"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="bg-surface text-brand-700 fixed right-4 bottom-[100px] z-30 flex size-11 items-center justify-center rounded-full shadow-[0_6px_16px_rgba(61,52,139,0.18)]"
        >
          <ChevronUp aria-hidden className="size-5" />
        </button>
      )}
    </div>
  );
}

function PhoneChapterRow({
  chapter,
  courseId,
  chip,
  open,
  onToggle,
}: {
  chapter: BookChapter;
  courseId: number;
  chip: keyof typeof CHIP | null;
  open: boolean;
  onToggle: () => void;
}) {
  const panelId = `phone-chapter-${chapter.moduleId}-journey`;
  return (
    <li
      className={cx(
        'border-spotlight-tile flex flex-col rounded-[16px] border',
        open ? 'gap-3 bg-neutral-50 px-3 pb-3 shadow-[0_8px_20px_rgba(61,52,139,0.18)]' : 'bg-surface',
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        className={cx(
          'flex min-h-16 w-full items-center gap-3 rounded-[16px] py-3 text-left',
          !open && 'active:bg-spotlight-tile px-3',
        )}
      >
        <span
          className={cx(
            'flex size-10 shrink-0 items-center justify-center rounded-[12px] text-[15px] font-bold',
            NUMBER_TILE[chapter.status],
          )}
        >
          {pad(chapter.number)}
        </span>
        <span className="text-advantage-book-title line-clamp-2 min-w-0 flex-1 text-[14.5px] leading-5 font-semibold">
          {chapter.title}
        </span>
        {chip && (
          <span
            className={cx(
              'flex h-6 shrink-0 items-center rounded-[8px] px-2 text-[11.5px] font-semibold whitespace-nowrap',
              CHIP[chip].className,
            )}
          >
            {CHIP[chip].label}
          </span>
        )}
        <span
          className={cx(
            'text-spotlight-text flex shrink-0 items-center justify-center',
            open ? 'border-spotlight-tile bg-surface size-9 rounded-[10px] border' : 'size-6',
          )}
        >
          <MaskIcon
            src={`${ASSETS}/icon-chevron.svg`}
            size={16}
            className={cx('transition-transform', open && '-scale-y-100')}
          />
        </span>
      </button>
      {open && <PhoneJourney id={panelId} chapter={chapter} courseId={courseId} />}
    </li>
  );
}

type StepState = 'done' | 'here' | 'start' | 'idle';

function StepIcon({ step, state }: { step: JourneyStep; state: StepState }) {
  if (state === 'done') {
    return (
      <span className="bg-brand-700 flex size-10 shrink-0 items-center justify-center rounded-[12px]">
        {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
        <img src={`${ASSETS}/icon-step-done.svg`} alt="" aria-hidden width={18} height={18} />
      </span>
    );
  }
  const icon =
    step === 'notes' ? (
      <FileText aria-hidden size={18} strokeWidth={1.8} />
    ) : (
      <MaskIcon src={`${ASSETS}/${step === 'workbook' ? 'icon-step-workbook' : 'icon-step-test'}.svg`} size={18} />
    );
  return (
    <span
      className={cx(
        'flex size-10 shrink-0 items-center justify-center',
        state === 'start' && 'bg-brand-700 text-on-brand rounded-full',
        state === 'here' && 'border-accent-400 bg-accent-50 text-accent-400 rounded-[12px] border-2',
        state === 'idle' &&
          'border-advantage-step-idle bg-surface text-spotlight-caption rounded-[12px] border-[1.5px] border-dashed',
      )}
    >
      {icon}
    </span>
  );
}

/**
 * The chapter's learning journey down the card (Figma 04.1a / 04.2, states 04.2a): done steps are ticked, the first step
 * not done is "You are here" ("Start here" in a chapter not started yet), and the button opens that step. Every step is
 * a link: the student can take notes, the workbook or the practice test in any order (user decision 2026-12-02, so no
 * locks, unlike the design).
 */
function PhoneJourney({ id, chapter, courseId }: { id: string; chapter: BookChapter; courseId: number }) {
  const exam = useExam();
  const here = JOURNEY_STEPS.find((step) => chapter.steps[step] !== 'completed') ?? null;
  const fresh = chapter.status === 'not_started';
  const cta = here
    ? `${chapter.steps[here] === 'in_progress' ? 'Continue' : fresh ? 'Start with' : 'Start'} ${STEP_LABEL[here]}`
    : 'Revise chapter';
  const hrefOf = (step: JourneyStep) =>
    step === 'notes'
      ? routes.chapterNotes(exam.slug, courseId, chapter.moduleId)
      : step === 'workbook'
        ? routes.chapterWorkbook(exam.slug, courseId, chapter.moduleId)
        : routes.chapterPractice(exam.slug, courseId, chapter.moduleId);
  const href = hrefOf(here ?? 'notes');

  return (
    <div id={id} className="flex flex-col gap-3">
      <ol className="border-spotlight-tile bg-surface m-0 flex list-none flex-col rounded-[14px] border p-3">
        {JOURNEY_STEPS.map((step, index) => {
          const state: StepState =
            chapter.steps[step] === 'completed' ? 'done' : step === here ? (fresh ? 'start' : 'here') : 'idle';
          const last = index === JOURNEY_STEPS.length - 1;
          return (
            <li key={step} className="flex flex-col">
              <Link
                href={hrefOf(step)}
                className="active:bg-spotlight-tile -m-1 flex items-center gap-3 rounded-[12px] p-1 transition-colors hover:bg-neutral-50"
              >
                <StepIcon step={step} state={state} />
                <span
                  className={cx(
                    'min-w-0 flex-1 text-[15px] leading-5',
                    state === 'start' && 'text-brand-700 font-semibold',
                    (state === 'done' || state === 'here') && 'font-semibold text-neutral-900',
                    state === 'idle' && 'text-spotlight-caption',
                  )}
                >
                  {STEP_LABEL[step]}
                </span>
                {state === 'done' && <span className="text-brand-700 text-[12.5px] font-semibold">Completed</span>}
                {state === 'here' && (
                  <span className="bg-accent-400 text-on-brand flex h-6 items-center rounded-full px-2.5 text-[11.5px] font-semibold">
                    You are here
                  </span>
                )}
                {state === 'start' && <span className="text-brand-700 text-[12.5px] font-semibold">Start here</span>}
                {state === 'idle' && <span className="text-spotlight-caption text-[12px]">Not started</span>}
              </Link>
              {!last && (
                <span
                  aria-hidden
                  className={cx(
                    'my-1 ml-[19px] h-3 w-0',
                    state === 'done' ? 'border-brand-700 border-l-2' : 'border-brand-175 border-l-2 border-dashed',
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>
      <Link
        href={href}
        className="bg-brand-700 text-on-brand hover:bg-brand-800 flex h-[54px] w-full items-center justify-center gap-2.5 rounded-[14px] text-[16px] font-semibold shadow-[0_8px_16px_rgba(61,52,139,0.35)] transition-colors"
      >
        {cta}
        {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
        <img src={`${ASSETS}/icon-cta-arrow.svg`} alt="" aria-hidden width={18} height={18} />
      </Link>
    </div>
  );
}
