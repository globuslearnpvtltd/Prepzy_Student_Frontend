'use client';

import { cx } from '@prepzy/design-system';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { usePickedClass } from '@/features/exam-engine';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import { basedOn, myBooksApi, myBooksKey, type ContinueChapter } from '../api';
import { BookImage } from './book-image';
import { ASSETS, masked } from './kit';

// Prepzy Advantage dashboard · returning student: the books they used most recently (one card per book, titled
// "Based on <book>"), newest first. Phones (Figma
// Web + Responsive M · 02.1 / 02.2 Variant B): equal cards in a sideways row with page dots; md+: the featured layout
// (ContinueFeatured, shared with My Books). Hidden until they've opened one. Uses My Books' library (same query, so the
// two pages share it).

/** Subject + class chips on a continue card. */
export function Tags({ subject, classLabel }: { subject: string; classLabel: string }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      <span className="bg-spotlight-tile text-brand-700 flex h-6 items-center rounded-[6px] px-2 text-[12px] leading-[18px] font-semibold">
        {subject}
      </span>
      {classLabel && (
        <span className="bg-advantage-tag text-spotlight-muted flex h-6 items-center rounded-[6px] px-2 text-[12px] leading-[18px] font-semibold">
          {classLabel}
        </span>
      )}
    </span>
  );
}

/** A book cover (or the default book image without one). */
export function Cover({ src, className }: { src: string | null; className: string }) {
  return (
    <span className={cx('bg-spotlight-panel flex shrink-0 items-center justify-center overflow-hidden', className)}>
      <BookImage src={src} className="size-full object-cover object-top" />
    </span>
  );
}

/** Cards in the row. */
const MAX_CARDS = 5;

/** A recently opened chapter with its subject's name (for its tag). */
export interface ContinueCard extends ContinueChapter {
  subject: string;
}

export function ContinueLearningRow() {
  const exam = useExam();
  const { classId, classPending } = usePickedClass();
  const library = useQuery({
    queryKey: [...myBooksKey(exam), classId],
    queryFn: () => myBooksApi.library(exam, classId),
    enabled: !classPending,
    staleTime: 5 * 60_000,
  });
  const cards: ContinueCard[] = (library.data?.subjects ?? [])
    .flatMap((subject) => subject.continue.map((chapter) => ({ ...chapter, subject: subject.name })))
    .sort((a, b) => (b.openedAt ?? '').localeCompare(a.openedAt ?? ''))
    .slice(0, MAX_CARDS);
  if (!cards.length) return null;
  const classLabel = library.data?.className ?? '';

  return (
    <section aria-labelledby="dashboard-continue" className="flex w-full flex-col gap-3">
      <h2 id="dashboard-continue" className="m-0 text-[18px] leading-7 font-semibold text-neutral-900">
        Continue learning
      </h2>
      {/* Phones: swipe cards (Variant B). md+: the latest big, the next ones stacked beside it (as My Books 03.3). */}
      <div className="md:hidden">
        <ContinueCards cards={cards} classLabel={classLabel} />
      </div>
      <div className="hidden md:block">
        <ContinueFeatured cards={cards.slice(0, FEATURED_CARDS)} classLabel={classLabel} />
      </div>
    </section>
  );
}

/** The featured layout: the latest chapter plus the two rows beside it. */
const FEATURED_CARDS = 3;

const ARROW = `${ASSETS}/arrow-right.svg`;
const BUTTON =
  'bg-spotlight-tile border-spotlight-track text-brand-700 hover:bg-spotlight-track flex shrink-0 items-center justify-center border transition-colors';

/**
 * Recently opened chapters, newest first (Figma 03.2 / 03.3, also the dashboard on md+): one is a wide card; two or
 * more are a featured card (the latest) with the others as rows beside it, two equal rows whatever their number, so
 * two chapters look like three. Side by side once the cards' own box is 640px wide (a container query: the dashboard's
 * column is narrower than My Books' page at the same screen size); narrower, the rows scroll sideways under it.
 */
