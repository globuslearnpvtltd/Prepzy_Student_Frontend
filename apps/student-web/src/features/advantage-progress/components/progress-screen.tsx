'use client';

import { Skeleton, cx } from '@prepzy/design-system';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { usePickedClass } from '@/features/exam-engine';
import { basedOn } from '@/features/my-books';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import { useIsPhone } from '@/shared/hooks/use-is-phone';
import { userMessage } from '@/shared/lib/errors';
import { ProgressRing } from '@/shared/ui/charts';
import {
  dayLabel,
  formatMinutes,
  progressApi,
  subjectTag,
  timeToExam,
  titleCase,
  type AdvantageProgress,
  type ProgressBook,
  type WeakChapter,
} from '../api';

// Prepzy Advantage · Progress (Figma 14.1 first-time user, 14.2 returning user; phones: Figma M · 14.1 / M · 14.2).

const ASSETS = '/illustrations/prepzy-advantage/progress';

export const progressKey = (exam: { category: string; examId: number }) =>
  ['advantage-progress', exam.category, exam.examId] as const;

const card = 'border-spotlight-tile bg-surface rounded-[22px] border';

export function ProgressScreen() {
  const exam = useExam();
  const { classId, classPending } = usePickedClass();
  const progress = useQuery({
    queryKey: [...progressKey(exam), classId],
    queryFn: () => progressApi.get(exam, classId),
    enabled: !classPending,
    staleTime: 60_000,
  });

  if (progress.isPending) {
    return (
      <div aria-label="Loading your progress" className="flex w-full flex-col gap-5">
        <Skeleton className="h-[259px] w-full rounded-[24px]" />
        <Skeleton className="h-[353px] w-full rounded-[22px]" />
      </div>
    );
  }
  if (progress.isError || !progress.data) {
    return (
      <div role="alert" className={cx(card, 'flex flex-col items-center gap-4 p-10 text-center')}>
        <p className="m-0 text-[18px] font-bold text-neutral-900">Something went wrong</p>
        <p className="text-spotlight-text m-0 text-[15px]">
          {userMessage(progress.error, "Couldn't load your progress. Please try again.")}
        </p>
        <button
          type="button"
          onClick={() => void progress.refetch()}
          disabled={progress.isFetching}
          className="bg-brand-700 text-on-brand hover:bg-brand-800 h-11 rounded-[14px] px-6 text-[14px] font-semibold disabled:opacity-60"
        >
          {progress.isFetching ? 'Trying again…' : 'Try again'}
        </button>
      </div>
    );
  }

  return <ProgressView data={progress.data} />;
}

/**
 * The page for loaded progress: returning user (Figma 14.2) or nothing yet (14.1). Phones (M · 14.2) stack the cards
 * as numbers, this week, needs attention, subjects; md+ puts subjects beside this week and needs attention last.
 */
export function ProgressView({ data }: { data: AdvantageProgress }) {
  const exam = useExam();
  const phone = useIsPhone();
  return (
    <div className="flex w-full flex-col gap-6 md:gap-5">
      <NumbersCard data={data} />
      {!data.hasActivity ? (
        <NothingYet href={routes.myBooks(exam.slug)} />
      ) : phone ? (
        <>
          <WeekCard week={data.week} />
          <AttentionCard chapters={data.needsAttention} phone />
          <SubjectsCard books={data.books} phone />
        </>
      ) : (
        <>
          <div className="flex w-full flex-col gap-5 lg:flex-row lg:items-stretch">
            <SubjectsCard books={data.books} />
            <WeekCard week={data.week} />
          </div>
          <AttentionCard chapters={data.needsAttention} />
        </>
      )}
    </div>
  );
}

/**
 * The syllabus hill doodle with its notes, drawn for 440 × 220 and scaled to its box's width (labels in % and cqw), so
 * the same art is 440px wide on desktop and 329px in the phone card (Figma M · 14.x "Syllabus hill").
 */
