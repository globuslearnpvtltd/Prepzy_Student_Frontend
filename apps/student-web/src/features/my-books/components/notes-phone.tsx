'use client';

import { cx, Dialog, DialogContent, DialogTitle } from '@prepzy/design-system';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, ChevronLeft, ChevronRight, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { usePickedClass } from '@/features/exam-engine';
import { prepareNotes } from '@/features/notes';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import { basedOn, JOURNEY_STEPS, myBooksApi, type JourneyStep, type NotesPage, type StepStatus } from '../api';
import { bookKey } from './chapters-screen';
import { ASSETS, bottomSheet, MaskIcon, SheetGrip } from './kit';
import { TryAnswerNotes } from './try-answer-notes';
import { HistoryBackLink } from '@/shared/ui/history-back-link';

// Prepzy Advantage · a chapter's notes on phones (Figma Web + Responsive M · 05.1 change chapter, 05.2 notes, 05.2b
// scrolled, 05.2c "In this chapter", 05.2d marked as read, 05.2e button states, 05.4 offline). Every step stays
// reachable in any order (user decision 2026-12-02).

const pad = (n: number) => String(n).padStart(2, '0');
const STEP_LABEL: Record<JourneyStep, string> = { notes: 'Notes', workbook: 'Workbook', practiceTest: 'Practice test' };
const STEP_ICON: Record<JourneyStep, string> = {
  notes: 'icon-notes',
  workbook: 'icon-workbook',
  practiceTest: 'icon-test',
};
const STATUS_TEXT: Record<StepStatus, string> = {
  completed: 'Completed',
  in_progress: 'In progress',
  not_started: 'Not started',
};
/** Fixed top bar + sticky chapter bar: where a section lands when jumped to. */
const SCROLL_OFFSET = 70 + 56 + 12;

