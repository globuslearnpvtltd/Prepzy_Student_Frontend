'use client';

import { cx } from '@prepzy/design-system';
import {
  BookOpen,
  CalendarDays,
  ChartPie,
  ChevronRight,
  ClipboardList,
  Clock,
  Crown,
  House,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ExamConfig } from '@/shared/config/exams';
import { isActivePath } from '@/shared/config/navigation';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import { AppHeader } from '@/shared/layout/app-header';
import { useGoals, type Goal } from '@/shared/layout/goal-switcher';
import { PageSpinner, StatusScreen } from '@/shared/layout/status-screens';
import { isApiError, userMessage } from '@/shared/lib/errors';
import { isNotEnrolled, isNotReady, type TodayData } from '../api';
import { rupees } from '../format';
import { CrashContext, useCrash, useCrashProgram, useEnrol, useProgramPick, useToday } from '../hooks';
import { useCrashUpgrade } from './crash-upgrade';
import { buttonClass, Card, ProgressBar, SerifTitle } from './kit';

const COLLAPSED_KEY = 'prepzy-crash-sidebar-collapsed';

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Crash course pages (category crash-course): the app's common header (user, 2026-12-01: not the crash design's own),
 * then the gate (program, enrolment, today's data) and,
 * once enrolled, the crash sidebar (desktop) / bottom bar (phones) around the page. Replaces the board shell.
 */
export function CrashChrome({ children }: { children: ReactNode }) {
  const exam = useExam();
  useCrashUpgrade(exam);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => setCollapsed(readCollapsed()), []);
  const toggle = () =>
    setCollapsed((value) => {
      try {
        localStorage.setItem(COLLAPSED_KEY, value ? '0' : '1');
      } catch {
        // Private mode: the choice lasts for this visit.
      }
      return !value;
    });

  return (
    <div className="bg-canvas font-crash-sans text-crash-body min-h-dvh">
      <AppHeader exam={exam} category={exam.category} />
      <CrashGate exam={exam}>
        <CrashSidebar collapsed={collapsed} onToggle={toggle} />
        <main
          id="main"
          className={cx(
            'min-w-0 px-4 pt-5 pb-[104px] md:px-8 md:pt-8 md:pb-12 lg:px-12',
            collapsed ? 'md:ml-[84px]' : 'md:ml-[272px]',
          )}
        >
          <div className="mx-auto w-full max-w-[1320px]">{children}</div>
        </main>
        <CrashBottomBar />
      </CrashGate>
    </div>
  );
}

/** Program → enrolment → today: the program picker, starting the plan, or the page with its context. */
export function CrashGate({ exam, children }: { exam: ExamConfig; children: ReactNode }) {
  const program = useCrashProgram(exam);
  const classId = program.status === 'ready' ? program.classId : null;
  const today = useToday(exam, classId);

  if (program.status === 'loading') return <PageSpinner />;
  if (program.status === 'error') {
    return <StatusScreen title="We couldn't load your crash course" description={userMessage(program.error)} />;
  }
  if (program.status === 'pick') return <ProgramPicker exam={exam} programs={program.programs} />;
  if (today.isPending) return <PageSpinner />;
  if (today.isError) {
    if (isNotEnrolled(today.error)) return <StartPlan exam={exam} classId={program.classId} />;
    if (isNotReady(today.error)) {
      return (
        <StatusScreen
          title={`${exam.label} opens soon`}
          description="The plan isn't ready yet. Please check back in a little while."
        />
      );
    }
    return (
      <StatusScreen
        title="We couldn't load your plan"
        description={userMessage(today.error)}
        action={
          <button type="button" onClick={() => void today.refetch()} className={buttonClass('outline')}>
            Try again
          </button>
        }
      />
    );
  }
  return (
    <CrashContext.Provider value={{ exam, classId: program.classId, className: program.className, today: today.data }}>
      {children}
    </CrashContext.Provider>
  );
}

/**
 * No plan for the program yet (sign-up couldn't start it, or the student came from another exam): starts Basic on
 * the plan on sale today, once (user, 2026-12-04: there is no plan choice; the backend picks the 30- or 60-day plan by
 * the joining date). The gate then reloads today's data.
 */