function Hill({ className }: { className?: string }) {
  const note = 'font-caveat absolute text-[length:5.4545cqw] leading-normal font-bold whitespace-nowrap';
  return (
    // `className` positions it (relative in the phone card, absolute top right on xl).
    <div aria-hidden className={cx('@container pointer-events-none aspect-[2/1]', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static illustration */}
      <img src={`${ASSETS}/hill.svg`} alt="" width={440} height={220} className="absolute inset-0 size-full" />
      <span className={cx(note, 'text-brand-700 top-[6.818%] left-[65.4545%] -rotate-2')}>Your exam</span>
      <span className={cx(note, 'text-accent-400 top-[41.364%] left-[4.545%] -rotate-4')}>one chapter</span>
      <span className={cx(note, 'text-accent-400 top-[53.182%] left-[6.818%] -rotate-4')}>at a time</span>
    </div>
  );
}

/** "Your this week progress in numbers" (Figma Progress · main card): ruled paper, four numbers, the hill. */
function NumbersCard({ data }: { data: AdvantageProgress }) {
  const toGo = timeToExam(data.examDate);
  const { stats } = data;
  const stat = (value: React.ReactNode, label: string) => (
    <div className="flex min-w-[120px] flex-1 flex-col gap-1">
      <dt className="text-spotlight-muted text-[12px] leading-normal font-medium">{label}</dt>
      <dd
        className={cx(
          'order-first m-0 text-[26px] leading-normal font-bold tracking-[-0.5px] whitespace-nowrap text-neutral-900',
          // Phones, nothing yet (M · 14.1): the zeros are grey.
          !data.hasActivity && 'max-md:text-spotlight-text',
        )}
      >
        {value}
      </dd>
    </div>
  );
  return (
    <section
      aria-labelledby="progress-title"
      className="border-spotlight-track bg-spotlight-tile relative flex w-full flex-col gap-3 overflow-hidden rounded-[24px] border-[1.5px] px-4 py-5 md:gap-10 md:py-7 md:pr-9 md:pl-7"
    >
      {/* Notebook lines every 34px. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_32px,var(--color-spotlight-track)_32px,var(--color-spotlight-track)_33px,transparent_33px,transparent_34px)]"
      />
      <div className="relative flex flex-col gap-1">
        <h1
          id="progress-title"
          className="font-caveat text-brand-700 m-0 text-[30px] leading-8 font-bold md:text-[40px] md:leading-[42px]"
        >
          Your this week progress in numbers
        </h1>
        {toGo && (
          <p className="text-spotlight-muted m-0 text-[14px]">
            Your Exam · <span className="text-accent-400 font-semibold">{toGo}</span>
          </p>
        )}
      </div>
      {/* Phones: the hill sits between the title and the numbers. */}
      <Hill className="relative w-full max-w-[329px] md:hidden" />
      {/* dt comes first in the DOM for screen readers; `order-first` keeps the number on top visually. */}
      <dl className="relative m-0 grid max-w-[629px] grid-cols-2 gap-4 pt-1 md:flex md:flex-wrap md:gap-x-7 md:gap-y-5 md:pt-[30px]">
        {stat(
          <>
            {stats.chaptersDone}{' '}
            <span className="text-spotlight-caption text-[15px] font-medium"> / {stats.chapterCount}</span>
          </>,
          'Chapters Done',
        )}
        {stat(stats.questionsSolved, 'Questions Solved')}
        {stat(stats.accuracy === null ? '--' : `${stats.accuracy}%`, 'Accuracy')}
        {stat(formatMinutes(stats.studyMinutes), 'Study Time')}
      </dl>
      <Hill className="absolute top-[34.5px] right-5 hidden w-[440px] xl:block" />
    </section>
  );
}

/**
 * Subjects (Figma Subjects): every book with its chapters done and accuracy. md+: rows with a bar; phones (M · 14.2
 * Subjects grid): two cards a row, each with a progress ring.
 */
function SubjectsCard({ books, phone = false }: { books: ProgressBook[]; phone?: boolean }) {
  const exam = useExam();
  const heading = (
    <div className="flex items-center justify-between gap-3">
      <h2 id="progress-subjects" className="m-0 text-[15px] font-semibold text-neutral-900">
        Subjects
      </h2>
      <p className="text-spotlight-caption m-0 text-[12px] font-medium">Chapters done · accuracy</p>
    </div>
  );

  if (phone) {
    return (
      <section aria-labelledby="progress-subjects" className="flex w-full flex-col gap-3.5">
        {heading}
        <ul className="m-0 grid list-none grid-cols-2 gap-2.5 p-0">
          {books.map((book) => (
            <li key={book.courseId} className="min-w-0">
              <Link
                href={routes.myBook(exam.slug, book.courseId)}
                className="border-spotlight-tile bg-surface flex h-full flex-col items-start gap-0.5 rounded-[16px] border p-3 hover:opacity-90"
              >
                <span className="flex w-full items-start justify-between gap-2 pb-2">
                  <ProgressRing
                    percent={book.percent}
                    size={48}
                    stroke={5.28}
                    label={`${basedOn(book.title)}, chapters done`}
                    trackClassName="stroke-spotlight-track"
                    arcClassName="stroke-brand-700"
                    textClassName="text-[11.5px] leading-normal font-bold text-neutral-900"
                    cap="butt"
                  />
                  <span className="bg-spotlight-track text-brand-700 rounded-[6px] px-1.5 py-0.5 text-[10.5px] font-bold">
                    {subjectTag(book.subjectName)}
                  </span>
                </span>
                <span className="line-clamp-2 text-[13.5px] font-semibold text-neutral-900">
                  {basedOn(book.title)}
                </span>
                <span className="text-spotlight-muted text-[11.5px]">
                  {book.chaptersDone} of {book.chapterCount} {book.chapterCount === 1 ? 'chapter' : 'chapters'}
                </span>
                <span className="bg-advantage-chip-warm text-accent-400 mt-1.5 rounded-[8px] px-1.5 py-1 text-[12px] font-semibold">
                  {book.accuracy === null ? '— accuracy' : `${book.accuracy}% accuracy`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="progress-subjects"
      className={cx(card, 'flex min-w-0 flex-1 flex-col gap-1.5 px-[22px] py-5')}
    >
      {heading}
      <ul className="m-0 flex list-none flex-col p-0">
        {books.map((book) => (
          <li key={book.courseId} className="border-spotlight-tile border-b last:border-b-0">
            <Link
              href={routes.myBook(exam.slug, book.courseId)}
              className="flex items-center gap-[14px] py-[13px] hover:opacity-90"
            >
              <span className="bg-spotlight-track text-brand-700 flex size-[38px] shrink-0 items-center justify-center rounded-[12px] text-[12px] font-bold">
                {subjectTag(book.subjectName)}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[14px] font-semibold text-neutral-900">{basedOn(book.title)}</span>
                <span className="text-spotlight-muted text-[12px]">
                  {book.chaptersDone} of {book.chapterCount} {book.chapterCount === 1 ? 'chapter' : 'chapters'}
                </span>
              </span>
              <span
                role="progressbar"
                aria-label={`${basedOn(book.title)}: ${book.percent}% of chapters done`}
                aria-valuenow={book.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="bg-spotlight-track hidden h-2 min-w-0 flex-1 overflow-hidden rounded-[5px] sm:block"
              >
                <span
                  className="bg-brand-700 block h-2 rounded-[5px]"
                  style={{ width: `${Math.max(book.percent, book.percent > 0 ? 2 : 0)}%` }}
                />
              </span>
              <span className="w-[50px] shrink-0 text-right text-[14px] font-semibold text-neutral-900">
                {book.percent}%
              </span>
              <span className="bg-advantage-chip-warm text-accent-400 w-[68px] shrink-0 rounded-[8px] py-1 text-center text-[12px] font-semibold">
                {book.accuracy === null ? '— acc.' : `${book.accuracy}% acc.`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** This week (Figma This week): the streak, study minutes per day and today's nudge. */
function WeekCard({ week }: { week: AdvantageProgress['week'] }) {
  const max = Math.max(1, ...week.days.map((day) => day.minutes));
  const left = Math.max(0, week.streakDayMinutes - week.todayMinutes);
  return (
    <section
      aria-labelledby="progress-week"
      className={cx(card, 'flex w-full shrink-0 flex-col px-4 py-5 md:px-[22px] lg:w-[380px]')}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="progress-week" className="m-0 text-[15px] font-semibold text-neutral-900">
          This week
        </h2>
        <p className="text-spotlight-caption m-0 text-[12px] font-medium">Last 7 days</p>
      </div>
      <p className="font-caveat text-accent-400 m-0 w-fit rotate-2 text-[24px] font-bold">
        {week.streak > 0 ? `${week.streak}-day streak!` : 'Start a streak today!'}
      </p>
      <div className="min-h-4 flex-1" />
      <ol aria-label="Study time per day" className="m-0 flex h-[150px] list-none items-end gap-2.5 p-0">
        {week.days.map((day, i) => {
          const today = i === week.days.length - 1;
          return (
            // Past days show their time and fill dark blue on hover (or keyboard focus); today always does.
            <li
              key={day.day}
              tabIndex={today ? undefined : 0}
              className="group focus-visible:ring-brand-700/40 flex h-full min-w-0 flex-1 cursor-default flex-col items-center justify-end gap-2 rounded-[8px] outline-none focus-visible:ring-2"
              aria-label={`${dayLabel(day.day, today)}: ${formatMinutes(day.minutes)}`}
            >
              <span
                aria-hidden
                className={cx(
                  'text-brand-700 text-[11px] font-semibold whitespace-nowrap transition-opacity',
                  !today && 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100',
                )}
              >
                {formatMinutes(day.minutes)}
              </span>
              <span
                aria-hidden
                className={cx(
                  'w-[30px] max-w-full shrink-0 rounded-[8px] transition-colors',
                  today
                    ? 'bg-brand-700'
                    : 'bg-spotlight-track group-hover:bg-brand-700 group-focus-visible:bg-brand-700',
                )}
                style={{ height: 8 + Math.round((day.minutes / max) * 92) }}
              />
              <span
                aria-hidden
                className={cx(
                  'text-[11.5px] whitespace-nowrap',
                  today
                    ? 'font-semibold text-neutral-900'
                    : 'text-spotlight-caption group-hover:text-neutral-900 group-focus-visible:text-neutral-900',
                )}
              >
                {dayLabel(day.day, today)}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="h-4" />
      <p className="bg-advantage-chip-warm text-spotlight-text m-0 flex items-center gap-2.5 rounded-[12px] px-3 py-2.5 text-[12.5px] leading-[19px]">
        {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
        <img src={`${ASSETS}/icon-streak.svg`} alt="" aria-hidden width={18} height={18} className="shrink-0" />
        {left > 0 ? (
          <span>
            Study <span className="text-accent-400 font-semibold">{left} min today</span> to keep your streak going.
          </span>
        ) : (
          <span>
            <span className="text-accent-400 font-semibold">{formatMinutes(week.todayMinutes)} today</span> — your
            streak is safe. Nice work!
          </span>
        )}
      </p>
    </section>
  );
}

/**
 * Needs attention (Figma Needs attention): the chapters with the lowest accuracy this week. md+: a card with up to
 * three columns; phones (M · 14.2 swipe row): the chapter cards scroll sideways, with page dots under them.
 */
function AttentionCard({ chapters, phone = false }: { chapters: WeakChapter[]; phone?: boolean }) {
  const exam = useExam();
  const row = useRef<HTMLUListElement>(null);
  const [page, setPage] = useState(0);

  // The dot of the card nearest the row's left edge.
  const onScroll = () => {
    const list = row.current;
    const first = list?.firstElementChild as HTMLElement | null;
    if (!list || !first) return;
    setPage(Math.min(chapters.length - 1, Math.round(list.scrollLeft / (first.offsetWidth + 12))));
  };

  return (
    <section
      aria-labelledby="progress-attention"
      className={cx('flex w-full min-w-0 flex-col gap-3.5 py-5', !phone && cx(card, 'px-[22px]'))}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="progress-attention" className="m-0 text-[15px] font-semibold text-neutral-900">
          Needs attention
        </h2>
        <p className="text-spotlight-caption m-0 text-[12px] font-medium">Lowest accuracy this week</p>
      </div>
      {chapters.length ? (
        <>
          <ul
            ref={phone ? row : undefined}
            onScroll={phone ? onScroll : undefined}
            className={cx(
              'm-0 list-none p-0',
              phone
                ? '-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1'
                : 'grid grid-cols-1 gap-3 md:grid-cols-3',
            )}
          >
            {chapters.map((chapter, i) => (
              <li
                key={chapter.moduleId}
                className={cx(
                  'border-spotlight-tile flex min-w-0 flex-col gap-2.5 rounded-[16px] border p-4',
                  phone ? 'bg-surface w-[276px] shrink-0 snap-start' : 'bg-neutral-50',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="bg-spotlight-track text-brand-700 rounded-[7px] px-2 py-[3px] text-[13px] font-semibold">
                    {titleCase(chapter.subjectName)}
                  </span>
                  <span
                    className={cx(
                      'flex h-[26px] items-center rounded-full px-2.5 text-[10px] font-semibold whitespace-nowrap',
                      chapter.severity === 'low_accuracy'
                        ? 'bg-advantage-alert-soft text-spotlight-wrong'
                        : 'bg-advantage-book-line text-accent-400',
                    )}
                  >
                    {chapter.severity === 'low_accuracy' ? 'Low accuracy' : 'Needs practice'}
                  </span>
                </div>
                <p className="m-0 truncate text-[16px] font-semibold text-neutral-900">{chapter.chapterTitle}</p>
                <div className="border-brand-175 flex items-center justify-between gap-3 border-t border-dashed pt-4">
                  <p className="m-0 flex flex-col">
                    <span className="text-spotlight-body text-[28px] leading-9 font-bold tracking-[-1px]">
                      {chapter.accuracy}%
                    </span>
                    <span className="text-spotlight-muted text-[12px] leading-[18px]">accuracy this week</span>
                  </p>
                  <Link
                    href={routes.chapterNotes(exam.slug, chapter.courseId, chapter.moduleId)}
                    aria-label={`Revise ${chapter.chapterTitle}`}
                    className={cx(
                      'flex h-11 shrink-0 items-center gap-2 rounded-[14px] pr-4 pl-[18px] text-[14px] font-semibold',
                      i === 0
                        ? 'bg-brand-700 text-on-brand hover:bg-brand-800'
                        : 'border-spotlight-tile hover:bg-neutral-0 border text-neutral-900',
                    )}
                  >
                    Revise
                    {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
                    <img
                      src={`${ASSETS}/${i === 0 ? 'icon-arrow-light' : 'icon-arrow-dark'}.svg`}
                      alt=""
                      aria-hidden
                      width={16}
                      height={16}
                    />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
          {phone && chapters.length > 1 && (
            <div aria-hidden className="flex justify-center gap-1.5">
              {chapters.map((chapter, i) => (
                <span
                  key={chapter.moduleId}
                  className={cx(
                    'h-1.5 rounded-[3px] transition-all',
                    i === page ? 'bg-brand-700 w-[18px]' : 'bg-spotlight-track w-1.5',
                  )}
                />
              ))}
            </div>
          )}
        </>
      ) : (
        <p className="text-spotlight-muted m-0 py-4 text-center text-[14px]">
          Nothing needs attention this week. Keep it up!
        </p>
      )}
    </section>
  );
}

/** Figma 14.1 (phones: M · 14.1): nothing yet. */
function NothingYet({ href }: { href: string }) {
  return (
    <section
      aria-labelledby="progress-empty"
      className={cx(
        card,
        'flex w-full flex-col items-center justify-center rounded-[24px] px-5 py-7 md:min-h-[420px] md:px-6 md:pt-6 md:pb-[23px] lg:min-h-[581px]',
      )}
    >
      <div className="flex flex-col items-center gap-3.5">
        <div aria-hidden className="relative h-[180px] w-[280px] overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element -- static illustration */}
          <img
            src={`${ASSETS}/empty-shadow.svg`}
            alt=""
            width={246}
            height={24}
            className="absolute top-[146px] left-[18px]"
          />
          {/* eslint-disable-next-line @next/next/no-img-element -- static illustration */}
          <img
            src={`${ASSETS}/empty-books.svg`}
            alt=""
            width={240}
            height={136}
            className="absolute top-[18px] left-[28px]"
          />
          <span className="font-caveat text-brand-700 absolute top-[20px] left-[213px] rotate-[-10deg] text-[32px] font-bold">
            ?
          </span>
        </div>
        <div className="flex flex-col items-center gap-5">
          <div className="flex flex-col items-center">
            <h2
              id="progress-empty"
              className="font-caveat text-brand-700 relative z-[2] m-0 -mb-1 text-[40px] leading-[48px] font-bold"
            >
              Nothing to show yet
            </h2>
            {/* eslint-disable-next-line @next/next/no-img-element -- static doodle */}
            <img src={`${ASSETS}/empty-underline.svg`} alt="" aria-hidden width={150} height={14} />
          </div>
          <p className="text-spotlight-muted m-0 max-w-[300px] text-center text-[15px] leading-6 md:max-w-[420px]">
            Start your first chapter. Your subjects, study time and chapters to revise will show up here.
          </p>
        </div>
        <Link
          href={href}
          className="bg-brand-700 text-on-brand hover:bg-brand-800 flex h-11 items-center gap-2 rounded-[14px] pr-4 pl-[18px] text-[14px] font-semibold"
        >
          Start your first chapter
          {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
          <img src={`${ASSETS}/icon-arrow-light.svg`} alt="" aria-hidden width={16} height={16} />
        </Link>
      </div>
    </section>
  );
}