export function ContinueFeatured({ cards, classLabel }: { cards: ContinueCard[]; classLabel: string }) {
  const exam = useExam();
  const [latest, ...more] = cards;
  if (!latest) return null;
  const href = (card: ContinueCard) => routes.myBook(exam.slug, card.courseId, card.moduleId);

  if (more.length === 0) {
    return (
      <div className="border-spotlight-tile bg-surface flex w-full flex-wrap items-center gap-5 rounded-[22px] border p-3.5 sm:flex-nowrap">
        <Cover src={latest.image} className="h-[100px] w-[81px] rounded-[16px]" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="text-spotlight-caption m-0 text-[12px] leading-[18px]">Last opened</p>
          <h3 className="m-0 truncate text-[22px] leading-[30px] font-semibold text-neutral-900">
            {basedOn(latest.bookTitle)}
          </h3>
          <Tags subject={latest.subject} classLabel={classLabel} />
        </div>
        <Link
          href={href(latest)}
          className={cx(
            BUTTON,
            'h-12 w-full gap-2 rounded-[14px] px-4 text-[15px] leading-[22px] font-semibold sm:w-auto',
          )}
        >
          Continue Learning
          <span aria-hidden className="block size-[18px] bg-current" style={masked(ARROW)} />
        </Link>
      </div>
    );
  }

  return (
    <div className="@container w-full">
      <div className="flex w-full flex-col gap-4 @min-[640px]:flex-row">
        {/* Narrow (Figma M · 03.3): cover beside the text, the button across the card; wide: the button under the text. */}
        <div className="border-spotlight-tile bg-surface grid min-w-0 flex-1 grid-cols-[88px_1fr] gap-x-4 gap-y-3 rounded-[22px] border p-3.5 @min-[640px]:h-[240px] @min-[640px]:grid-cols-[120px_1fr] @min-[640px]:grid-rows-[1fr_auto] @min-[640px]:gap-x-5 @min-[640px]:gap-y-0 @min-[800px]:grid-cols-[150px_1fr]">
          <Cover
            src={latest.image}
            className="h-[112px] w-[88px] rounded-[14px] @min-[640px]:row-span-2 @min-[640px]:h-full @min-[640px]:w-full @min-[640px]:rounded-[16px]"
          />
          <div className="flex min-w-0 flex-col pt-1.5 pr-1">
            <p className="text-spotlight-caption m-0 text-[12px] leading-[18px]">Last opened</p>
            <span className="mt-2.5">
              <Tags subject={latest.subject} classLabel={classLabel} />
            </span>
            <h3 className="m-0 mt-2.5 line-clamp-2 text-[20px] leading-[28px] font-semibold text-neutral-900 @min-[640px]:text-[22px] @min-[640px]:leading-[30px]">
              {basedOn(latest.bookTitle)}
            </h3>
          </div>
          <Link
            href={href(latest)}
            className={cx(
              BUTTON,
              'col-span-2 h-12 w-full gap-2 rounded-[14px] px-4 text-[15px] leading-[22px] font-semibold @min-[640px]:col-span-1 @min-[640px]:col-start-2 @min-[640px]:mb-0.5',
            )}
          >
            Continue Learning
            <span aria-hidden className="block size-[18px] bg-current" style={masked(ARROW)} />
          </Link>
        </div>
        <p className="text-spotlight-text m-0 text-[13px] font-medium @min-[640px]:hidden">More books in progress</p>
        <ul className="-mx-4 -mt-2 flex list-none gap-3 overflow-x-auto px-4 pb-1 @min-[640px]:mx-0 @min-[640px]:mt-0 @min-[640px]:grid @min-[640px]:h-[240px] @min-[640px]:w-[min(327px,42%)] @min-[640px]:shrink-0 @min-[640px]:grid-rows-2 @min-[640px]:gap-4 @min-[640px]:overflow-visible @min-[640px]:px-0 @min-[640px]:pb-0">
          {more.map((card) => (
            <li
              key={card.moduleId}
              className="border-spotlight-tile bg-surface flex min-h-0 w-[300px] shrink-0 items-center gap-3.5 rounded-[18px] border p-3 @min-[640px]:w-auto"
            >
              <Cover src={card.image} className="h-[88px] w-[66px] rounded-[12px]" />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <Tags subject={card.subject} classLabel={classLabel} />
                <h3 className="m-0 line-clamp-2 text-[15px] leading-[21px] font-semibold text-neutral-900">
                  {basedOn(card.bookTitle)}
                </h3>
              </div>
              <Link
                href={href(card)}
                aria-label={`Continue ${basedOn(card.bookTitle)}`}
                className={cx(BUTTON, 'size-11 rounded-[12px]')}
              >
                <span aria-hidden className="block size-[18px] bg-current" style={masked(ARROW)} />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * The swipe cards themselves (Figma Web + Responsive M · 02.2b, and My Books M · 03.2): equal cards in a sideways row,
 * "Last opened" on the first, page dots under the row on phones.
 */
export function ContinueCards({ cards, classLabel }: { cards: ContinueCard[]; classLabel: string }) {
  const exam = useExam();
  const row = useRef<HTMLUListElement>(null);
  const [page, setPage] = useState(0);

  // The dot of the card nearest the row's left edge.
  const onScroll = () => {
    const list = row.current;
    const first = list?.firstElementChild as HTMLElement | null;
    if (!list || !first) return;
    setPage(Math.min(cards.length - 1, Math.round(list.scrollLeft / (first.offsetWidth + 12))));
  };

  return (
    <>
      <ul
        ref={row}
        onScroll={onScroll}
        className="-mx-4 flex snap-x snap-mandatory list-none gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0"
      >
        {cards.map((card, i) => (
          <li
            key={card.moduleId}
            className="border-spotlight-tile bg-surface flex w-[300px] shrink-0 snap-start flex-col gap-4 rounded-[22px] border p-3.5 sm:w-[340px]"
          >
            <div className="flex min-w-0 gap-4">
              <Cover src={card.image} className="h-[100px] w-[72px] rounded-[12px]" />
              <div className="flex min-w-0 flex-1 flex-col gap-2 pt-1">
                {i === 0 && <p className="text-spotlight-caption m-0 text-[12px] leading-[18px]">Last opened</p>}
                <Tags subject={card.subject} classLabel={classLabel} />
                <h3 className="m-0 line-clamp-2 text-[18px] leading-6 font-semibold text-neutral-900">
                  {basedOn(card.bookTitle)}
                </h3>
              </div>
            </div>
            <Link
              href={routes.myBook(exam.slug, card.courseId, card.moduleId)}
              className="bg-spotlight-tile border-spotlight-track text-brand-700 hover:bg-spotlight-track mt-auto flex h-12 w-full items-center justify-center gap-2 rounded-[14px] border text-[15px] leading-[22px] font-semibold transition-colors"
            >
              Continue Learning
              <span aria-hidden className="block size-[18px] bg-current" style={masked(`${ASSETS}/arrow-right.svg`)} />
            </Link>
          </li>
        ))}
      </ul>
      {cards.length > 1 && (
        <div aria-hidden className="flex justify-center gap-1.5 sm:hidden">
          {cards.map((card, i) => (
            <span
              key={card.moduleId}
              className={cx(
                'h-1.5 rounded-full transition-all',
                i === page ? 'bg-brand-700 w-[18px]' : 'bg-spotlight-track w-1.5',
              )}
            />
          ))}
        </div>
      )}
    </>
  );
}
