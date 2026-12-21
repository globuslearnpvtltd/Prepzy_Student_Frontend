'use client';

import { Skeleton, cx } from '@prepzy/design-system';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { useActivePlan, useCurrentUser } from '@/features/auth';
import { usePickedClass } from '@/features/exam-engine';
import { displayName } from '@/features/my-books';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import { GoalSheet } from '@/shared/layout/goal-switcher';
import { boardSubjectArt } from '@/shared/ui/subject-art';
import { dashboardApi, type SubjectOverview } from './api';
import { useHistoryBack } from '@/shared/hooks/use-history-back';

// Prepzy Advantage dashboard, first-time user (Figma 01.1): the welcome banner and "Your subjects".

const ASSETS = '/illustrations/prepzy-advantage';

/** Binder rings down the banner's left edge (Figma: four rings, 48px apart). */
function Rings() {
  return (
    <div aria-hidden className="pointer-events-none absolute top-[46.76px] left-0 hidden flex-col gap-[33px] sm:flex">
      {[0, 1, 2, 3].map((ring) => (
        <span
          key={ring}
          className="border-advantage-ring relative block h-[15px] w-[35px] rotate-[-0.45deg] rounded-l-[12px] border-y-[2.4px] border-l-[2.4px] shadow-[inset_0_2px_1px_0_rgba(255,255,255,0.6)]"
        >
          <span className="bg-accent-100 absolute top-0 left-[27.6px] size-[10px] rounded-full shadow-[inset_0_1px_2px_0_rgba(50,40,30,0.28)]" />
        </span>
      ))}
    </div>
  );
}

/** "Welcome <name>!" banner. */
export function AdvantageWelcome() {
  const user = useCurrentUser();
  const name = [user.data?.firstName, user.data?.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(' ');
  return (
    <section aria-label="Welcome" className="relative w-full sm:pt-[5.54px] sm:pl-[16.98px]">
      {/* Peach card peeking out behind, slightly tilted. */}
      <span
        aria-hidden
        className="bg-accent-100 absolute top-[6.5px] right-0 left-[11.85px] hidden h-[227.72px] rotate-[-0.99deg] rounded-[20px] sm:block"
      />
      <div className="bg-brand-700 relative flex min-h-[122px] w-full items-center overflow-hidden rounded-[16px] sm:min-h-[234px] sm:rounded-[20px]">
        {/* eslint-disable-next-line @next/next/no-img-element -- decorative pattern larger than the banner */}
        <img
          src={`${ASSETS}/welcome-pattern.svg`}
          alt=""
          aria-hidden
          className="pointer-events-none absolute top-[-329.22px] left-[-59.16px] h-[930px] w-[868px] max-w-none"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute top-[-1.22px] right-[0.16px] h-[274px] w-[479px] bg-[linear-gradient(-87.47deg,var(--color-brand-700)_1.35%,rgba(61,52,139,0)_87.51%)]"
        />
        <div className="text-on-brand relative flex w-full max-w-[433px] flex-col gap-3 p-5 font-medium sm:gap-5 sm:py-8 sm:pr-6 sm:pl-[57px]">
          <div className="flex flex-col gap-1 sm:gap-3">
            <p className="m-0 text-[13px] leading-5 sm:text-[24px] sm:leading-6">Welcome</p>
            {name && (
              <h1 className="m-0 text-[22px] leading-7 font-bold break-words sm:text-[36px] sm:leading-8">{name}!</h1>
            )}
          </div>
          <p className="m-0 text-[13px] leading-5 sm:text-[16px] sm:leading-[22px]">
            Explore your favourite reference books, discover new learning resources and keep your study journey moving
            forward.
          </p>
        </div>
      </div>
      <Rings />
    </section>
  );
}

/** Figma artwork for the subjects it draws; other subjects get the same panel with the app's subject art. */
const FIGMA_ART = new Set(['zoology', 'botany', 'chemistry', 'physics']);

/** Subjects drawn with another subject's art (still and animated): Science uses Chemistry's. */
const ART_ALIASES: Record<string, string> = { science: 'chemistry' };

/** "XI - Physics" → "physics". */
const subjectKey = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/^[^-]+-\s*/, '');

/** The subject whose art a subject uses: itself, or its alias ("Science" → "chemistry"). */
const artKey = (name: string) => {
  const key = subjectKey(name).replace(/\s+/g, ' ');
  return ART_ALIASES[key] ?? key;
};

