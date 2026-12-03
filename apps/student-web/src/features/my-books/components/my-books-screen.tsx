'use client';

import { Alert, cx, Skeleton } from '@prepzy/design-system';
import { useQuery } from '@tanstack/react-query';
import { BookOpen } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { usePickedClass } from '@/features/exam-engine';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import { userMessage } from '@/shared/lib/errors';
import {
  basedOn,
  myBooksApi,
  myBooksKey,
  type ContinueChapter,
  type Library,
  type LibraryBook,
  type LibrarySubject,
} from '../api';
import { ContinueCards, Cover, Tags } from './continue-swipe';
import { ASSETS, masked, plural, SubjectIcon } from './kit';

// Prepzy Advantage "My Books" (Figma 03.1–03.3): subject rail + the selected subject's "notebook page".

export { myBooksKey };

export function MyBooksScreen() {
  const exam = useExam();
  const router = useRouter();
  const params = useSearchParams();
  const { classId, classPending } = usePickedClass();
  const library = useQuery({
    queryKey: [...myBooksKey(exam), classId],
    queryFn: () => myBooksApi.library(exam, classId),
    enabled: !classPending,
    staleTime: 5 * 60_000,
  });

  if (library.isPending) {
    return (
      <div aria-label="Loading your books" className="flex w-full flex-col gap-6 lg:flex-row">
        <Skeleton className="h-[320px] w-full rounded-[24px] lg:w-[320px]" />
        <Skeleton className="h-[520px] w-full flex-1 rounded-[24px]" />
      </div>
    );
  }
  if (library.isError)
    return <Alert tone="danger">{userMessage(library.error, "Couldn't load your books. Please try again.")}</Alert>;

  const data = library.data;
  const selected = data.subjects.find((subject) => subject.id === params.get('subject')) ?? data.subjects[0] ?? null;
  const select = (subject: LibrarySubject) => router.replace(routes.myBooks(exam.slug, subject.id), { scroll: false });

  return (
    <div className="flex w-full flex-col gap-4 md:gap-6 lg:flex-row lg:items-stretch">
      <SubjectRail library={data} selected={selected} onSelect={select} />
      <SubjectPills library={data} selected={selected} onSelect={select} />
      <NotebookPage subject={selected} classLabel={data.className} />
    </div>
  );
}

/** "Your study library · Class 11 · 12 books" (the ruled lines only from md, as in the phone design). */
function LibraryBanner({ library }: { library: Library }) {
  return (
    <div className="border-advantage-library-line bg-accent-50 relative flex flex-col gap-0.5 overflow-hidden rounded-[16px] border py-3.5 pr-3.5 pl-4 md:pl-9">
      {[12, 34, 56].map((top) => (
        <span
          key={top}
          aria-hidden
          className="bg-advantage-library-rule absolute left-0 hidden h-px w-full md:block"
          style={{ top }}
        />
      ))}
      <span
        aria-hidden
        className="bg-advantage-library-rule absolute top-0 bottom-0 left-[22px] hidden w-[1.5px] md:block"
      />
      <p className="text-brand-700 relative m-0 text-[15px] leading-[22px] font-bold">Your study library</p>
      <p className="text-spotlight-muted relative m-0 text-[12px] leading-[18px]">
        {[library.className, plural(library.bookCount, 'book')].filter(Boolean).join(' · ')}
      </p>
    </div>
  );
}

/** The subject has chapters the student opened (Figma M · 03.2 "returning"), else it's M · 03.1. */
const isReturning = (subject: LibrarySubject | null) => !!subject && subject.continue.length > 0;

/**
 * Phones (Figma Web + Responsive M · 03.1 / 03.2): the subjects as a row of pills, under the "My books" title on a
 * first visit or under the library banner once the student has opened a chapter.
 */
