'use client';

import { Skeleton, cx } from '@prepzy/design-system';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Check, ChevronLeft } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useActivePlan, useCurrentUser } from '@/features/auth';
import { displayName } from '@/features/my-books';
import { subjectDppsQuery, type SubjectDpp } from '@/features/test-library';
import { routes } from '@/shared/config/routes';
import { useHistoryBack } from '@/shared/hooks/use-history-back';
import { dashboardApi, type SubjectProgress } from './api';
import { SectionError, useDashboardContext } from './widget-kit';

// CUET dashboard: welcome, Your subjects, Today's DPPs, Ask Socrates.

const ASSETS = '/illustrations/cuet';

/** CUET subjects by art file: the letter on their DPP badge. Colours are `cuet-<subject>` tokens. */
const BADGES: Record<string, string> = {
  english: 'En',
  hindi: 'हि',
  gat: '?',
  physics: 'F',
  chemistry: 'H₂',
  maths: 'π',
  biology: 'Bi',
  accountancy: '₹',
  'business-studies': 'Bs',
  economics: 'Ec',
  history: 'Hs',
  'political-science': 'Ps',
  geography: 'Ge',
  sociology: 'So',
};
const ALIASES: Record<string, string> = {
  'general-aptitude': 'gat',
  mathematics: 'maths',
};

/** "General Aptitude" → "gat"; null for a subject without art. */
export function cuetSubject(name: string): string | null {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z]+/g, '-')
    .replace(/^-|-$/g, '');
  const key = ALIASES[slug] ?? slug;
  return key in BADGES ? key : null;
}

/** The subject's name on cards and DPPs: "GAT" for General Aptitude, as in the design. */
export const subjectLabel = (name: string) => (cuetSubject(name) === 'gat' ? 'GAT' : displayName(name));

/** The letter on the subject's DPP badge. */
export const subjectLetter = (name: string) => {
  const key = cuetSubject(name);
  return key ? BADGES[key]! : name.slice(0, 2);
};

/** The subject's colour (badge letter, progress) and tint (badge, DPP header); brand for a subject without art. */
export const subjectColors = (name: string) => {
  const key = cuetSubject(name);
  return key
    ? { tone: `var(--color-cuet-${key})`, tint: `var(--color-cuet-${key}-tint)` }
    : { tone: 'var(--color-brand-700)', tint: 'var(--color-brand-175)' };
};

/** The subject's DPP badge: its letter on its tint, or white on brand (`onBrand`). Size it with className. */
export function SubjectBadge({ name, onBrand, className }: { name: string; onBrand?: boolean; className?: string }) {
  const { tone, tint } = subjectColors(name);
  return (
    <span
      aria-hidden
      className={cx(
        'flex shrink-0 items-center justify-center font-bold',
        onBrand && 'bg-neutral-0/16 text-on-brand',
        className,
      )}
      style={onBrand ? undefined : { color: tone, background: tint }}
    >
      {subjectLetter(name)}
    </span>
  );
}

/** Where a DPP opens: its result once submitted, else the paper (a paused one resumes). */
export const dppHref = (slug: string, dpp: Pick<SubjectDpp, 'dppId' | 'attempt'>) =>
  dpp.attempt?.status === 'submitted'
    ? routes.testResult(slug, 'dpp', dpp.attempt.attemptId)
    : routes.testPlayer(slug, 'dpp', dpp.dppId);

/* ---------------------------------- Welcome ---------------------------------- */

/** "Hello <name>", always shown (no dismiss): the phone card below lg, the university card from lg. */
export function CuetWelcome() {
  const user = useCurrentUser();
  const name = user.data?.fullName ?? 'Student';
  return (
    <>
      <PhoneWelcome name={name} />
      <WelcomeCard name={name} />
    </>
  );
}

/** NeetWelcome's phone card with the university in place of the doctor. */
function PhoneWelcome({ name }: { name: string }) {
  return (
    <section
      aria-labelledby="welcome-row-name"
      className="border-surface/10 bg-brand relative mx-auto flex w-[95%] items-center justify-between overflow-hidden rounded-xl border-[1.5px] px-4 lg:hidden"
    >
      <div className="flex flex-col pr-3">
        <p className="text-on-brand text-[16px] leading-5">Hello,</p>
        <h1 id="welcome-row-name" className="text-on-brand text-[22px] leading-[26px] font-bold break-words">
          {name}
        </h1>
        <p className="text-on-brand/75 mt-2 max-w-[190px] text-[12px] leading-[17px]">
          Stay consistent — your dream university is waiting for you.
        </p>
      </div>
      <div className="relative h-[132px] w-[104px] shrink-0">
        <Image
          src={`${ASSETS}/university.svg`}
          alt=""
          width={86}
          height={96}
          aria-hidden
          className="absolute bottom-0 left-1/2 -translate-x-1/2 mask-t-from-70%"
        />
      </div>
    </section>
  );
}

