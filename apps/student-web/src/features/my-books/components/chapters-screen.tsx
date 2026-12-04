'use client';

import { Alert, cx, Skeleton } from '@prepzy/design-system';
import { useQuery } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { usePickedClass } from '@/features/exam-engine';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import { useIsPhone } from '@/shared/hooks/use-is-phone';
import { userMessage } from '@/shared/lib/errors';
import {
  basedOn,
  bookItems,
  JOURNEY_STEPS,
  myBooksApi,
  type BookChapter,
  type BookDetail,
  type JourneyStep,
  type StepStatus,
} from '../api';
import { BookImage } from './book-image';
import { ChaptersPhoneView } from './chapters-phone';
import { ASSETS, MaskIcon, SubjectIcon } from './kit';
import { TopBar } from './top-bar';

// Prepzy Advantage · a book's chapters (Figma 04.1 first-time user, 04.2 returning user).

const pad = (n: number) => String(n).padStart(2, '0');

export const bookKey = (exam: { category: string; examId: number }, courseId: number) =>
  ['my-books', 'book', exam.category, exam.examId, courseId] as const;

export function ChaptersScreen({ courseId }: { courseId: number }) {
  const exam = useExam();
  const params = useSearchParams();
  const { classId, classPending } = usePickedClass();
  const book = useQuery({
    queryKey: [...bookKey(exam, courseId), classId],
    queryFn: () => myBooksApi.book(exam, courseId, classId),
    enabled: !classPending,
    staleTime: 60_000,
  });

  if (book.isPending) {
    return (
      <div aria-label="Loading chapters" className="flex w-full flex-col gap-6">
        <Skeleton className="h-[62px] w-full rounded-[20px]" />
        <Skeleton className="h-[156px] w-full rounded-[28px]" />
        <Skeleton className="h-[420px] w-full rounded-[20px]" />
      </div>
    );
  }
  if (book.isError)
    return <Alert tone="danger">{userMessage(book.error, "Couldn't load this book. Please try again.")}</Alert>;

  const requested = Number(params.get('chapter'));
  return <ChaptersView book={book.data} initialOpen={Number.isFinite(requested) && requested > 0 ? requested : null} />;
}

