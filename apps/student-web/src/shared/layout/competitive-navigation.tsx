'use client';

import { cx, Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '@prepzy/design-system';
import {
  Book,
  BookText,
  ChevronRight,
  ClipboardCheck,
  Crown,
  Ellipsis,
  LayoutGrid,
  Lock,
  SlidersHorizontal,
  X,
  type LucideIcon,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useActivePlan } from '@/features/auth';
import { useFeatureAccess } from '@/features/feature-access';
import { useActivePlanName } from '@/features/plans';
import type { ExamConfig } from '@/shared/config/exams';
import { isActivePath, isNavLocked, navigationFor, type NavItem } from '@/shared/config/navigation';
import { routes } from '@/shared/config/routes';
import { lockedClick, lockLabel } from './board-navigation';
import { useMobileNav } from './mobile-nav-store';
import { shellApi } from './shell-api';

/**
 * Where "Daily Practice" goes, like the previous app: today's live paper (its result once submitted),
 * else the latest month's first paper, else the Daily Practice page.
 */
export async function resolveDailyPractice(
  exam: ExamConfig,
  fetchLive = () => shellApi.liveDpp(exam),
): Promise<string> {
  try {
    const live = await fetchLive();
    if (live?.attempt?.status === 'submitted') return routes.testResult(exam.slug, 'dpp', live.attempt.attemptId);
    if (live) return routes.testPlayer(exam.slug, 'dpp', live.dppId);
    const latest = await shellApi.latestDppId(exam);
    if (latest) return routes.testPlayer(exam.slug, 'dpp', latest);
  } catch {
    // Fall through to the section page, which explains what's available.
  }
  return routes.dailyPractice(exam.slug);
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Share of the plan still left (bar in the expanded plan card). */
export function remainingPercent(expiryDate: string, durationMonths: number, now = Date.now()): number {
  const end = new Date(expiryDate);
  const start = new Date(end);
  start.setMonth(start.getMonth() - durationMonths);
  const total = end.getTime() - start.getTime();
  if (!(total > 0)) return 0;
  return Math.min(100, Math.max(0, ((end.getTime() - now) / total) * 100));
}

/**
 * NEET sidebar icons from the Figma design (public/icons/neet-sidebar), by nav item key. They're drawn as CSS masks
 * so the active / inactive colour comes from `currentColor`. Items without a design icon keep their own.
 */
// const DESIGN_ICONS: Partial<Record<string, string>> = {
//   dashboard: '/icons/neet-sidebar/dashboard.svg',
//   notes: '/icons/neet-sidebar/notes.svg',
//   'daily-practice': '/icons/neet-sidebar/daily-practice.svg',
//   'mock-tests': '/icons/neet-sidebar/mock-tests.svg',
//   'pyq-library': '/icons/neet-sidebar/pyq-library.svg',
//   'custom-exam': '/icons/neet-sidebar/custom-exam.svg',
// };

// function NavIcon({ nav, active }: { nav: NavItem; active: boolean }) {
//   const color = active ? 'text-brand' : 'text-rail-icon';
//   const src = DESIGN_ICONS[nav.key];
//   if (!src) return <nav.icon aria-hidden className={cx('size-7 shrink-0', color)} strokeWidth={2} />;
//   return <MaskIcon src={src} className={cx('size-6', color)} />;
// }

/** A design icon drawn in `currentColor` (a CSS mask). */
function MaskIcon({ src, className }: { src: string; className: string }) {
  const mask = `url(${src}) center / contain no-repeat`;
  return <span aria-hidden className={cx('shrink-0 bg-current', className)} style={{ mask, WebkitMask: mask }} />;
}

function PlanCard({ exam, onNavigate }: { exam: ExamConfig; onNavigate: () => void }) {
  const plan = useActivePlan(exam).data;
  const name = useActivePlanName(exam, plan);
  if (!plan) return null;
  const hasExpiry = !!plan.expiryDate && plan.durationMonths > 0 && !Number.isNaN(new Date(plan.expiryDate).getTime());
  return (
    <div className="mt-auto pt-6">
      {/* Collapsed rail: crown only. Expanded (hover / mobile drawer): the full card. */}
      <div className="bg-rail-active border-rail-active-line flex size-16 items-center justify-center rounded-[16px] border border-solid group-hover/rail:hidden group-data-[open=true]/rail:hidden max-md:hidden">
        <Crown aria-hidden className="text-brand size-7" />
      </div>
      <div className="bg-rail-active border-rail-active-line hidden w-[199px] rounded-[16px] border border-solid p-3 group-hover/rail:block group-data-[open=true]/rail:block max-md:block">
        <span className="text-foreground-muted flex items-center gap-2 text-[12px] font-medium">
          <span className="bg-success size-2 rounded-full" />
          Active plan
        </span>
        <p className="text-foreground mt-2 text-[15px] leading-snug font-bold break-words">{name}</p>
        {hasExpiry && plan.expiryDate && (
          <>
            <p className="text-foreground-muted mt-0.5 text-[12px]">Ends {formatDate(plan.expiryDate)}</p>
            <div className="bg-brand-150 mt-2 h-1.5 w-full overflow-hidden rounded-full">
              <div
                className="bg-brand h-full rounded-full"
                style={{ width: `${remainingPercent(plan.expiryDate, plan.durationMonths)}%` }}
              />
            </div>
          </>
        )}
        <Link
          href={routes.managePlans()}
          onClick={onNavigate}
          className="text-brand mt-2 inline-block text-[13px] font-semibold hover:underline"
        >
          Manage plan
        </Link>
      </div>
    </div>
  );
}

/**
 * Competitive (NEET) sidebar (Figma "Sidebar" 823:18189): a 92px icon rail (64px icon tiles) that expands over the
 * page to the 227px labelled sidebar on hover. On mobile it's a drawer opened from the header's menu button.
 */
export function CompetitiveSidebar({ exam, rail = true }: { exam: ExamConfig; rail?: boolean }) {
  const pathname = usePathname();
  const { open, setOpen } = useMobileNav();
  const { restricted } = useFeatureAccess(exam);
  const close = () => setOpen(false);

  useEffect(() => setOpen(false), [pathname, setOpen]);

  const item = (nav: NavItem) => {
    const href = nav.href(exam.slug);
    const active = isActivePath(href, pathname);
    // Competitive items have no plan locks; only the institute's (features/feature-access).
    const locked = isNavLocked(nav, { hasPlan: true, hasStudyPlan: true, restricted });
    // 64px row, 18px inset (17px + the 1px border that only the active item shows).
    const className = cx(
      'flex h-16 w-full items-center gap-[10px] rounded-[16px] border border-solid px-[17px] text-[14px] transition-colors',
      active
        ? 'bg-rail-active border-rail-active-line text-rail-active-text font-semibold'
        : 'text-rail-text hover:bg-canvas border-transparent font-medium',
    );
    const body = (
      <>
        <span className="relative shrink-0">
          <nav.icon aria-hidden className="size-[22px]" strokeWidth={2} />
          {locked && (
            <span
              title={lockLabel(locked)}
              className="bg-surface text-brand absolute -top-1.5 -right-1.5 rounded-full p-0.5 shadow-sm"
            >
              <Lock aria-label={lockLabel(locked)} className="size-3" />
            </span>
          )}
        </span>
        {/* <NavIcon nav={nav} active={active} /> */}
        <span className="whitespace-nowrap opacity-0 transition-opacity delay-75 duration-200 group-hover/rail:opacity-100 group-data-[open=true]/rail:opacity-100 max-md:opacity-100">
          {nav.label}
        </span>
      </>
    );
    return (
      <li key={nav.key}>
        {locked ? (
          <button
            type="button"
            onClick={lockedClick(nav, locked)}
            aria-label={nav.label}
            aria-disabled="true"
            title={lockLabel(locked)}
            className={cx(className, 'cursor-not-allowed opacity-60')}
          >
            {body}
          </button>
        ) : (
          <Link
            href={href}
            onClick={close}
            aria-label={nav.label}
            aria-current={active ? 'page' : undefined}
            className={className}
          >
            {body}
          </Link>
        )}
      </li>
    );
  };

  return (
    <>
      {open && <div className="fixed inset-0 z-[90] bg-neutral-950/40 md:hidden" onClick={close} aria-hidden="true" />}
      {rail && <div className="bg-surface hidden w-[92px] shrink-0 md:block" aria-hidden="true" />}
      <aside
        data-open={open}
        className={cx(
          // Same 14px side padding collapsed and expanded, so the icons don't move when the rail opens.
          'group/rail border-rail-line bg-surface fixed left-0 flex [scrollbar-width:none] flex-col overflow-x-hidden overflow-y-auto border-r-2 border-solid px-[14px] py-10 transition-all duration-300 [&::-webkit-scrollbar]:hidden',
          'top-0 z-[100] h-dvh w-[227px] md:top-[76px] md:z-30 md:h-[calc(100dvh-76px)] md:w-[92px] md:translate-x-0 md:hover:w-[227px]',
          open ? 'translate-x-0' : '-translate-x-full',
          // Chapter pages show the chapter sidebar instead; the menu drawer still opens on mobile.
          !rail && 'md:hidden',
        )}
      >
        <div className="-mt-6 mb-2 flex justify-end md:hidden">
          <button type="button" onClick={close} aria-label="Close menu" className="text-foreground-muted p-2">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <nav aria-label="Main">
          <ul className="flex flex-col gap-0">{navigationFor(exam).map(item)}</ul>
        </nav>
        <PlanCard exam={exam} onNavigate={close} />
      </aside>
    </>
  );
}

/* ------------------------------ phone tab bar ------------------------------ */

/** Competitive exams whose phones get the tab bar and More sheet instead of the menu drawer, by exam_slice. */
const TAB_BAR_EXAMS = new Set(['cuet-ug']);
export const hasTabBar = (exam: Pick<ExamConfig, 'examSlice'>) => TAB_BAR_EXAMS.has(exam.examSlice.toLowerCase());

const CUET_ICONS = '/illustrations/cuet';

type Destination = { label: string; href: (exam: string) => string; icon: LucideIcon | string };

/** Either side of the raised Socrates button. */
const TABS: [Destination[], Destination[]] = [
  [
    { label: 'Home', href: routes.dashboard, icon: LayoutGrid },
    { label: 'DPPs', href: routes.dailyPractice, icon: `${CUET_ICONS}/tab-dpps.svg` },
  ],
  [{ label: 'Tests', href: routes.mockTests, icon: ClipboardCheck }],
];

/** The More sheet's rows. */
const MORE: (Destination & { text: string })[] = [
  { label: 'Notes', text: 'Short notes for every chapter', href: routes.notes, icon: Book },
  {
    label: 'Subject mocks',
    text: 'Full test for one subject',
    href: (exam) => `${routes.mockTests(exam)}?variant=subject`,
    icon: ClipboardCheck,
  },
  { label: 'Past papers', text: 'NTA papers from 2022', href: routes.pyqLibrary, icon: BookText },
  { label: 'Custom tests', text: 'Make your own test', href: routes.customTest, icon: SlidersHorizontal },
  {
    label: 'Progress',
    text: 'Accuracy and scores',
    href: (exam) => `${routes.dashboard(exam)}#performance-title`,
    icon: `${CUET_ICONS}/more-progress.svg`,
  },
];

function DestinationIcon({ icon, className }: { icon: Destination['icon']; className: string }) {
  if (typeof icon === 'string') return <MaskIcon src={icon} className={className} />;
  const Icon = icon;
  return <Icon aria-hidden className={cx('shrink-0', className)} />;
}

const tabLabel = (active: boolean) =>
  cx('text-xs leading-[14px]', active ? 'text-brand-700 font-semibold' : 'text-cuet-muted font-medium');

function TabPill({ icon, active }: { icon: Destination['icon']; active: boolean }) {
  return (
    <span
      className={cx(
        'flex h-[30px] w-12 items-center justify-center rounded-full',
        active ? 'bg-cuet-chip text-brand-700' : 'text-cuet-muted',
      )}
    >
      <DestinationIcon icon={icon} className="size-[22px]" />
    </span>
  );
}

/** Phone navigation: Home · DPPs · Socrates (raised) · Tests · More (a sheet with the other sections). */
export function CompetitiveTabBar({ exam }: { exam: ExamConfig }) {
  const pathname = usePathname();
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [pathname]);

  const tab = ({ label, href, icon }: Destination) => {
    const to = href(exam.slug);
    const active = isActivePath(to, pathname);
    return (
      <Link
        key={label}
        href={to}
        aria-current={active ? 'page' : undefined}
        className="flex min-w-0 flex-1 flex-col items-center gap-1"
      >
        <TabPill icon={icon} active={active} />
        <span className={tabLabel(active)}>{label}</span>
      </Link>
    );
  };
  const socrates = routes.doubtSolver(exam.slug);

  return (
    <nav
      aria-label="Main"
      className="bg-surface border-cuet-nav-line fixed inset-x-0 bottom-0 z-40 flex h-[84px] items-start border-t px-2 pt-2 pb-[max(20px,env(safe-area-inset-bottom))] shadow-[0_-6px_9px_rgb(30_30_30/0.06)] md:hidden"
    >
      {TABS[0].map(tab)}
      <Link href={socrates} className="flex min-w-0 flex-1 flex-col items-center gap-1">
        <span className="from-cuet-tab-socrates to-brand-700 relative -mt-[38px] size-16 overflow-hidden rounded-full bg-linear-[160deg] from-8% to-92% shadow-[0_0_0_4px_var(--color-surface),0_10px_22px_rgb(61_52_139/0.35)]">
          <Image
            src={`${CUET_ICONS}/socrates.png`}
            alt=""
            aria-hidden
            width={70}
            height={70}
            className="absolute top-0.5 left-[-3px] size-[70px] max-w-none object-cover"
          />
        </span>
        <span className={tabLabel(true)}>Socrates</span>
      </Link>
      {TABS[1].map(tab)}
      <Dialog open={more} onOpenChange={setMore}>
        <DialogTrigger className="flex min-w-0 flex-1 flex-col items-center gap-1">
          <TabPill icon={Ellipsis} active={more} />
          <span className={tabLabel(more)}>More</span>
        </DialogTrigger>
        <DialogContent
          aria-describedby={undefined}
          overlayClassName="bg-cuet-scrim/55"
          className="top-auto bottom-0 left-0 flex w-full max-w-none transform-none flex-col gap-0 rounded-none rounded-t-[28px] px-4 pt-2.5 pb-[max(28px,env(safe-area-inset-bottom))] md:hidden"
        >
          <span aria-hidden className="bg-cuet-grabber mx-auto h-[5px] w-10 rounded-[3px]" />
          <div className="flex h-14 items-center justify-between">
            <DialogTitle className="text-xl font-bold text-neutral-900">More</DialogTitle>
            <DialogClose
              aria-label="Close"
              className="border-brand-175 text-brand-700 flex size-11 items-center justify-center rounded-[14px] border"
            >
              <X aria-hidden className="size-3.5" />
            </DialogClose>
          </div>
          <ul className="mt-2 flex flex-col gap-2">
            {MORE.map(({ label, text, href, icon }) => (
              <li key={label}>
                <Link
                  href={href(exam.slug)}
                  onClick={() => setMore(false)}
                  className="border-cuet-divider flex h-16 items-center gap-3.5 rounded-[16px] border px-3"
                >
                  <span className="bg-cuet-chip text-brand-700 flex size-10 shrink-0 items-center justify-center rounded-[12px]">
                    <DestinationIcon icon={icon} className="size-5" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-md leading-[22px] font-semibold text-neutral-900">{label}</span>
                    <span className="text-neutral-625 text-xs">{text}</span>
                  </span>
                  <ChevronRight aria-hidden className="text-neutral-625 size-4 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </nav>
  );
}