function WelcomeCard({ name }: { name: string }) {
  return (
    <section
      aria-labelledby="welcome-name"
      className="to-cuet-welcome-to from-brand-700 relative hidden aspect-[408/880] overflow-hidden rounded-[24px] bg-linear-to-b px-6 pt-[43%] text-center shadow-[0_12px_32px_-8px_rgb(61_52_139/0.28)] min-[1440px]:px-10 lg:block"
    >
      <Image
        src={`${ASSETS}/welcome.svg`}
        alt=""
        width={408}
        height={880}
        aria-hidden
        priority
        className="pointer-events-none absolute inset-0 size-full"
      />
      <div className="relative flex flex-col items-center">
        <p className="text-brand-175 text-2xl min-[1440px]:text-[28px] min-[1440px]:leading-9">Hello</p>
        <h1
          id="welcome-name"
          className="text-on-brand text-[32px] leading-10 font-bold break-words min-[1440px]:text-[40px] min-[1440px]:leading-[48px]"
        >
          {name}
        </h1>
        <p className="text-brand-175 text-md max-w-[280px] pt-4">
          Stay consistent. Your dream university is waiting for you.
        </p>
      </div>
    </section>
  );
}

/* ---------------------------------- Your subjects ---------------------------------- */

/** The subject's animated art (its #still fragment holds it still for reduced motion). */
function SubjectArt({ subject }: { subject: string | null }) {
  if (!subject)
    return <span className="from-advantage-panel-from to-advantage-panel-to block size-full bg-linear-to-b" />;
  const src = `${ASSETS}/subjects/${subject}.svg`;
  return (
    <picture>
      <source srcSet={`${src}#still`} media="(prefers-reduced-motion: reduce)" />
      <img src={src} alt="" aria-hidden className="size-full" />
    </picture>
  );
}

const CARD =
  'border-advantage-card-line bg-surface relative block h-[200px] overflow-hidden rounded-[20px] border transition-[transform,box-shadow] duration-300 outline-none hover:-translate-y-[3px] hover:shadow-[0_14px_28px_rgb(61_52_139/0.12)] focus-visible:ring-2 focus-visible:ring-brand-700/30 motion-reduce:transition-none motion-reduce:hover:translate-y-0 md:h-[232px]';

function SubjectCard({ subject }: { subject: SubjectProgress }) {
  const { exam } = useDashboardContext();
  const body = (
    <>
      <span className="absolute inset-x-3.5 top-3.5 flex flex-col gap-1 md:inset-x-[23px] md:top-[23px]">
        <span className="truncate text-[17px] leading-[22px] font-semibold text-neutral-900 md:text-[22px] md:leading-[28.6px]">
          {subjectLabel(subject.name)}
        </span>
        {subject.completed ? (
          <span className="flex items-center gap-2">
            <span className="bg-cuet-track h-1.5 flex-1 overflow-hidden rounded-[3px]">
              <span
                className="block h-full rounded-[3px]"
                style={{ width: `${subject.percent}%`, background: subjectColors(subject.name).tone }}
              />
            </span>
            <span className="text-advantage-meta text-xs md:text-[13px] md:leading-5">
              {subject.completed} of {subject.total} chapters
            </span>
          </span>
        ) : (
          <span className="text-advantage-meta text-xs leading-[18px] md:text-sm md:leading-5">Not started</span>
        )}
      </span>
      <span className="absolute inset-x-[7px] top-[68px] bottom-[7px] overflow-hidden rounded-[14px] md:inset-x-[9px] md:top-[91px] md:bottom-[9px]">
        <SubjectArt subject={cuetSubject(subject.name)} />
      </span>
    </>
  );
  return subject.courseId ? (
    <Link href={routes.learnCourse(exam.slug, subject.courseId)} className={CARD}>
      {body}
    </Link>
  ) : (
    <div className={CARD}>{body}</div>
  );
}