function StartPlan({ exam, classId }: { exam: ExamConfig; classId: number }) {
  const enrol = useEnrol(exam, classId);
  const started = useRef(false);
  const { mutate } = enrol;
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    mutate(undefined);
  }, [mutate]);

  if (!enrol.isError) return <PageSpinner />;
  if (isApiError(enrol.error) && enrol.error.code === 'PLAN_NOT_OFFERED') {
    return <StatusScreen title={`${exam.label} isn't open for joining today`} description="Please check back soon." />;
  }
  return (
    <StatusScreen
      title="We couldn't start your plan"
      description={userMessage(enrol.error)}
      action={
        <button type="button" onClick={() => mutate(undefined)} className={buttonClass('outline')}>
          Try again
        </button>
      }
    />
  );
}

/** Several programs and no plan yet: which one ("Class 10 Crash Course", "Class 12 PCM Crash Course" …). */
function ProgramPicker({ exam, programs }: { exam: ExamConfig; programs: { classId: number; className: string }[] }) {
  const pick = useProgramPick((state) => state.pick);
  return (
    <main id="main" className="mx-auto flex w-full max-w-[720px] flex-col gap-6 px-4 py-8 md:py-14">
      <div className="flex flex-col gap-2">
        <p className="text-brand m-0 text-[14px] font-semibold">{exam.label}</p>
        <SerifTitle as="h1" className="text-[30px] leading-[1.2] md:text-[40px]">
          Which course are you preparing for?
        </SerifTitle>
      </div>
      {programs.length === 0 ? (
        <Card className="p-6">
          <p className="text-crash-muted m-0">No course is open right now. Please check back soon.</p>
        </Card>
      ) : (
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2">
          {programs.map((program) => (
            <li key={program.classId}>
              <button
                type="button"
                onClick={() => pick(exam.examId, program.classId)}
                className="bg-surface border-crash-line hover:border-brand flex w-full items-center justify-between gap-3 rounded-lg border p-5 text-left transition-colors"
              >
                <span className="text-crash-ink text-[17px] font-semibold">{program.className}</span>
                <ChevronRight aria-hidden className="text-brand size-5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

/** The student's board plan of the same class ("CBSE Class 10"), for "Rest of Prepzy"; null without one. */
export function useBoardHome(exam: ExamConfig, className: string): { goal: Goal; label: string } | null {
  const { groups } = useGoals(exam);
  const classNumber = /\d+/.exec(className)?.[0] ?? null;
  const goals = groups
    .filter((group) => group.exam.category === 'board')
    .flatMap((group) => group.goals.filter((goal) => !goal.disabled).map((goal) => ({ goal, name: group.name })));
  const sameClass = classNumber ? goals.find(({ goal }) => /\d+/.exec(goal.title)?.[0] === classNumber) : undefined;
  const match = sameClass ?? goals[0];
  return match ? { goal: match.goal, label: `${match.name} ${match.goal.plan ? match.goal.title : ''}`.trim() } : null;
}

type NavIcon = (props: { className?: string }) => ReactNode;

/** Sidebar icons as drawn in the design (outline, 1.75 stroke): a plain house, a chat bubble with a spark. */
const HouseOutline: NavIcon = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden className={className}>
    <path
      d="M4 10.2 12 3.8l8 6.4v8.8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
  </svg>
);
const AskOutline: NavIcon = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden className={className}>
    <path
      d="M5.5 3.75h13a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2H11l-4.25 3.25V17.25H5.5a2 2 0 0 1-2-2v-9.5a2 2 0 0 1 2-2z"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    <path
      d="M12 6.75c.45 2.3 1 2.85 3.3 3.3-2.3.45-2.85 1-3.3 3.3-.45-2.3-1-2.85-3.3-3.3 2.3-.45 2.85-1 3.3-3.3z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);
const CalendarOutline: NavIcon = ({ className }) => (
  <CalendarDays aria-hidden strokeWidth={1.75} className={className} />
);
const ClockOutline: NavIcon = ({ className }) => <Clock aria-hidden strokeWidth={1.75} className={className} />;

/** The crash sidebar's entries (dashboard design 2026-12-01; icons and "Dashboard" as in the design). */
const CRASH_NAV: readonly { key: string; label: string; icon: NavIcon; href: (exam: string) => string }[] = [
  { key: 'today', label: 'Dashboard', icon: HouseOutline, href: routes.dashboard },
  { key: 'plan', label: 'Full calendar', icon: CalendarOutline, href: routes.crashPlan },
  { key: 'catch-up', label: 'Catch up', icon: ClockOutline, href: routes.crashCatchUp },
  { key: 'doubt-solver', label: 'Ask Socrates', icon: AskOutline, href: routes.doubtSolver },
];

const NAV_SUFFIX: Record<string, (today: TodayData) => string | null> = {
  'catch-up': (today) => (today.catchUp.count > 0 ? String(today.catchUp.count) : null),
};

function navLabel(item: { key: string; label: string }, today: TodayData) {
  const suffix = NAV_SUFFIX[item.key]?.(today);
  return suffix ? `${item.label} · ${suffix}` : item.label;
}

/**
 * Desktop sidebar (dashboard design 2026-12-01): plan card, navigation, the plan tier at the bottom of the list, and
 * the collapse button pinned to the bottom (outside the scrolling list).
 */
export function CrashSidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { exam, today } = useCrash();
  const pathname = usePathname() ?? '';
  const { plan } = today;
  const linkBase = 'flex h-[52px] items-center gap-3 rounded-[12px] text-[16px] font-medium transition-colors';

  return (
    <aside
      aria-label="Crash course"
      className={cx(
        'bg-surface border-crash-line fixed top-[76px] left-0 z-30 hidden h-[calc(100dvh-76px)] flex-col border-r md:flex',
        collapsed ? 'w-[84px]' : 'w-[272px]',
      )}
    >
      <div className={cx('flex min-h-0 flex-1 flex-col overflow-y-auto pt-5', collapsed ? 'px-3' : 'px-4')}>
        {!collapsed && (
          <div className="bg-brand-50 flex flex-col gap-1.5 rounded-lg p-4">
            <p className="text-brand m-0 text-[13px] leading-5 font-semibold">
              {[plan.brand, plan.title].filter(Boolean).join(' · ')}
            </p>
            <p className="text-crash-ink m-0 text-[18px] leading-6 font-semibold">
              {plan.dayNumber > 0
                ? `Day ${plan.dayNumber} of ${plan.totalDays}`
                : `Starts in ${plan.daysToDayOne} ${plan.daysToDayOne === 1 ? 'day' : 'days'}`}
            </p>
            <ProgressBar value={plan.dayNumber} max={plan.totalDays} label="Plan progress" className="mt-1" />
            {plan.daysToFirstExam !== null && (
              <p className="text-crash-muted m-0 mt-1 text-[13px]">
                {plan.daysToFirstExam} {plan.daysToFirstExam === 1 ? 'day' : 'days'} to your first board paper
              </p>
            )}
          </div>
        )}

        <nav aria-label="Plan" className={cx('flex flex-col gap-1.5', collapsed ? 'mt-0' : 'mt-5')}>
          {CRASH_NAV.map((item) => {
            const href = item.href(exam.slug);
            const active = item.key === 'today' ? pathname === href : isActivePath(href, pathname);
            const label = navLabel(item, today);
            return (
              <Link
                key={item.key}
                href={href}
                aria-current={active ? 'page' : undefined}
                aria-label={collapsed ? label : undefined}
                title={collapsed ? label : undefined}
                className={cx(
                  linkBase,
                  collapsed ? 'justify-center' : 'px-4',
                  active ? 'bg-brand text-on-brand' : 'text-crash-ink hover:bg-canvas',
                )}
              >
                <item.icon className="size-[22px] shrink-0" />
                {!collapsed && <span className="truncate">{label}</span>}
              </Link>
            );
          })}
        </nav>

        {collapsed ? (
          <CollapsedTier />
        ) : (
          <div className="bg-brand-50 mt-auto mb-2 flex items-center gap-3 rounded-lg p-4">
            <CrownBadge />
            <TierBlock />
          </div>
        )}
      </div>

      <div className={cx('flex shrink-0 py-3', collapsed ? 'justify-center px-3' : 'justify-end px-4')}>
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="text-crash-ink hover:bg-canvas flex size-10 items-center justify-center rounded-md"
        >
          {collapsed ? (
            <PanelLeftOpen aria-hidden className="size-5" />
          ) : (
            <PanelLeftClose aria-hidden className="size-5" />
          )}
        </button>
      </div>
    </aside>
  );
}

/** Seven bars M–S: done days filled, today outlined. */
export function StreakBars({ streak }: { streak: TodayData['streak'] }) {
  return (
    <ol aria-label="This week" className="m-0 mt-3 grid list-none grid-cols-7 gap-1.5 p-0">
      {streak.week.map((day) => (
        <li
          key={day.date}
          className="flex flex-col items-center gap-2"
          aria-label={`${day.weekday}: ${day.done ? 'done' : 'not done'}${day.isToday ? ', today' : ''}`}
        >
          <span
            className={cx(
              'h-1.5 w-full rounded-full',
              day.done ? 'bg-brand' : day.isToday ? 'border-brand bg-surface border-[1.5px]' : 'bg-crash-track',
            )}
          />
          <span className={cx('text-[12px]', day.isToday ? 'text-crash-ink font-semibold' : 'text-crash-muted')}>
            {day.weekday}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** "Basic plan · Free · Upgrade to Topper ›" or "Topper plan · Valid till 30 Apr 2027". */
function CrownBadge() {
  return (
    <span className="border-crash-catch text-crash-catch bg-surface flex size-10 shrink-0 items-center justify-center rounded-full border-2">
      <Crown aria-hidden className="size-4" />
    </span>
  );
}

/** Collapsed sidebar: the plan's crown at the bottom (Topper → Manage plan, Basic → Upgrade to Topper). */
function CollapsedTier() {
  const { exam, today, classId } = useCrash();
  const topper = today.subscription.tier === 'topper';
  const label = topper ? 'Topper plan · Manage plan' : 'Basic plan · Upgrade to Topper';
  return (
    <Link
      href={topper ? routes.managePlans() : topperHref(exam, classId)}
      aria-label={label}
      title={label}
      className="bg-brand-50 mt-auto mb-2 flex h-[60px] items-center justify-center rounded-lg"
    >
      <CrownBadge />
    </Link>
  );
}

function TierBlock() {
  const { exam, today, classId } = useCrash();
  const { subscription } = today;
  if (subscription.tier === 'topper') {
    return (
      <span className="flex min-w-0 flex-col">
        <span className="text-crash-ink text-[14px] font-semibold">Topper plan</span>
        <span className="text-crash-muted text-[13px]">
          Till {subscription.accessEndDate ? formatAccess(subscription.accessEndDate) : 'the end of the course'}
        </span>
        <Link
          href={routes.managePlans()}
          className="text-brand mt-0.5 inline-flex items-center gap-1 text-[15px] font-semibold"
        >
          Manage plan
          <ChevronRight aria-hidden className="size-4" />
        </Link>
      </span>
    );
  }
  return (
    <span className="flex min-w-0 flex-col">
      <span className="text-crash-ink text-[14px] font-medium">Basic plan</span>
      <span className="text-crash-muted text-[13px]">Free</span>
      <Link
        href={topperHref(exam, classId)}
        className="text-brand mt-0.5 inline-flex items-center gap-1 text-[16px] font-semibold"
      >
        Upgrade to Topper
        <ChevronRight aria-hidden className="size-4" />
      </Link>
    </span>
  );
}

function formatAccess(iso: string) {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? iso
    : new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(
        date,
      );
}

/** The crash Topper checkout: the common purchase page with the exam and program preselected. */
export const topperHref = (exam: Pick<ExamConfig, 'slug'>, classId: number) =>
  routes.plansPurchase(exam.slug, { CLASSID: classId });

/** "Buy Topper · ₹999" */
export const buyLabel = (price: number | null) => (price ? `Buy Topper · ${rupees(price)}` : 'Buy Topper');

function AskIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden>
      <rect width="24" height="18" rx="5.76" className="fill-surface" />
      <path d="M5.28 17.5h7l-6 6-1-6Z" className="fill-surface" />
      <path
        d="M12 3.5c.66 4.84.66 4.84 5.5 5.5-4.84.66-4.84.66-5.5 5.5-.66-4.84-.66-4.84-5.5-5.5 4.84-.66 4.84-.66 5.5-5.5Z"
        className="fill-brand"
      />
    </svg>
  );
}

/** Catch up, the subject page, a session and a task draw their own phone bar (the session / day done screens don't). */
export function hasOwnBottomBar(pathname: string, examSlug: string): boolean {
  const path = pathname.replace(/\/+$/, '');
  return (
    path === routes.crashCatchUp(examSlug) ||
    path.startsWith(`/${examSlug}/chapter/`) ||
    new RegExp(`^/${examSlug}/sessions/[^/]+(/items/[^/]+)?$`).test(path)
  );
}

/**
 * Phone bottom bar (Figma v3.2): Home (Today) · Learn (the full plan) · Ask (raised; Ask Socrates) · Exam · Stats (marks,
 * streak and tests). The Exam tab is shown but disabled (user, 2026-12-07): not a link, like the desktop sidebar the
 * chapter tests list has no entry point. Pages with their own sticky bar (chapter, task) cover it.
 */
export function CrashBottomBar() {
  const { exam } = useCrash();
  const pathname = usePathname() ?? '';
  // Pages with their own action bar at the bottom (catch up, subject page, session, task) hide the tab bar: its raised
  // Ask button would stick out above their bar.
  if (hasOwnBottomBar(pathname, exam.slug)) return null;
  const tabs = [
    {
      key: 'home',
      label: 'Home',
      icon: House,
      href: routes.dashboard(exam.slug),
      match: [routes.dashboard(exam.slug)],
    },
    {
      key: 'learn',
      label: 'Learn',
      icon: BookOpen,
      href: routes.crashPlan(exam.slug),
      match: [routes.crashPlan(exam.slug), `/${exam.slug}/chapter`],
    },
    {
      key: 'stats',
      label: 'Stats',
      icon: ChartPie,
      href: routes.crashProgress(exam.slug),
      match: [routes.crashProgress(exam.slug)],
    },
  ];
  const tab = (t: (typeof tabs)[number]) => {
    const active = t.match.some((href) => pathname === href || pathname.startsWith(`${href}/`));
    return (
      <li key={t.key} className="flex flex-1 justify-center">
        <Link
          href={t.href}
          aria-current={active ? 'page' : undefined}
          className={cx(
            'flex flex-col items-center gap-1 py-1 text-[12px] font-semibold',
            active ? 'text-brand' : 'text-crash-muted',
          )}
        >
          <t.icon aria-hidden className="size-6" />
          {t.label}
        </Link>
      </li>
    );
  };
  return (
    <nav
      aria-label="Main"
      className="bg-surface border-crash-line fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="m-0 flex list-none items-end p-0 py-2">
        {tab(tabs[0]!)}
        {tab(tabs[1]!)}
        <li className="flex flex-1 justify-center">
          <Link
            href={routes.doubtSolver(exam.slug)}
            aria-label="Ask Socrates"
            className="text-crash-muted flex flex-col items-center gap-1 text-[12px] font-semibold"
          >
            <span className="border-surface bg-brand shadow-raised -mt-[34px] flex size-[60px] items-center justify-center rounded-full border-4">
              <AskIcon />
            </span>
            Ask
          </Link>
        </li>
        <li className="flex flex-1 justify-center">
          <span
            role="link"
            aria-disabled="true"
            aria-label="Exam (not available)"
            className="text-crash-faint flex cursor-not-allowed flex-col items-center gap-1 py-1 text-[12px] font-semibold opacity-60"
          >
            <ClipboardList aria-hidden className="size-6" />
            Exam
          </span>
        </li>
        {tab(tabs[2]!)}
      </ul>
    </nav>
  );
}