function SubjectPills({
  library,
  selected,
  onSelect,
}: {
  library: Library;
  selected: LibrarySubject | null;
  onSelect: (subject: LibrarySubject) => void;
}) {
  return (
    <div className={cx('flex w-full flex-col gap-4 md:hidden', !isReturning(selected) && 'pt-1')}>
      {isReturning(selected) ? (
        <LibraryBanner library={library} />
      ) : (
        <div className="flex flex-col gap-0.5">
          <h1 className="m-0 text-[24px] leading-8 font-bold text-neutral-900">My books</h1>
          <p className="text-advantage-meta m-0 text-[13px] leading-[18px]">
            {[library.className, `${plural(library.bookCount, 'book')} in your library`].filter(Boolean).join(' · ')}
          </p>
        </div>
      )}
      {library.subjects.length > 0 && (
        <div role="group" aria-label="Your subjects" className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
          {library.subjects.map((subject) => {
            const active = subject.id === selected?.id;
            return (
              <button
                key={subject.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelect(subject)}
                className={cx(
                  'h-11 shrink-0 rounded-full border px-[18px] text-[13.5px] leading-5 font-semibold whitespace-nowrap transition-colors',
                  active
                    ? 'border-brand-700 bg-brand-700 text-on-brand'
                    : 'border-spotlight-track bg-surface text-neutral-900',
                )}
              >
                {subject.name}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SubjectRail({
  library,
  selected,
  onSelect,
}: {
  library: Library;
  selected: LibrarySubject | null;
  onSelect: (subject: LibrarySubject) => void;
}) {
  return (
    <aside
      aria-label="Your subjects"
      className="border-spotlight-tile bg-surface hidden w-full shrink-0 flex-col gap-5 rounded-[24px] border px-3 py-4 md:flex lg:w-[320px]"
    >
      <LibraryBanner library={library} />

      <div className="flex w-full flex-col gap-4">
        <p className="text-spotlight-text m-0 text-[11px] leading-4 font-semibold tracking-[0.6px]">YOUR SUBJECTS</p>
        <ul className="m-0 flex w-full list-none flex-col gap-[13px] p-0">
          {library.subjects.map((subject) => {
            const active = subject.id === selected?.id;
            return (
              <li key={subject.id}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelect(subject)}
                  className={cx(
                    'flex w-full items-center gap-3 rounded-[14px] border-[1.5px] text-left',
                    active
                      ? 'border-spotlight-tile bg-neutral-50 p-[10.5px]'
                      : 'border-transparent px-[8.5px] py-[5.5px] hover:bg-neutral-50',
                  )}
                >
                  <span
                    className={cx(
                      'flex size-[42px] shrink-0 items-center justify-center rounded-[12px]',
                      active ? 'bg-brand-700 text-on-brand' : 'bg-spotlight-tile text-brand-700',
                    )}
                  >
                    <SubjectIcon name={subject.name} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span
                      className={cx(
                        'truncate text-[15px] leading-5 font-semibold',
                        active ? 'text-brand-700' : 'text-neutral-900',
                      )}
                    >
                      {subject.name}
                    </span>
                    <span className="text-spotlight-text text-[12px] leading-4">
                      {plural(subject.books.length, 'book')}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}

function NotebookPage({ subject, classLabel }: { subject: LibrarySubject | null; classLabel: string }) {
  const returning = isReturning(subject);
  return (
    <section
      aria-label={subject ? `${subject.name} books` : 'Your books'}
      className={cx(
        'md:border-spotlight-tile md:bg-surface relative flex min-w-0 flex-1 flex-col md:mx-0 md:gap-[26px] md:rounded-[24px] md:border md:bg-[repeating-linear-gradient(to_bottom,transparent_0_35px,var(--color-spotlight-tile)_35px_36px)] md:p-8 lg:min-h-[887px]',
        returning ? 'bg-surface -mx-4 gap-6 rounded-t-[24px] px-4 pt-5 pb-6' : 'gap-3 pt-2',
      )}
    >
      {!subject ? (
        <p className="text-spotlight-body relative m-0 text-[15px] leading-6">
          Your books will appear here once your plan&apos;s reference books are added.
        </p>
      ) : (
        <>
          <div className={cx('relative gap-3 md:flex md:items-start', returning ? 'flex items-center' : 'hidden')}>
            {/* Phones (Figma M · 03.2): the subject's icon tile beside its name. */}
            <span className="bg-brand-700 text-on-brand flex size-12 shrink-0 items-center justify-center rounded-[14px] md:hidden">
              <SubjectIcon name={subject.name} />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5 md:gap-2">
              <h1 className="m-0 text-[24px] leading-[30px] font-bold text-neutral-900 md:text-[36px] md:leading-[44px]">
                {subject.name}
              </h1>
              <p className="text-spotlight-body m-0 text-[13px] leading-5 md:text-[14px]">
                <strong className="text-brand-700 font-bold">{plural(subject.books.length, 'book')}</strong> · pick any
                one to start
              </p>
            </div>
          </div>
          <p
            aria-hidden
            className="font-caveat text-accent-400 absolute top-10 right-[26px] m-0 hidden rotate-[-4deg] text-[26px] leading-[30px] font-bold whitespace-nowrap md:block"
          >
            your {subject.name} notebook
          </p>
          <span
            aria-hidden
            className="relative hidden h-[2px] w-full bg-[url(/illustrations/prepzy-advantage/notebook-rule.svg)] bg-[length:862px_2px] bg-repeat-x md:block"
          />
          {returning && (
            <>
              {/* Phones (Figma M · 03.2): the dashboard's swipe cards; md+: the featured card and rows. */}
              <section aria-labelledby="books-continue-phone" className="flex flex-col gap-3 md:hidden">
                <h2 id="books-continue-phone" className="m-0 text-[18px] leading-7 font-semibold text-neutral-900">
                  Continue learning
                </h2>
                <ContinueCards
                  cards={subject.continue.map((chapter) => ({ ...chapter, subject: subject.name }))}
                  classLabel={classLabel}
                />
              </section>
              <div className="hidden md:block">
                <ContinueLearning chapters={subject.continue} subject={subject.name} classLabel={classLabel} />
              </div>
            </>
          )}
          <div className="relative flex flex-col gap-3">
            {/* Phones: "All Physics books" for a returning student (M · 03.2), "Physics books · 6 books" (M · 03.1). */}
            {returning ? (
              <h2 className="m-0 text-[18px] leading-7 font-semibold text-neutral-900 md:hidden">
                All {subject.name} books
              </h2>
            ) : (
              <div className="flex h-[52px] items-center justify-between gap-3 md:hidden">
                <h2 className="m-0 text-[17px] leading-6 font-semibold text-neutral-900">{subject.name} books</h2>
                <span className="text-advantage-meta text-[13px] leading-5 font-medium">
                  {plural(subject.books.length, 'book')}
                </span>
              </div>
            )}
            <ul className="m-0 grid w-full list-none grid-cols-2 gap-3 p-0 md:gap-6 xl:grid-cols-3">
              {subject.books.map((book) => (
                <BookCard key={book.courseId} book={book} />
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}

const ARROW = `${ASSETS}/arrow-right.svg`;

/**
 * Figma 03.2 / 03.3 — the subject's recently opened chapters: one is a wide card; two or three are a featured card
 * (the latest) with the others as rows beside it. Each opens its book's chapters with that chapter expanded.
 */
function ContinueLearning({
  chapters,
  subject,
  classLabel,
}: {
  chapters: ContinueChapter[];
  subject: string;
  classLabel: string;
}) {
  const exam = useExam();
  const [latest, ...more] = chapters;
  if (!latest) return null;
  const href = (chapter: ContinueChapter) => routes.myBook(exam.slug, chapter.courseId, chapter.moduleId);
  const button =
    'bg-spotlight-tile border-spotlight-track text-brand-700 hover:bg-spotlight-track flex shrink-0 items-center justify-center border transition-colors';
  return (
    <section aria-labelledby="continue-learning" className="relative flex w-full flex-col gap-3">
      <h2 id="continue-learning" className="m-0 text-[18px] leading-7 font-semibold text-neutral-900">
        Continue learning
      </h2>
      {more.length === 0 ? (
        <div className="border-spotlight-tile bg-surface flex w-full flex-wrap items-center gap-5 rounded-[22px] border p-3.5 sm:flex-nowrap">
          <Cover src={latest.image} className="h-[100px] w-[81px] rounded-[16px]" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p className="text-spotlight-caption m-0 text-[12px] leading-[18px]">Last opened</p>
            <h3 className="m-0 truncate text-[22px] leading-[30px] font-semibold text-neutral-900">
              {latest.chapterTitle}
            </h3>
            <Tags subject={subject} classLabel={classLabel} />
          </div>
          <Link
            href={href(latest)}
            className={cx(
              button,
              'h-12 w-full gap-2 rounded-[14px] px-4 text-[15px] leading-[22px] font-semibold sm:w-auto',
            )}
          >
            Continue Learning
            <span aria-hidden className="block size-[18px] bg-current" style={masked(ARROW)} />
          </Link>
        </div>
      ) : (
        <div className="flex w-full flex-col gap-4 lg:flex-row">
          {/* Phones (Figma M · 03.3): cover beside the text, the button across the card; lg: the button under the text. */}
          <div className="border-spotlight-tile bg-surface grid min-w-0 flex-1 grid-cols-[88px_1fr] gap-x-4 gap-y-3 rounded-[22px] border p-3.5 lg:h-[240px] lg:grid-cols-[150px_1fr] lg:grid-rows-[1fr_auto] lg:gap-x-5 lg:gap-y-0">
            <Cover
              src={latest.image}
              className="h-[112px] w-[88px] rounded-[14px] lg:row-span-2 lg:h-full lg:w-[150px] lg:rounded-[16px]"
            />
            <div className="flex min-w-0 flex-col pt-1.5 pr-1">
              <p className="text-spotlight-caption m-0 text-[12px] leading-[18px]">Last opened</p>
              <span className="mt-2.5">
                <Tags subject={subject} classLabel={classLabel} />
              </span>
              <h3 className="m-0 mt-2.5 line-clamp-2 text-[20px] leading-[28px] font-semibold text-neutral-900 lg:text-[22px] lg:leading-[30px]">
                {latest.chapterTitle}
              </h3>
            </div>
            <Link
              href={href(latest)}
              className={cx(
                button,
                'col-span-2 h-12 w-full gap-2 rounded-[14px] px-4 text-[15px] leading-[22px] font-semibold lg:col-span-1 lg:col-start-2 lg:mb-0.5',
              )}
            >
              Continue Learning
              <span aria-hidden className="block size-[18px] bg-current" style={masked(ARROW)} />
            </Link>
          </div>
          <p className="text-spotlight-text m-0 text-[13px] font-medium lg:hidden">More books in progress</p>
          <ul className="-mx-4 -mt-2 flex list-none gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:mt-0 lg:h-[240px] lg:w-[327px] lg:shrink-0 lg:flex-col lg:gap-4 lg:overflow-visible lg:px-0 lg:pb-0">
            {more.map((chapter) => (
              <li
                key={chapter.moduleId}
                className="border-spotlight-tile bg-surface flex min-h-0 w-[300px] shrink-0 items-center gap-3.5 rounded-[18px] border p-3 lg:w-auto lg:flex-1"
              >
                <Cover src={chapter.image} className="h-[88px] w-[66px] rounded-[12px]" />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <Tags subject={subject} classLabel={classLabel} />
                  <h3 className="m-0 line-clamp-2 text-[15px] leading-[21px] font-semibold text-neutral-900">
                    {chapter.chapterTitle}
                  </h3>
                </div>
                <Link
                  href={href(chapter)}
                  aria-label={`Continue ${chapter.chapterTitle}`}
                  className={cx(button, 'size-11 rounded-[12px]')}
                >
                  <span aria-hidden className="block size-[18px] bg-current" style={masked(ARROW)} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function BookCard({ book }: { book: LibraryBook }) {
  const exam = useExam();
  return (
    <li className="border-advantage-book-line bg-surface flex min-w-0 flex-col gap-2.5 rounded-[18px] border px-2.5 pt-2.5 pb-3 drop-shadow-[0_14px_12px_rgba(61,51,140,0.18)] md:gap-3 md:p-3">
      <div className="bg-spotlight-panel flex h-[113px] w-full items-center justify-center overflow-hidden rounded-[14px] md:h-[180px]">
        {book.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- book cover from the CMS (any host / size)
          <img src={book.image} alt="" className="size-full object-cover object-top" />
        ) : (
          <BookOpen aria-hidden size={32} className="text-brand-700" />
        )}
      </div>
      <div className="flex w-full flex-col gap-0.5 md:gap-1">
        <h2 className="text-advantage-book-title m-0 line-clamp-3 text-[14.5px] leading-5 font-semibold md:line-clamp-2 md:text-[20px] md:leading-[26px]">
          {basedOn(book.title)}
        </h2>
        {book.author && (
          <p className="text-spotlight-text m-0 truncate text-[12px] leading-5 font-medium md:text-[14px]">
            {book.author}
          </p>
        )}
      </div>
      <div className="border-brand-175 text-spotlight-muted flex flex-wrap items-center gap-x-2 border-t-[1.5px] border-dashed pt-2 text-[11px] leading-4 md:text-[12px]">
        <span>{plural(book.chapterCount, 'chapter')}</span>
        {/* eslint-disable-next-line @next/next/no-img-element -- static separator dot */}
        <img src={`${ASSETS}/dot.svg`} alt="" aria-hidden width={4} height={4} className="size-1" />
        <span>{plural(book.topicCount, 'topic')}</span>
      </div>
      {/* The book's chapters (Figma 04). Filled on hover, as the middle card of Figma 03.1. */}
      <Link
        href={routes.myBook(exam.slug, book.courseId)}
        className="border-brand-700 bg-surface text-brand-700 hover:bg-brand-700 hover:text-on-brand mt-auto flex h-11 w-full items-center justify-center gap-2 rounded-[12px] border-[1.5px] px-2 text-[13px] leading-5 font-semibold transition-colors md:text-[14px]"
      >
        Start reading
        <span aria-hidden className="block size-4 shrink-0 bg-current" style={masked(`${ASSETS}/arrow-right.svg`)} />
      </Link>
    </li>
  );
}