/** Rows of three; one or two left over make half-width cards (7 = 3 + 2 + 2, 8 = 3 + 3 + 2). */
const isWide = (index: number, count: number) => index >= count - [0, 4, 2][count % 3]!;

function useSubjectProgress() {
  const { exam, classId } = useDashboardContext();
  return useQuery({
    queryKey: ['dashboard', exam.slug, 'subject-progress', classId],
    queryFn: () => dashboardApi.competitiveProgress(exam, classId!),
    enabled: classId !== null,
  });
}

export function CuetSubjects() {
  const { exam } = useDashboardContext();
  const plan = useActivePlan(exam);
  const query = useSubjectProgress();
  if (query.isError) return <SectionError title="Failed to fetch your subjects" error={query.error} />;
  if (query.isPending) return <Skeleton className="h-[300px] w-full rounded-[20px]" />;
  const subjects = query.data;
  if (!subjects.length) return null;
  const className = plan.data?.className ? displayName(plan.data.className) : '';
  return (
    <section aria-labelledby="cuet-subjects" className="flex w-full flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 id="cuet-subjects" className="text-xl font-semibold text-neutral-900">
            Your subjects
          </h2>
          <p className="text-advantage-meta text-[13px] leading-[18px] md:text-sm">
            {[className, `${subjects.length} subject${subjects.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}
          </p>
        </div>
        <Link
          href={routes.subjects(exam.slug)}
          className="border-brand-175 bg-surface text-brand-700 flex h-[46px] shrink-0 items-center rounded-[12px] border px-3.5 text-sm font-semibold md:hidden"
        >
          See all
        </Link>
      </div>
      {/* Phones: one row to swipe, out to the screen's edges. */}
      <ul className="-mx-2.5 flex [scrollbar-width:none] gap-3 overflow-x-auto px-2.5 md:mx-0 md:grid md:grid-cols-2 md:gap-6 md:overflow-visible md:px-0 xl:grid-cols-6">
        {subjects.map((subject, index) => (
          <li
            key={subject.id || subject.name}
            className={cx(
              'w-[168px] shrink-0 md:w-auto',
              isWide(index, subjects.length) ? 'xl:col-span-3' : 'xl:col-span-2',
            )}
          >
            <SubjectCard subject={subject} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Every subject's card, two to a row (the dashboard's "See all"). */
export function CuetAllSubjects() {
  const { exam } = useDashboardContext();
  const query = useSubjectProgress();
  const historyBack = useHistoryBack();
  return (
    <div className="flex w-full flex-col gap-4">
      {/* Phones: this bar takes the app header's place. */}
      <div className="bg-canvas fixed inset-x-0 top-0 z-[60] flex h-[70px] items-center px-4 md:static md:z-auto md:h-auto md:bg-transparent md:px-0">
        <Link
          href={routes.dashboard(exam.slug)}
          onClick={historyBack}
          aria-label="Back to dashboard"
          className="bg-surface flex size-11 shrink-0 items-center justify-center rounded-full text-neutral-900 shadow-[0_4px_12px_rgb(61_52_139/0.1)]"
        >
          <ChevronLeft aria-hidden className="size-5" />
        </Link>
        <h1 className="flex-1 pr-11 text-center text-[17px] leading-6 font-semibold text-neutral-900 md:pr-0 md:pl-4 md:text-left">
          Your subjects
        </h1>
      </div>
      {query.isError ? (
        <SectionError title="Failed to fetch your subjects" error={query.error} />
      ) : query.isPending ? (
        <Skeleton className="h-[416px] w-full rounded-[20px]" />
      ) : (
        <ul className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          {query.data.map((subject) => (
            <li key={subject.id || subject.name}>
              <SubjectCard subject={subject} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------------------------------- Today's DPPs ---------------------------------- */

/** The question a paused paper stopped at. */
const stoppedAt = (dpp: SubjectDpp) => Math.min(dpp.attempted + 1, dpp.questionCount);

const SELECTED = 'bg-brand-700 shadow-[inset_0_0_0_3px_var(--color-cuet-note)]';

/** A subject on the note: opens its paper (or its result once done). */
function NoteRow({ dpp }: { dpp: SubjectDpp }) {
  const { exam } = useDashboardContext();
  const done = dpp.attempt?.status === 'submitted';
  const paused = dpp.attempt?.status === 'in_progress';
  return (
    <li>
      <Link
        href={dppHref(exam.slug, dpp)}
        className="group focus-visible:ring-brand-700/30 flex h-[34px] items-center gap-2.5 rounded-sm px-1 outline-none focus-visible:ring-2"
      >
        {done ? (
          <span className="bg-cuet-done flex size-[18px] shrink-0 items-center justify-center rounded-full">
            <Check aria-hidden className="text-on-brand size-2.5" strokeWidth={4} />
          </span>
        ) : (
          <span
            className={cx(
              'border-brand-700 size-[18px] shrink-0 rounded-full border-2',
              paused
                ? SELECTED
                : 'group-hover:bg-brand-700 group-focus-visible:bg-brand-700 group-hover:shadow-[inset_0_0_0_3px_var(--color-cuet-note)] group-focus-visible:shadow-[inset_0_0_0_3px_var(--color-cuet-note)]',
            )}
          />
        )}
        <span
          className={cx(
            'flex size-6 shrink-0 items-center justify-center rounded-[7px] text-[11px] font-bold',
            done ? 'bg-neutral-0/50 opacity-55' : 'bg-neutral-0/75',
          )}
          style={{ color: subjectColors(dpp.subjectName).tone }}
          aria-hidden
        >
          {subjectLetter(dpp.subjectName)}
        </span>
        <span className={cx('relative flex min-w-0 items-baseline gap-[11px]', done && 'opacity-55')}>
          {!done && (
            <span
              aria-hidden
              className={cx(
                'bg-accent-400/38 absolute top-px -right-1.5 -left-1 h-6 rounded-[4px_10px_6px_8px]',
                !paused && 'hidden group-hover:block group-focus-visible:block',
              )}
            />
          )}
          <span className="relative shrink-0 text-[15px] font-semibold text-neutral-900">
            {subjectLabel(dpp.subjectName)}
          </span>
          {paused ? (
            <span className="bg-accent-400/30 text-cuet-paused relative shrink-0 rounded-full px-2 text-[11px] leading-5 font-bold">
              Paused · Q {stoppedAt(dpp)} of {dpp.questionCount}
            </span>
          ) : (
            dpp.chapter && <span className="text-cuet-note-ink relative truncate text-xs">{dpp.chapter}</span>
          )}
          {done && (
            // eslint-disable-next-line @next/next/no-img-element -- hand-drawn strike line, stretched to the text
            <img
              src={`${ASSETS}/dpp-strike.svg`}
              alt=""
              aria-hidden
              className="absolute top-[7.5px] -left-1 h-[9px] w-[calc(100%+8px)] max-w-none"
            />
          )}
        </span>
        {done && dpp.correct !== null && (
          <span className="font-caveat text-cuet-done ml-auto shrink-0 text-xl font-bold">
            {dpp.correct}/{dpp.questionCount}
          </span>
        )}
      </Link>
    </li>
  );
}

const today = () => {
  const now = new Date();
  const weekday = now.toLocaleDateString('en-GB', { weekday: 'short' });
  return `${weekday}, ${now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
};

const papers = (count: number) => (count ? `${count} DPP${count === 1 ? '' : 's'}` : 'DPPs');

/** Today's paper of each subject: the phone card above Your subjects, the sticky note below them from md. */
function TodaysDpps({ phone }: { phone?: boolean }) {
  const { exam, classId } = useDashboardContext();
  const query = useQuery(subjectDppsQuery(exam, classId));
  let content;
  if (query.isError) content = <SectionError title="Failed to load today's practice" error={query.error} />;
  else if (query.isLoading)
    content = <Skeleton className={cx('w-full rounded-[24px]', phone ? 'h-[228px]' : 'h-[316px]')} />;
  else content = phone ? <PhoneDpps dpps={query.data ?? []} /> : <NoteDpps dpps={query.data ?? []} />;
  return <div className={cx('w-full', phone ? 'md:hidden' : 'max-md:hidden')}>{content}</div>;
}

export const CuetPhoneDpps = () => <TodaysDpps phone />;
export const CuetDpps = () => <TodaysDpps />;

/** Phones: every subject's badge to swipe and the way into the Daily DPPs page. */
function PhoneDpps({ dpps }: { dpps: SubjectDpp[] }) {
  const { exam } = useDashboardContext();
  return (
    <section
      aria-labelledby="cuet-dpps-phone"
      className="border-cuet-paper-line bg-cuet-paper flex flex-col gap-3 rounded-[24px] border px-4 pt-[18px] pb-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-brand-700 text-xs font-bold">Daily practice · {today()}</p>
          <h2 id="cuet-dpps-phone" className="text-xl leading-[26px] font-bold text-neutral-900">
            Today’s {papers(dpps.length)}
          </h2>
        </div>
        {dpps[0] && (
          <p className="border-cuet-pill-line bg-surface text-cuet-text flex h-[30px] shrink-0 items-center rounded-full border px-2.5 text-xs">
            <b className="pr-1 text-neutral-900">{dpps[0].questionCount}</b> Qs · no timer
          </p>
        )}
      </div>
      {dpps.length ? (
        <ul aria-label="Today's subjects" className="-mx-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4">
          {dpps.map((dpp) => (
            <li key={dpp.dppId} className="flex w-16 shrink-0 flex-col items-center gap-1.5">
              <SubjectBadge name={dpp.subjectName} className="size-11 rounded-[14px] text-sm" />
              <span className="text-cuet-text text-center text-xs leading-[15px] font-medium">
                {subjectLabel(dpp.subjectName)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-cuet-text text-sm">Today’s DPPs aren’t out yet. Check back soon.</p>
      )}
      <Link
        href={routes.dailyPractice(exam.slug)}
        className="bg-brand-700 text-on-brand flex h-[52px] items-center justify-center gap-2 rounded-[14px] text-[15px] font-bold"
      >
        {dpps.length ? 'Open DPPs' : 'See past DPPs'}
        <ArrowRight aria-hidden className="size-[18px]" />
      </Link>
    </section>
  );
}

/** From md: today's papers on a sticky note. */
function NoteDpps({ dpps }: { dpps: SubjectDpp[] }) {
  const { exam } = useDashboardContext();
  const none = dpps.length === 0;

  const paused = dpps.find((d) => d.attempt?.status === 'in_progress');
  const done = dpps.filter((d) => d.attempt?.status === 'submitted').length;
  const allDone = !none && done === dpps.length;
  const cta = paused
    ? {
        label: `Resume ${subjectLabel(paused.subjectName)} DPP`,
        href: dppHref(exam.slug, paused),
      }
    : { label: allDone ? 'See today’s results' : 'Open today’s DPPs', href: routes.dailyPractice(exam.slug) };

  return (
    <section
      aria-labelledby="cuet-dpps"
      className="border-cuet-paper-line bg-cuet-paper flex w-full flex-col gap-10 overflow-hidden rounded-[24px] border bg-[radial-gradient(circle_300px_at_72%_50%,rgb(255_214_102/0.22),transparent),linear-gradient(rgb(61_52_139/0.043)_1px,transparent_1px),linear-gradient(90deg,rgb(61_52_139/0.043)_1px,transparent_1px)] bg-[size:auto,48px_48px,48px_48px] px-5 py-7 sm:px-8 xl:flex-row"
    >
      <div className="flex flex-col items-start xl:min-h-[260px] xl:w-[300px] xl:shrink-0">
        <span className="bg-brand-700/8 text-brand-700 flex h-[26px] items-center rounded-full px-3 text-xs font-bold">
          Daily practice · {today()}
        </span>
        <h2 id="cuet-dpps" className="pt-2.5 text-[30px] leading-9 font-bold tracking-[-0.5px] text-neutral-900">
          Today’s {papers(dpps.length)}
        </h2>
        <p className="text-cuet-text pt-1.5 text-[15px] leading-[22px]">
          {none
            ? 'Today’s DPPs aren’t out yet. Check back soon.'
            : paused
              ? `You stopped at Q ${stoppedAt(paused)} in ${subjectLabel(paused.subjectName)}.`
              : allDone
                ? `All ${dpps.length} done. New DPPs tomorrow.`
                : 'Pick any subject on your note.'}
        </p>
        <p className="border-cuet-pill-line bg-surface text-cuet-text mt-3.5 flex rounded-md border text-[13px]">
          {!none && (
            <span className="border-cuet-pill-line border-r px-3 py-2">
              <b className="text-neutral-900">{(paused ?? dpps[0]!).questionCount}</b> Qs
            </span>
          )}
          <span className="px-3 py-2">
            <b className="text-neutral-900">No</b> timer
          </span>
        </p>
        {!none && (
          <Link
            href={cta.href}
            className="bg-brand-700 hover:bg-brand-800 text-on-brand mt-8 flex h-12 items-center gap-2 rounded-[14px] px-[22px] text-[15px] font-bold xl:mt-auto"
          >
            {cta.label}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        )}
      </div>
      <div className="flex min-w-0 flex-1 items-start justify-center">
        <div className="bg-cuet-note relative w-full max-w-[392px] rotate-2 rounded-[4px_4px_26px_4px] px-[22px] pt-2.5 pb-3.5 shadow-[0_18px_30px_-14px_rgb(122_90_0/0.35),0_2px_0_0_rgb(0_0_0/0.03)]">
          <span
            aria-hidden
            className="bg-neutral-0/65 absolute top-[-14px] left-1/2 h-[26px] w-[90px] -translate-x-1/2 -rotate-3 border border-[rgb(0_0_0/0.05)]"
          />
          <div className="flex h-[38px] items-start justify-between gap-3">
            <p className="font-caveat text-[26px] leading-[30px] font-bold whitespace-nowrap text-neutral-900">
              {none ? 'Nothing on your note yet' : allDone ? 'All done for today!' : 'Choose a subject to start'}
            </p>
            {!none && (
              <p className="text-cuet-note-ink shrink-0 pt-[7px] text-xs font-bold">
                {done} / {dpps.length} done
              </p>
            )}
          </div>
          {none ? (
            <p className="text-cuet-note-ink pt-2 pb-10 text-sm">Each subject’s DPP lands here every day.</p>
          ) : (
            <ul aria-label="Today's subjects">
              {dpps.map((dpp) => (
                <NoteRow key={dpp.dppId} dpp={dpp} />
              ))}
            </ul>
          )}
          <span
            aria-hidden
            className="absolute right-0 bottom-0 size-[34px] rounded-br-[26px] bg-[linear-gradient(135deg,var(--color-cuet-note-fold)_50%,transparent_50%)]"
          />
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------- Ask Socrates ---------------------------------- */

/** Socrates' card with NEET's "Start Solving" button; phones reach him from the tab bar. */
export function CuetAskSocrates() {
  const { exam } = useDashboardContext();
  return (
    <section
      aria-labelledby="cuet-socrates"
      className="relative w-full overflow-hidden rounded-[24px] bg-[linear-gradient(162.8deg,var(--color-brand-700)_0%,var(--color-cuet-welcome-to)_60%,var(--color-cuet-socrates-to)_100%)] max-md:hidden"
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 hidden md:block">
        <span className="absolute top-[10px] right-0 size-[340px] rounded-full bg-[radial-gradient(closest-side,rgb(255_170_62/0.35),rgb(255_170_62/0.1)_64%,transparent_99%)]" />
        <span className="bg-neutral-0/7 absolute top-[60px] right-[50px] h-[200px] w-[230px] rounded-t-[107px]" />
        <Image
          src={`${ASSETS}/socrates.png`}
          alt=""
          width={250}
          height={250}
          className="absolute top-[28px] right-10 size-[250px] object-cover"
        />
        <span className="bg-surface text-brand-700 absolute top-[44px] right-[249px] rounded-[14px_14px_4px_14px] px-3 py-2 text-xs font-semibold drop-shadow-[0_6px_7px_rgb(20_17_45/0.25)]">
          Let us solve it together
        </span>
      </div>
      <div className="relative flex min-h-[260px] flex-col items-start p-8 md:w-[440px]">
        <span className="bg-accent-400/14 text-cuet-socrates-tag rounded-[20px] px-3 py-[5px] text-[11px] font-semibold tracking-[0.5px] uppercase">
          Step-by-step tutor
        </span>
        <h2 id="cuet-socrates" className="text-on-brand pt-4 text-[34px] leading-10 font-extrabold tracking-[-0.6px]">
          Ask Socrates
        </h2>
        <p className="text-brand-175 mb-auto max-w-[340px] pt-2 text-[15px] leading-[22px]">
          Stuck on a question? I will guide you one step at a time.
        </p>
        <Link
          href={routes.doubtSolver(exam.slug)}
          className="from-accent-300 to-accent-700 text-on-brand shadow-cta-dark mt-6 inline-flex w-full max-w-[380px] items-center justify-center rounded-[13px] bg-linear-to-b px-6 py-2.5 text-[15px] font-semibold"
        >
          Start Solving
        </Link>
      </div>
    </section>
  );
}