export function NotesPhoneView({
  page,
  courseId,
  moduleId,
  allRead,
  marking,
  onMarkAll,
}: {
  /** null: the notes couldn't load (offline, Figma 05.4). */
  page: NotesPage | null;
  courseId: number;
  moduleId: number;
  allRead: boolean;
  marking: boolean;
  onMarkAll: () => void;
}) {
  const exam = useExam();
  const { classId, classPending } = usePickedClass();
  // The book (usually cached from its chapters page): the author for the top bar, chapter statuses for the sheet.
  const book = useQuery({
    queryKey: [...bookKey(exam, courseId), classId],
    queryFn: () => myBooksApi.book(exam, courseId, classId),
    enabled: !classPending,
    staleTime: 60_000,
  });
  const [sheet, setSheet] = useState<'chapter' | 'chapters' | null>(null);
  const sections = useMemo(() => (page?.html ? prepareNotes(page.html, []).sections : []), [page?.html]);

  // The chapter bar sticks once the chapter card has scrolled away (05.2b).
  const card = useRef<HTMLDivElement>(null);
  const [cardGone, setCardGone] = useState(false);
  // The chapter bar's menu button drops the whole chapter card down over the notes.
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!cardGone) setExpanded(false);
  }, [cardGone]);
  useEffect(() => {
    if (!expanded) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setExpanded(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);
  useEffect(() => {
    const element = card.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setCardGone(!entry!.isIntersecting), {
      rootMargin: '-70px 0px 0px 0px',
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [page]);

  const jumpTo = (id: string) => {
    setSheet(null);
    // After the sheet has closed (it locks scrolling while open).
    window.setTimeout(() => {
      const element = document.getElementById(id);
      if (!element) return;
      window.scrollTo({
        top: element.getBoundingClientRect().top + window.scrollY - SCROLL_OFFSET,
        behavior: 'smooth',
      });
    }, 250);
  };

  const subtitle = [page?.subjectName, book.data?.author].filter(Boolean).join(' · ');
  const hasTopics = !!page && page.topics.length > 0;

  return (
    <div className="bg-surface -mx-4 -mt-4 flex min-h-[calc(100dvh-170px)] flex-col gap-4 px-4 pt-3 pb-6">
      {/* The page's own top bar, in the app header's place (Figma M · 05.2). */}
      <div className="bg-surface fixed inset-x-0 top-0 z-[60] flex h-[70px] items-center gap-3 px-4">
        <HistoryBackLink
          href={routes.myBook(exam.slug, courseId, moduleId)}
          aria-label="Back to chapters"
          className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-neutral-50 text-neutral-900"
        >
          <ChevronLeft aria-hidden className="size-5" />
        </HistoryBackLink>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="m-0 truncate text-[17px] leading-6 font-semibold text-neutral-900">
            {page ? basedOn(page.bookTitle) : 'Notes'}
          </p>
          {subtitle && <p className="text-spotlight-muted m-0 truncate text-[12px] leading-[18px]">{subtitle}</p>}
        </div>
        {hasTopics && (
          // Figma 05.2e: outlined "Mark as read", filled "Read" once done.
          <button
            type="button"
            onClick={onMarkAll}
            disabled={allRead || marking}
            className={cx(
              'flex h-10 shrink-0 items-center gap-1.5 rounded-[12px] border-[1.5px] px-3 text-[13px] font-semibold disabled:cursor-default',
              allRead
                ? 'border-brand-700 bg-brand-700 text-on-brand'
                : 'border-brand-700 bg-surface text-brand-700 active:bg-spotlight-tile',
            )}
          >
            <MaskIcon src={`${ASSETS}/icon-mark-read.svg`} size={16} />
            {allRead ? 'Read' : marking ? 'Saving…' : 'Mark as read'}
          </button>
        )}
      </div>

      {page && cardGone && !expanded && (
        <div className="bg-brand-700 fixed inset-x-0 top-[70px] z-[59] flex h-14 items-center gap-2.5 px-4">
          <span className="text-accent-400 shrink-0 text-[12px] font-bold">CH {pad(page.chapter.number)}</span>
          <span className="text-on-brand min-w-0 flex-1 truncate text-[15px] font-semibold">{page.chapter.title}</span>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            aria-label="Show chapter"
            aria-expanded={false}
            className="text-on-brand bg-neutral-0/15 flex size-10 shrink-0 items-center justify-center rounded-[10px]"
          >
            <MaskIcon src={`${ASSETS}/icon-list.svg`} size={18} />
          </button>
        </div>
      )}
      {page && cardGone && expanded && (
        <>
          {/* Tapping the notes behind closes it (the button above and Escape too). */}
          <div
            aria-hidden
            onClick={() => setExpanded(false)}
            className="fixed inset-x-0 top-[70px] bottom-0 z-[58] bg-neutral-900/30"
          />
          <div className="fixed inset-x-0 top-[70px] z-[59]">
            <ChapterCard
              page={page}
              courseId={courseId}
              onCollapse={() => setExpanded(false)}
              onChangeChapter={() => {
                setExpanded(false);
                setSheet('chapters');
              }}
            />
          </div>
        </>
      )}

      {page && <ChapterCard ref={card} page={page} courseId={courseId} onChangeChapter={() => setSheet('chapters')} />}

      {!page ? (
        <Unplugged />
      ) : (
        <section aria-label="Notes" className="flex min-w-0 flex-col gap-6">
          {page.html ? (
            <TryAnswerNotes html={page.html} />
          ) : (
            <p className="text-spotlight-body m-0 rounded-[16px] bg-neutral-50 p-5 text-[15px] leading-6">
              This chapter&apos;s notes aren&apos;t published yet. Check back soon.
            </p>
          )}
          <EndCard page={page} courseId={courseId} />
        </section>
      )}

      {page && (
        <Dialog open={sheet !== null} onOpenChange={(open) => !open && setSheet(null)}>
          <DialogContent aria-describedby={undefined} className={bottomSheet}>
            <SheetGrip />
            {sheet === 'chapters' ? (
              <ChaptersSheet
                page={page}
                courseId={courseId}
                statuses={book.data?.chapters.map((c) => [c.moduleId, c.status] as const) ?? []}
                onBack={() => setSheet('chapter')}
                onClose={() => setSheet(null)}
              />
            ) : (
              <InThisChapterSheet
                page={page}
                courseId={courseId}
                sections={sections}
                onJump={jumpTo}
                onChange={() => setSheet('chapters')}
                onClose={() => setSheet(null)}
              />
            )}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

/**
 * Figma 05.2: subject · CH, the chapter, the three step tabs and "Change chapter". Also behind the workbook's start
 * sheet (Figma M · 06.1), with `current` its step.
 */
export function ChapterCard({
  ref,
  page,
  courseId,
  current = 'notes',
  onChangeChapter,
  onCollapse,
}: {
  ref?: React.Ref<HTMLDivElement>;
  page: NotesPage;
  courseId: number;
  current?: JourneyStep;
  onChangeChapter?: () => void;
  /** Dropped down from the notes' chapter bar: square top edge and the bar's menu button, which folds it back. */
  onCollapse?: () => void;
}) {
  const exam = useExam();
  const hrefOf = (step: JourneyStep) =>
    step === 'notes'
      ? routes.chapterNotes(exam.slug, courseId, page.chapter.moduleId)
      : step === 'workbook'
        ? routes.chapterWorkbook(exam.slug, courseId, page.chapter.moduleId)
        : routes.chapterPractice(exam.slug, courseId, page.chapter.moduleId);
  return (
    <div
      ref={ref}
      className={cx(
        'bg-brand-700 relative flex flex-col overflow-hidden shadow-[0_18px_30px_-18px_rgba(61,52,139,0.85)]',
        onCollapse ? 'rounded-b-[20px]' : 'rounded-[20px]',
      )}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:18px_18px]"
      />
      <div className="relative flex flex-col gap-2 px-3.5 pt-3.5 pb-3">
        <div className="flex items-center gap-2">
          <span className="text-accent-400 text-[11px] font-bold tracking-[0.9px] uppercase">{page.subjectName}</span>
          <span className="text-on-brand border-neutral-0/25 flex h-6 items-center rounded-[12px] border px-2 text-[11px] font-bold">
            CH {pad(page.chapter.number)}
          </span>
          {onCollapse && (
            <button
              type="button"
              onClick={onCollapse}
              aria-label="Hide chapter"
              aria-expanded
              className="text-on-brand bg-neutral-0/15 ml-auto flex size-10 shrink-0 items-center justify-center rounded-[10px]"
            >
              <MaskIcon src={`${ASSETS}/icon-list.svg`} size={18} />
            </button>
          )}
        </div>
        {/* The dropped-down copy isn't a second page heading. */}
        {onCollapse ? (
          <p className="text-on-brand m-0 text-[18px] leading-6 font-semibold">{page.chapter.title}</p>
        ) : (
          <h1 className="text-on-brand m-0 text-[18px] leading-6 font-semibold">{page.chapter.title}</h1>
        )}
        <nav aria-label="Learning journey" className="flex gap-2 pt-1">
          {JOURNEY_STEPS.map((step) => {
            const here = step === current;
            const done = page.chapter.steps[step] === 'completed';
            return (
              <Link
                key={step}
                href={hrefOf(step)}
                aria-current={here ? 'page' : undefined}
                className={cx(
                  'flex h-[34px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[10px] px-1.5 text-[12px] font-semibold whitespace-nowrap',
                  here
                    ? done
                      ? 'bg-neutral-0/20 text-on-brand'
                      : 'bg-surface text-brand-700'
                    : done
                      ? 'bg-neutral-0/15 text-on-brand'
                      : 'border-neutral-0/40 text-on-brand/80 border border-dashed',
                )}
              >
                {done ? (
                  <MaskIcon src={`${ASSETS}/icon-check-small.svg`} size={13} />
                ) : (
                  <MaskIcon src={`${ASSETS}/${STEP_ICON[step]}.svg`} size={13} />
                )}
                <span className="truncate">{STEP_LABEL[step]}</span>
              </Link>
            );
          })}
        </nav>
      </div>
      <button
        type="button"
        onClick={onChangeChapter}
        disabled={!onChangeChapter}
        className="text-on-brand border-neutral-0/10 bg-neutral-0/5 relative flex h-11 items-center gap-2.5 border-t px-3.5 text-left text-[13px] font-semibold"
      >
        <MaskIcon src={`${ASSETS}/icon-list.svg`} size={16} />
        <span className="flex-1">Change chapter</span>
        <span className="bg-neutral-0/15 flex size-[26px] items-center justify-center rounded-[8px]">
          <ChevronRight aria-hidden className="size-4" />
        </span>
      </button>
    </div>
  );
}

/** Figma M · 05.2: "you've reached the end of notes", on to the workbook. */
function EndCard({ page, courseId }: { page: NotesPage; courseId: number }) {
  const exam = useExam();
  return (
    <section
      aria-labelledby="notes-end-phone"
      className="from-spotlight-track to-advantage-library-line flex flex-col gap-3 rounded-[20px] bg-linear-150 p-4"
    >
      <p aria-hidden className="font-caveat text-accent-400 m-0 text-[20px] leading-6 font-bold">
        you&apos;ve reached the end of notes
      </p>
      <div className="flex items-start gap-3">
        <span className="bg-surface text-brand-700 flex size-9 shrink-0 items-center justify-center rounded-[10px]">
          <MaskIcon src={`${ASSETS}/icon-workbook.svg`} size={18} />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id="notes-end-phone" className="m-0 text-[15px] leading-5 font-semibold text-neutral-900">
            Finished reading all the notes?
          </h2>
          <p className="text-spotlight-muted m-0 text-[12.5px] leading-[18px]">
            Great! Let&apos;s start step 2 and practise with the Workbook.
          </p>
        </div>
      </div>
      <Link
        href={routes.chapterWorkbook(exam.slug, courseId, page.chapter.moduleId)}
        className="bg-brand-700 text-on-brand hover:bg-brand-800 flex h-12 w-full items-center justify-center gap-2 rounded-[14px] text-[15px] font-semibold"
      >
        Start Workbook
        <MaskIcon src={`${ASSETS}/icon-cta-arrow.svg`} size={18} />
      </Link>
    </section>
  );
}

function SheetHeader({
  title,
  subtitle,
  onBack,
  onClose,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  onClose: () => void;
}) {
  return (
    <div className="flex items-center gap-3 px-4 pt-3 pb-3">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-neutral-50 text-neutral-900"
        >
          <ChevronLeft aria-hidden className="size-5" />
        </button>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <DialogTitle className="m-0 text-[19px] leading-7 font-semibold text-neutral-900">{title}</DialogTitle>
        {subtitle && <p className="text-spotlight-muted m-0 text-[12.5px]">{subtitle}</p>}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-neutral-50 text-neutral-900"
      >
        <X aria-hidden className="size-5" />
      </button>
    </div>
  );
}

/** Figma M · 05.2c: the chapter, the notes' sections to jump to, then the other steps. */
function InThisChapterSheet({
  page,
  courseId,
  sections,
  onJump,
  onChange,
  onClose,
}: {
  page: NotesPage;
  courseId: number;
  sections: { id: string; title: string }[];
  onJump: (id: string) => void;
  onChange: () => void;
  onClose: () => void;
}) {
  const exam = useExam();
  const other: { step: JourneyStep; href: string }[] = [
    { step: 'workbook', href: routes.chapterWorkbook(exam.slug, courseId, page.chapter.moduleId) },
    { step: 'practiceTest', href: routes.chapterPractice(exam.slug, courseId, page.chapter.moduleId) },
  ];
  return (
    <>
      <SheetHeader title="In this chapter" onClose={onClose} />
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto px-4 pb-5">
        <div className="border-spotlight-tile flex items-center gap-3 rounded-[16px] border bg-neutral-50 p-3">
          <span className="bg-accent-400 text-on-brand flex size-10 shrink-0 items-center justify-center rounded-[12px] text-[15px] font-bold">
            {pad(page.chapter.number)}
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="m-0 truncate text-[15px] font-semibold text-neutral-900">{page.chapter.title}</p>
            <p className="text-spotlight-muted m-0 text-[12.5px]">
              Chapter {page.chapter.number} · {page.subjectName}
            </p>
          </div>
          <button
            type="button"
            onClick={onChange}
            className="border-spotlight-tile bg-surface text-brand-700 flex h-10 shrink-0 items-center gap-1.5 rounded-[12px] border px-3 text-[13px] font-semibold"
          >
            <ArrowLeftRight aria-hidden className="size-4" />
            Change
          </button>
        </div>

        <div className="border-spotlight-tile flex flex-col gap-2.5 rounded-[16px] border bg-neutral-50 p-3">
          <div className="flex items-center gap-3">
            <span className="border-accent-400 bg-accent-50 text-accent-400 flex size-10 shrink-0 items-center justify-center rounded-[12px] border-2">
              <MaskIcon src={`${ASSETS}/icon-notes.svg`} size={18} />
            </span>
            <span className="flex-1 text-[16px] font-semibold text-neutral-900">Notes</span>
            <span className="bg-accent-400 text-on-brand rounded-full px-2.5 py-1 text-[11.5px] font-semibold">
              You are here
            </span>
          </div>
          {sections.length > 0 && (
            <>
              <p className="text-spotlight-muted m-0 text-[11px] font-semibold tracking-[0.6px] uppercase">
                What you&apos;ll learn
              </p>
              <ul className="border-spotlight-tile bg-surface m-0 flex list-none flex-col rounded-[12px] border p-0">
                {sections.map((section, index) => (
                  <li key={section.id} className={cx(index > 0 && 'border-spotlight-tile border-t')}>
                    <button
                      type="button"
                      onClick={() => onJump(section.id)}
                      className="active:bg-spotlight-tile flex min-h-11 w-full items-center gap-2 px-3.5 py-2.5 text-left text-[14px] text-neutral-900"
                    >
                      <span className="min-w-0 flex-1">{section.title}</span>
                      <ChevronRight aria-hidden className="text-spotlight-caption size-4 shrink-0" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        {other.map(({ step, href }) => {
          const status = page.chapter.steps[step];
          return (
            <Link
              key={step}
              href={href}
              className="flex items-center gap-3 rounded-[12px] px-1 py-1.5 active:bg-neutral-50"
            >
              <span
                className={cx(
                  'flex size-10 shrink-0 items-center justify-center rounded-[12px]',
                  status === 'completed'
                    ? 'bg-brand-700 text-on-brand'
                    : 'border-advantage-step-idle text-spotlight-caption border-[1.5px] border-dashed',
                )}
              >
                <MaskIcon
                  src={`${ASSETS}/${status === 'completed' ? 'icon-check-small' : STEP_ICON[step]}.svg`}
                  size={status === 'completed' ? 14 : 18}
                />
              </span>
              <span
                className={cx(
                  'flex-1 text-[16px]',
                  status === 'not_started' ? 'text-spotlight-muted' : 'font-semibold text-neutral-900',
                )}
              >
                {STEP_LABEL[step]}
              </span>
              <span className="text-spotlight-caption text-[12.5px]">{STATUS_TEXT[status]}</span>
            </Link>
          );
        })}
      </div>
    </>
  );
}

const SHEET_TILE: Record<StepStatus, string> = {
  completed: 'bg-brand-700 text-on-brand',
  in_progress: 'bg-accent-400 text-on-brand',
  not_started: 'bg-neutral-50 text-spotlight-muted',
};

/** Figma M · 05.1: every chapter of the book (status tiles), the current one highlighted; each opens its notes. */
function ChaptersSheet({
  page,
  courseId,
  statuses,
  onBack,
  onClose,
}: {
  page: NotesPage;
  courseId: number;
  statuses: readonly (readonly [number, StepStatus])[];
  onBack: () => void;
  onClose: () => void;
}) {
  const exam = useExam();
  const statusOf = new Map(statuses);
  return (
    <>
      <SheetHeader
        title="Change chapter"
        subtitle={`${page.subjectName} · ${page.chapters.length} ${page.chapters.length === 1 ? 'chapter' : 'chapters'}`}
        onBack={onBack}
        onClose={onClose}
      />
      <ol className="m-0 flex min-h-0 list-none flex-col gap-2.5 overflow-y-auto p-0 px-4 pb-5">
        {page.chapters.map((chapter) => {
          const current = chapter.moduleId === page.chapter.moduleId;
          const status = current ? 'in_progress' : (statusOf.get(chapter.moduleId) ?? 'not_started');
          return (
            <li key={chapter.moduleId}>
              <Link
                href={routes.chapterNotes(exam.slug, courseId, chapter.moduleId)}
                aria-current={current ? 'page' : undefined}
                onClick={onClose}
                className={cx(
                  'flex min-h-14 items-center gap-3 rounded-[16px] border px-3 py-2',
                  current
                    ? 'border-brand-175 bg-spotlight-tile'
                    : 'border-spotlight-tile bg-surface active:bg-neutral-50',
                )}
              >
                <span
                  className={cx(
                    'flex size-10 shrink-0 items-center justify-center rounded-[12px] text-[15px] font-bold',
                    SHEET_TILE[status],
                  )}
                >
                  {pad(chapter.number)}
                </span>
                <span className="min-w-0 flex-1 text-[14.5px] leading-5 font-semibold text-neutral-900">
                  {chapter.title}
                </span>
                {current ? (
                  <span className="text-brand-700 text-[12.5px] font-semibold">Current</span>
                ) : (
                  <ChevronRight aria-hidden className="text-spotlight-caption size-4 shrink-0" />
                )}
              </Link>
            </li>
          );
        })}
      </ol>
    </>
  );
}

/** Figma 05.4 — the notes couldn't load because the device is offline. */
export function Unplugged() {
  return (
    <div className="flex min-h-[520px] flex-col items-center justify-center gap-3.5 py-10 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element -- static illustration */}
      <img
        src={`${ASSETS}/unplugged.svg`}
        alt=""
        aria-hidden
        width={280}
        height={180}
        className="h-auto w-[240px] sm:w-[280px]"
      />
      <div className="flex flex-col items-center gap-5">
        <div className="isolate flex flex-col items-center">
          <h1 className="font-caveat text-brand-700 relative z-[2] m-0 -mb-1 text-[34px] leading-[44px] font-bold sm:text-[40px] sm:leading-[48px]">
            Looks like we got unplugged
          </h1>
          {/* eslint-disable-next-line @next/next/no-img-element -- static underline */}
          <img
            src={`${ASSETS}/unplugged-underline.svg`}
            alt=""
            aria-hidden
            width={150}
            height={14}
            className="relative z-[1]"
          />
        </div>
        <p className="text-spotlight-muted m-0 max-w-[420px] text-[15px] leading-6">
          Check your internet connection. Your notes will load here as soon as you are back online.
        </p>
      </div>
    </div>
  );
}
