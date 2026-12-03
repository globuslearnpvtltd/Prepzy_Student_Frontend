'use client';

import { cx } from '@prepzy/design-system';
import { useQuery } from '@tanstack/react-query';
import { BookOpen } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { usePickedClass } from '@/features/exam-engine';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import { myBooksApi, myBooksKey, type ContinueChapter } from '../api';
import { ASSETS, masked } from './kit';

// Prepzy Advantage dashboard · returning student (Figma Web + Responsive M · 02.1 / 02.2 Variant B): the chapters they
// opened most recently, newest first, as equal cards in a sideways row (page dots under it on phones). Hidden until
// they've opened one. Uses My Books' library (same query, so the two pages share it).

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

/** A book cover (or the book icon without one). */
export function Cover({ src, className }: { src: string | null; className: string }) {
  return (
    <span className={cx('bg-spotlight-panel flex shrink-0 items-center justify-center overflow-hidden', className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- book cover from the CMS (any host / size)
        <img src={src} alt="" className="size-full object-cover object-top" />
      ) : (
        <BookOpen aria-hidden size={28} className="text-brand-700" />
      )}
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

  return (
    <section aria-labelledby="dashboard-continue" className="flex w-full flex-col gap-3">
      <h2 id="dashboard-continue" className="m-0 text-[18px] leading-7 font-semibold text-neutral-900">
        Continue learning
      </h2>
      <ContinueCards cards={cards} classLabel={library.data?.className ?? ''} />
    </section>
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
                  {card.chapterTitle}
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