function ChaptersView({ book, initialOpen }: { book: BookDetail; initialOpen: number | null }) {
  // Open: the chapter named in ?chapter=, else the student's chapter in progress (04.2), else none (04.1).
  const [open, setOpen] = useState<number | null>(
    () =>
      book.chapters.find((chapter) => chapter.moduleId === initialOpen)?.moduleId ??
      book.chapters.find((chapter) => chapter.status === 'in_progress')?.moduleId ??
      null,
  );
  const toggle = (moduleId: number) => setOpen((current) => (current === moduleId ? null : moduleId));
  // Phones get their own layout (Figma Web + Responsive M · 04).
  const phone = useIsPhone();
  if (phone) return <ChaptersPhoneView book={book} open={open} onToggle={toggle} />;
  return (
    <div className="flex w-full flex-col gap-[25px]">
      <BookTopBar book={book} />
      <BookHeader book={book} />
      <section
        aria-labelledby="explore-chapters"
        className="border-spotlight-track bg-surface flex w-full flex-col rounded-[20px] border-2 p-0.5"
      >
        <div className="flex flex-col gap-0.5 p-6">
          <p aria-hidden className="font-caveat text-advantage-hint m-0 text-[22px] leading-normal font-bold">
            Explore Chapters
          </p>
          <h2
            id="explore-chapters"
            className="m-0 text-[20px] leading-7 font-bold text-neutral-900 sm:text-[24px] sm:leading-8"
          >
            Choose a chapter and follow your learning journey.
          </h2>
        </div>
        {book.chapters.length === 0 ? (
          <p className="text-spotlight-body m-0 px-6 pb-6 text-[15px] leading-6">
            This book&apos;s chapters will appear here once they are added.
          </p>
        ) : (
          <ol className="m-0 flex list-none flex-col gap-3 px-3 pb-6 sm:px-6">
            {book.chapters.map((chapter) => (
              <ChapterRow
                key={chapter.moduleId}
                chapter={chapter}
                courseId={book.courseId}
                open={open === chapter.moduleId}
                onToggle={() => toggle(chapter.moduleId)}
              />
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

/** Back + breadcrumbs: Dashboard › Subject › Book › Chapters. */
function BookTopBar({ book }: { book: BookDetail }) {
  const exam = useExam();
  return (
    <TopBar
      crumbs={[
        { label: book.subjectName, href: routes.myBooks(exam.slug, book.subjectId) },
        { label: basedOn(book.title) },
        { label: 'Chapters' },
      ]}
    />
  );
}

/** 1 → "01", 10 → "10". */
const twoDigits = (n: number) => String(n).padStart(2, '0');

function BookHeader({ book }: { book: BookDetail }) {
  const total = book.chapters.length;
  const done = book.chapters.filter((chapter) => chapter.status === 'completed').length;
  // The line under the bar counts chapters; "to go" = every chapter not completed yet (in-progress ones included).
  const inProgress = book.chapters.filter((chapter) => chapter.status === 'in_progress').length;
  const toGo = total - done;
  // The bar counts the whole book's items (each chapter's Notes, Workbook, Practice test).
  const items = bookItems(book);
  return (
    <section
      aria-label={basedOn(book.title)}
      className="border-spotlight-track bg-spotlight-tile relative flex w-full flex-col gap-5 overflow-hidden rounded-[28px] border-[1.5px] p-5 sm:min-h-[156px] lg:flex-row lg:items-center lg:gap-7 lg:py-0 lg:pr-10 lg:pl-6"
    >
      {[36, 62, 88, 114, 140].map((top) => (
        <span key={top} aria-hidden className="bg-brand-175 absolute right-0 left-0 h-px" style={{ top }} />
      ))}
      <div className="relative flex min-w-0 flex-1 items-center gap-5 lg:gap-7">
        <span className="bg-spotlight-panel flex h-[86px] w-[122px] shrink-0 items-center justify-center overflow-hidden rounded-[20px] sm:h-[106px] sm:w-[151px]">
          <BookImage src={book.image} className="size-full object-cover" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <span className="bg-surface text-brand-700 flex h-[30px] w-fit items-center gap-2 rounded-[15px] pr-3 pl-1.5 text-[13px] font-semibold">
            <span className="bg-spotlight-tile flex size-[22px] items-center justify-center rounded-[11px]">
              <SubjectIcon name={book.subjectName} size={14} />
            </span>
            {book.subjectName}
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="m-0 line-clamp-2 text-[24px] leading-[30px] font-bold tracking-[-0.4px] text-neutral-900 sm:text-[30px] sm:leading-[38px]">
              {basedOn(book.title)}
            </h1>
            {book.author && <p className="text-spotlight-muted m-0 truncate text-[14px]">{book.author}</p>}
          </div>
        </div>
      </div>
      <div className="relative flex w-full shrink-0 flex-col gap-2.5 lg:w-[300px]">
        <p className="text-spotlight-text m-0 text-[14px]">
          <strong className="text-brand-700 text-[26px] font-bold">{done}</strong>/{total} chapters done
        </p>
        <span
          role="progressbar"
          aria-label="Book items completed"
          aria-valuenow={items.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="border-spotlight-track bg-spotlight-track block h-2.5 w-full overflow-hidden rounded-[6px] border"
        >
          <span className="bg-accent-400 block h-full rounded-[6px]" style={{ width: `${items.percent}%` }} />
        </span>
        <p className="text-spotlight-muted m-0 text-[12px]">
          {twoDigits(inProgress)} in progress · {twoDigits(toGo)} to go
        </p>
      </div>
    </section>
  );
}

const STATUS_TAG: Record<StepStatus, { label: string; className: string }> = {
  not_started: { label: 'Not started', className: 'bg-advantage-tag text-spotlight-muted' },
  in_progress: { label: 'In progress', className: 'bg-accent-50 text-accent-400' },
  completed: { label: 'Completed', className: 'bg-spotlight-correct-soft text-success-400' },
};

const NUMBER_TILE: Record<StepStatus, string> = {
  not_started: 'bg-advantage-tag text-spotlight-muted group-hover:bg-surface group-hover:text-brand-700',
  in_progress: 'bg-accent-400 text-on-brand',
  completed: 'bg-brand-700 text-on-brand',
};

function ChapterRow({
  chapter,
  courseId,
  open,
  onToggle,
}: {
  chapter: BookChapter;
  courseId: number;
  open: boolean;
  onToggle: () => void;
}) {
  const tag = STATUS_TAG[chapter.status];
  const panelId = `chapter-${chapter.moduleId}-journey`;
  return (
    <li
      className={cx(
        'flex w-full flex-col rounded-[20px] border',
        open
          ? 'border-spotlight-tile gap-3 bg-neutral-50 px-5 py-3 shadow-[0_8px_20px_rgba(61,52,139,0.22)]'
          : 'border-spotlight-tile bg-surface',
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        className={cx(
          'group flex min-h-[76px] w-full items-center gap-3 rounded-[20px] text-left sm:gap-5',
          !open && 'hover:bg-spotlight-tile px-3 py-3 sm:px-5',
        )}
      >
        <span
          className={cx(
            'flex size-12 shrink-0 items-center justify-center rounded-[14px] text-[17px] font-bold',
            NUMBER_TILE[chapter.status],
          )}
        >
          {pad(chapter.number)}
        </span>
        <span
          className={cx(
            'text-advantage-book-title min-w-0 flex-1 truncate text-[15px] leading-6 font-semibold sm:text-[17px]',
            chapter.status === 'not_started' && 'group-hover:text-brand-700',
          )}
        >
          {chapter.title}
        </span>
        <span
          className={cx(
            'hidden h-7 shrink-0 items-center rounded-[8px] px-2.5 text-[12px] font-semibold sm:flex',
            tag.className,
          )}
        >
          {tag.label}
        </span>
        <span className="border-spotlight-tile bg-surface text-spotlight-text flex size-10 shrink-0 items-center justify-center rounded-[12px] border">
          <MaskIcon
            src={`${ASSETS}/icon-chevron.svg`}
            size={18}
            className={cx('transition-transform', open && '-scale-y-100')}
          />
        </span>
      </button>
      {open && <Journey id={panelId} chapter={chapter} courseId={courseId} />}
    </li>
  );
}

const STEP_LABEL: Record<JourneyStep, string> = { notes: 'Notes', workbook: 'Workbook', practiceTest: 'Practice test' };

function StepIcon({ step, state }: { step: JourneyStep; state: 'done' | 'here' | 'idle' }) {
  if (state === 'done') {
    return (
      <span className="bg-brand-700 flex size-[52px] shrink-0 items-center justify-center rounded-[16px] shadow-[0_8px_7px_rgba(61,52,139,0.4)]">
        {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
        <img src={`${ASSETS}/icon-step-done.svg`} alt="" aria-hidden width={22} height={22} />
      </span>
    );
  }
  const icon =
    step === 'notes' ? (
      <FileText aria-hidden size={22} strokeWidth={1.8} />
    ) : (
      <MaskIcon
        src={`${ASSETS}/${step === 'workbook' ? 'icon-step-workbook' : 'icon-step-test'}.svg`}
        size={step === 'workbook' ? 22 : 20}
      />
    );
  return (
    <span
      className={cx(
        'flex size-[52px] shrink-0 items-center justify-center rounded-[16px]',
        state === 'here'
          ? 'border-accent-400 bg-accent-50 text-accent-400 border-2'
          : 'border-advantage-step-idle bg-surface text-spotlight-caption border-[1.5px] border-dashed',
      )}
    >
      {icon}
    </span>
  );
}

const CTA: Record<JourneyStep, string> = { notes: 'Notes', workbook: 'Workbook', practiceTest: 'Practice test' };

/** Figma 04.2 — Notes → Workbook → Practice test, "You are here" on the first step not completed. */
function Journey({ id, chapter, courseId }: { id: string; chapter: BookChapter; courseId: number }) {
  const exam = useExam();
  const here = JOURNEY_STEPS.find((step) => chapter.steps[step] !== 'completed') ?? null;
  const cta = here ? `${chapter.steps[here] === 'in_progress' ? 'Continue' : 'Start'} ${CTA[here]}` : 'Revise chapter';
  // Notes (Figma 05), the workbook (06–08) and the practice test (09). A finished chapter revises its notes. Every step
  // is also a link of its own: they can be taken in any order (user decision 2026-12-02).
  const hrefOf = (step: JourneyStep) =>
    step === 'notes'
      ? routes.chapterNotes(exam.slug, courseId, chapter.moduleId)
      : step === 'workbook'
        ? routes.chapterWorkbook(exam.slug, courseId, chapter.moduleId)
        : routes.chapterPractice(exam.slug, courseId, chapter.moduleId);
  const href = hrefOf(here ?? 'notes');
  const ctaClass =
    'bg-brand-700 text-on-brand flex h-[54px] shrink-0 items-center justify-center gap-2.5 self-stretch rounded-[16px] pr-[22px] pl-6 text-[15px] font-semibold shadow-[0_10px_9px_rgba(61,52,139,0.6)] lg:self-auto';
  const ctaContent = (
    <>
      {cta}
      {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
      <img src={`${ASSETS}/icon-cta-arrow.svg`} alt="" aria-hidden width={18} height={18} />
    </>
  );
  return (
    <div
      id={id}
      className="border-spotlight-track flex w-full flex-col gap-6 border-t bg-neutral-50 py-5 lg:flex-row lg:items-center lg:gap-10 lg:pl-[68px]"
    >
      <ol className="m-0 flex min-w-0 flex-1 list-none items-start p-0">
        {JOURNEY_STEPS.map((step, index) => {
          const status = chapter.steps[step];
          const state = status === 'completed' ? 'done' : step === here ? 'here' : 'idle';
          const last = index === JOURNEY_STEPS.length - 1;
          return (
            <li key={step} className={cx('flex min-w-0', last ? 'shrink-0' : 'flex-1')}>
              <Link href={hrefOf(step)} className="group/step flex min-w-0 flex-1 flex-col gap-2.5 rounded-[12px]">
                <span className={cx('flex items-center gap-2', !last && 'w-full pr-2')}>
                  <StepIcon step={step} state={state} />
                  {!last &&
                    (state === 'done' ? (
                      <span aria-hidden className="bg-brand-700 h-[3px] min-w-2 flex-1 rounded-[2px]" />
                    ) : (
                      <span aria-hidden className="border-brand-175 h-0 min-w-2 flex-1 border-t-[3px] border-dashed" />
                    ))}
                </span>
                <span
                  className={cx(
                    'font-semibold group-hover/step:underline',
                    state === 'done' ? 'text-spotlight-body text-[16px] leading-5' : 'text-[15px] leading-5',
                    state === 'here' ? 'text-neutral-900' : state === 'idle' && 'text-spotlight-body',
                  )}
                >
                  {STEP_LABEL[step]}
                </span>
                {state === 'done' && (
                  <span className="text-brand-700 text-[12px] leading-4 font-medium">Completed</span>
                )}
                {state === 'here' && (
                  <span className="bg-accent-400 text-on-brand flex h-[22px] w-fit items-center rounded-[11px] px-2 text-[10px] font-semibold">
                    You are here
                  </span>
                )}
                {state === 'idle' && <span className="text-spotlight-caption text-[12px] leading-4">Not Started</span>}
              </Link>
            </li>
          );
        })}
      </ol>
      <Link href={href} className={cx(ctaClass, 'hover:bg-brand-800 transition-colors')}>
        {ctaContent}
      </Link>
    </div>
  );
}
