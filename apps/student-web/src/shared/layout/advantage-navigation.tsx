'use client';

import { cx } from '@prepzy/design-system';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ExamConfig } from '@/shared/config/exams';
import { isActivePath, navigationFor, type NavItem } from '@/shared/config/navigation';

const SOCRATES_ART = '/illustrations/prepzy-advantage/socrates';

/**
 * Prepzy Advantage sidebar (Figma 455:1911), from md up: a 120px rail of icon tiles that widens over the page on hover
 * to show the names, like the competitive rail. Phones get {@link AdvantageBottomBar} instead.
 */
export function AdvantageSidebar({ exam }: { exam: ExamConfig }) {
  const pathname = usePathname();

  const item = (nav: NavItem) => {
    const href = nav.href(exam.slug);
    const active = isActivePath(href, pathname);
    if (nav.key === 'ask-socrates') {
      // Socrates popping out of his tile; on the open rail, the purple "Ask Socrates · Stuck? Just ask" card.
      const shown = 'transition-opacity delay-75 duration-200';
      return (
        <li key={nav.key}>
          <Link
            href={href}
            aria-label={nav.label}
            aria-current={active ? 'page' : undefined}
            className="relative block h-16 w-full rounded-[16px]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- static art (Figma 722:1890) */}
            <img
              src={`${SOCRATES_ART}/nav-socrates.svg`}
              alt=""
              aria-hidden
              width={89}
              height={95}
              className={cx(
                'pointer-events-none absolute top-[-11px] left-[-10px] max-w-none group-hover/rail:opacity-0',
                shown,
              )}
            />
            <span
              aria-hidden
              className={cx(
                'bg-brand-700 absolute inset-0 flex flex-col justify-center gap-0.5 rounded-[16px] pl-4 opacity-0 group-hover/rail:opacity-100',
                shown,
              )}
            >
              <span className="text-on-brand text-[15px] leading-5 font-semibold whitespace-nowrap">Ask Socrates</span>
              <span className="text-on-brand/75 text-[12px] leading-4 whitespace-nowrap">Stuck? Just ask</span>
            </span>
            {/* eslint-disable-next-line @next/next/no-img-element -- Socrates popping out of the card */}
            <img
              src={`${SOCRATES_ART}/socrates-pop-out.png`}
              alt=""
              aria-hidden
              width={62}
              height={76}
              className={cx(
                'pointer-events-none absolute right-1 bottom-0 h-[76px] w-[62px] rounded-b-[16px] object-cover opacity-0 group-hover/rail:opacity-100',
                shown,
              )}
            />
          </Link>
        </li>
      );
    }
    return (
      <li key={nav.key}>
        <Link
          href={href}
          aria-label={nav.label}
          aria-current={active ? 'page' : undefined}
          className={cx(
            'flex h-16 w-full items-center gap-3.5 rounded-[16px] border px-[17px] text-[15px] font-semibold transition-colors',
            active
              ? 'border-spotlight-track bg-spotlight-tile text-brand-700'
              : 'text-spotlight-caption border-transparent hover:bg-neutral-50 hover:text-neutral-600',
          )}
        >
          <nav.icon aria-hidden className="size-7 shrink-0" />
          <span className="whitespace-nowrap opacity-0 transition-opacity delay-75 duration-200 group-hover/rail:opacity-100">
            {nav.label}
          </span>
        </Link>
      </li>
    );
  };

  return (
    <aside
      className={cx(
        'group/rail bg-surface fixed top-[76px] left-0 z-30 hidden h-[calc(100dvh-76px)] w-[120px] flex-col overflow-x-hidden overflow-y-auto border-r-2 border-neutral-50 transition-all duration-300 md:flex',
        'hover:w-[240px] hover:shadow-[8px_0_24px_rgba(61,52,139,0.08)]',
      )}
    >
      <nav aria-label="Main" className="px-7 pt-10 pb-6">
        <ul className="m-0 flex list-none flex-col gap-4 p-0">{navigationFor(exam).map(item)}</ul>
      </nav>
    </aside>
  );
}

/** Phone tabs (Figma Web + Responsive 650:1035), in this order; Socrates is the raised tile in the middle. */
const TABS: { key: string; label: string }[] = [
  { key: 'dashboard', label: 'Home' },
  { key: 'my-books', label: 'Books' },
  { key: 'ask-socrates', label: 'Socrates' },
  { key: 'progress', label: 'Progress' },
];

/** Prepzy Advantage phone navigation: a bottom tab bar (Home · Books · Socrates · Progress). */
export function AdvantageBottomBar({ exam }: { exam: ExamConfig }) {
  const pathname = usePathname();
  const items = navigationFor(exam);
  const tabs = TABS.flatMap((tab) => {
    const nav = items.find((item) => item.key === tab.key);
    return nav ? [{ ...tab, nav }] : [];
  });

  return (
    <nav
      aria-label="Main"
      className="bg-surface border-advantage-nav-line fixed inset-x-0 bottom-0 z-40 flex items-end rounded-t-[24px] border-t px-2 pt-2.5 pb-[max(16px,env(safe-area-inset-bottom))] shadow-[0_-4px_10px_rgba(61,51,140,0.08)] md:hidden"
    >
      {tabs.map(({ key, label, nav }) => {
        const href = nav.href(exam.slug);
        const active = isActivePath(href, pathname);
        const labelClass = cx(
          'text-[11px] leading-none whitespace-nowrap',
          active ? 'text-brand-700 font-semibold' : 'text-advantage-tab-idle font-medium',
        );
        return (
          <Link
            key={key}
            href={href}
            aria-current={active ? 'page' : undefined}
            className="flex min-w-0 flex-1 flex-col items-center gap-1"
          >
            {key === 'ask-socrates' ? (
              <>
                <span className="border-advantage-socrates-tile-line from-advantage-socrates-tile-from to-advantage-socrates-tile-to relative -mt-4 mb-0.5 block h-[46px] w-[54px] rounded-[16px] border bg-linear-to-b shadow-[0_8px_8px_rgba(224,138,18,0.45)]">
                  {/* eslint-disable-next-line @next/next/no-img-element -- Socrates popping out of his tile */}
                  <img
                    src={`${SOCRATES_ART}/socrates-pop-out.png`}
                    alt=""
                    aria-hidden
                    width={46}
                    height={56}
                    className="absolute top-[-10px] left-[3px] h-[56px] w-[46px] rounded-b-[11px] object-cover"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element -- decorative sparkle */}
                  <img
                    src={`${SOCRATES_ART}/nav-sparkle.svg`}
                    alt=""
                    aria-hidden
                    width={14}
                    height={14}
                    className="absolute top-[-19px] left-[45px]"
                  />
                </span>
                <span className={labelClass}>{label}</span>
              </>
            ) : (
              <>
                <span
                  className={cx(
                    'flex h-8 w-14 items-center justify-center rounded-full',
                    active ? 'bg-spotlight-panel text-brand-700' : 'text-advantage-tab-idle',
                  )}
                >
                  <nav.icon aria-hidden className="size-[22px]" />
                </span>
                <span className={labelClass}>{label}</span>
              </>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