/**
 * Subjects with animated art (public/illustrations/prepzy-advantage/subjects/<file>.html: the panel's background and an
 * animated SVG, no scripts), by subject name.
 */
const ANIMATED_ART: Record<string, string> = {
  zoology: 'zoology',
  botany: 'botany',
  biology: 'biology',
  chemistry: 'chemistry',
  physics: 'physics',
  mathematics: 'mathematics',
  maths: 'mathematics',
  math: 'mathematics',
  'social science': 'social-science',
  'social studies': 'social-science',
  sst: 'social-science',
};

export const animatedArtFor = (name: string): string | null => ANIMATED_ART[artKey(name)] ?? null;

/**
 * The subject's animated art, inlined so its labels use the page's Caveat. Fetched once per subject and cached; until it
 * arrives (or if it can't load) the still panel underneath shows. Students who ask for reduced motion get it paused.
 */
function AnimatedArt({ file }: { file: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const art = useQuery({
    queryKey: ['advantage-subject-art', file],
    queryFn: async () => {
      const response = await fetch(new URL(`${ASSETS}/subjects/${file}.html`, window.location.origin));
      if (!response.ok) throw new Error(`Subject art ${file}: ${response.status}`);
      return response.text();
    },
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
  });
  useEffect(() => {
    if (!art.data || typeof window.matchMedia !== 'function') return;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    box.current?.querySelectorAll('svg').forEach((svg) => svg.pauseAnimations?.());
  }, [art.data]);
  if (!art.data) return null;
  // Our own static file (see ANIMATED_ART): markup only, no scripts.
  return <span ref={box} aria-hidden className="absolute inset-0" dangerouslySetInnerHTML={{ __html: art.data }} />;
}

function SubjectPanel({ name }: { name: string }) {
  const key = artKey(name);
  if (FIGMA_ART.has(key)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- static illustration panel exported from the design
      <img
        src={`${ASSETS}/subject-${key}.svg`}
        alt=""
        aria-hidden
        width={354}
        height={149}
        className="size-full object-cover"
      />
    );
  }
  const art = boardSubjectArt(name);
  return (
    <span className="from-advantage-panel-from to-advantage-panel-to flex size-full items-center justify-center bg-linear-to-b">
      {/* eslint-disable-next-line @next/next/no-img-element -- static subject illustration */}
      <img
        src={art.src}
        alt=""
        aria-hidden
        width={art.width}
        height={art.height}
        style={{ width: art.width, height: art.height }}
      />
    </span>
  );
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Opens My Books on this subject. `swipe`: on phones a card of the dashboard's sideways row, the same card at 72%
 * (Figma Web + Responsive 650:561); `arrow`: the arrow button of the All subjects page (Figma M · 01.2).
 */
function SubjectCard({
  subject,
  href,
  swipe,
  arrow,
}: {
  subject: SubjectOverview;
  href: string;
  swipe?: boolean;
  arrow?: boolean;
}) {
  const animated = animatedArtFor(subject.name);
  return (
    <li className={cx(swipe && 'max-sm:h-[179px] max-sm:w-[268px] max-sm:shrink-0')}>
      <Link
        href={href}
        className={cx(
          'border-advantage-card-line bg-surface hover:border-brand-175 focus-visible:ring-brand-700/30 relative block h-[248px] overflow-hidden rounded-[20px] border transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(.22,1,.36,1)] outline-none hover:-translate-y-[3px] hover:shadow-[0_14px_28px_rgba(61,52,139,0.12)] focus-visible:ring-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0',
          swipe && 'max-sm:w-[372px] max-sm:origin-top-left max-sm:scale-[0.72]',
        )}
      >
        <span className="absolute top-5 left-5 flex flex-col gap-1">
          <span className="text-[22px] leading-[1.3] font-semibold text-neutral-900">{displayName(subject.name)}</span>
          <span className="text-advantage-meta text-[14px] leading-[1.5]">
            {count(subject.courseCount, 'Book')} · {count(subject.chapterCount, 'Chapter')}
          </span>
        </span>
        {arrow && (
          <span
            aria-hidden
            className="bg-spotlight-tile text-brand-700 absolute top-5 right-5 flex size-9 items-center justify-center rounded-full"
          >
            <ArrowRight className="size-[18px]" />
          </span>
        )}
        <span className="absolute top-[88.6px] right-[7px] bottom-[9px] left-[7px] overflow-hidden rounded-[14px]">
          <SubjectPanel name={subject.name} />
          {animated && <AnimatedArt file={animated} />}
        </span>
      </Link>
    </li>
  );
}

function useAdvantageSubjects() {
  const exam = useExam();
  // Class 10 and Class 11 plans each show their own subjects; wait for the plan so the first request is the right one.
  const { classId, classPending } = usePickedClass();
  return useQuery({
    queryKey: ['dashboard', 'advantage-subjects', exam.category, exam.examId, classId],
    queryFn: () => dashboardApi.advantageSubjects(exam, classId),
    enabled: !classPending,
    staleTime: 5 * 60_000,
  });
}

/**
 * "Your subjects": the books of the class picked in the class switcher, per subject. Hidden when there are none. Phones
 * (Figma Web + Responsive M · 01.1): a sideways row with "See all" (the All subjects page).
 */
export function AdvantageSubjects() {
  const exam = useExam();
  const subjects = useAdvantageSubjects();
  if (subjects.isPending) {
    return (
      <div aria-label="Loading subjects" className="grid w-full grid-cols-1 gap-6 sm:grid-cols-2">
        <Skeleton className="h-[248px] w-full rounded-[20px]" />
        <Skeleton className="h-[248px] w-full rounded-[20px]" />
      </div>
    );
  }
  if (!subjects.data?.length) return null;
  return (
    <section aria-labelledby="advantage-subjects" className="flex w-full flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="advantage-subjects" className="m-0 text-[18px] leading-7 font-semibold text-neutral-900">
          Your subjects
        </h2>
        <Link href={routes.subjects(exam.slug)} className="text-brand-700 text-[13px] font-semibold sm:hidden">
          See all
        </Link>
      </div>
      <ul className="-mx-4 flex list-none gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:w-full sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-0 sm:pb-0">
        {subjects.data.map((subject) => (
          <SubjectCard key={subject.id} subject={subject} href={routes.myBooks(exam.slug, subject.id)} swipe />
        ))}
      </ul>
    </section>
  );
}

/** All subjects (Figma Web + Responsive M · 01.2, from "See all"): every subject's card, one under the other on phones. */
export function AdvantageAllSubjects() {
  const exam = useExam();
  const subjects = useAdvantageSubjects();
  const list = subjects.data ?? [];
  const books = list.reduce((sum, subject) => sum + subject.courseCount, 0);
  const plan = useActivePlan(exam);
  const classLabel = plan.data?.className ? displayName(plan.data.className) : '';
  const historyBack = useHistoryBack();
  return (
    <div className="flex w-full flex-col gap-4">
      {/* Phones (Figma Web + Responsive M · 01.1a): this bar takes the app header's place, with the goals pill. */}
      <div className="bg-surface shadow-header fixed inset-x-0 top-0 z-[60] flex h-[70px] items-center gap-3 px-4 md:static md:z-auto md:h-auto md:bg-transparent md:px-0 md:shadow-none">
        <Link
          href={routes.dashboard(exam.slug)}
          onClick={historyBack}
          aria-label="Back to dashboard"
          className="border-spotlight-tile bg-surface flex size-10 shrink-0 items-center justify-center rounded-[12px] border text-neutral-900 md:rounded-full"
        >
          <ChevronLeft aria-hidden className="size-5" />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="m-0 truncate text-[17px] leading-6 font-semibold text-neutral-900">All subjects</h1>
          {subjects.data && (
            <p className="text-spotlight-muted m-0 truncate text-[12px] leading-[18px]">
              {[classLabel, count(list.length, 'subject'), count(books, 'book')].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        <span className="flex max-w-[50%] min-w-0 shrink md:hidden">
          <GoalSheet exam={exam} />
        </span>
      </div>
      <p className="text-spotlight-muted m-0 text-[14px] leading-[22px]">
        Choose a subject to see its books and start your learning journey.
      </p>
      {subjects.isPending ? (
        <div aria-label="Loading subjects" className="flex flex-col gap-4">
          <Skeleton className="h-[248px] w-full rounded-[20px]" />
          <Skeleton className="h-[248px] w-full rounded-[20px]" />
        </div>
      ) : list.length ? (
        <ul className="m-0 grid w-full list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 sm:gap-6">
          {list.map((subject) => (
            <SubjectCard key={subject.id} subject={subject} href={routes.myBooks(exam.slug, subject.id)} arrow />
          ))}
        </ul>
      ) : (
        <p className="text-spotlight-text m-0 text-[14px]">
          Your subjects will appear here once your plan&apos;s books are added.
        </p>
      )}
    </div>
  );
}
