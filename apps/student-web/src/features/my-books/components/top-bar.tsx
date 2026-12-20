'use client';

import { cx } from '@prepzy/design-system';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import { useIsPhone } from '@/shared/hooks/use-is-phone';
import { ASSETS, MaskIcon } from './kit';
import { useGoBack } from '@/shared/hooks/use-history-back';

export interface Crumb {
  label: string;
  /** Omitted for the current page and for crumbs that aren't pages of their own. */
  href?: string | null;
}

/** The phone top bar (Figma Web + Responsive M · 06–08): what it says and what back does. */
export interface PhoneBar {
  title: string;
  subtitle?: string | null;
  /** Instead of going back (e.g. "Leave the Workbook?"). */
  onBack?: () => void;
  /** At the right end, in place of `action`. */
  action?: ReactNode;
}

/**
 * Back + breadcrumbs (Dashboard › … › current page), Figma 04 / 05. `action` sits at the right end of the breadcrumb
 * bar (the notes page's "Mark as read"). On small screens only the last crumb is shown after Dashboard; with `phone`,
 * phones get the page's own fixed top bar instead (back, title, subtitle, action) in the app header's place.
 */
export function TopBar({
  crumbs,
  action,
  phone,
  onBack,
}: {
  crumbs: Crumb[];
  action?: ReactNode;
  phone?: PhoneBar;
  /** Desktop Back (default: the browser's back), e.g. the player's "Leave the workbook?". */
  onBack?: () => void;
}) {
  const exam = useExam();
  const isPhone = useIsPhone();
  const goBack = useGoBack();
  const back = () => goBack(routes.dashboard(exam.slug));
  if (phone && isPhone) {
    return (
      <div className="bg-surface fixed inset-x-0 top-0 z-[60] flex h-[70px] items-center gap-3 px-4">
        <button
          type="button"
          onClick={phone.onBack ?? back}
          aria-label="Back"
          className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-neutral-50 text-neutral-900"
        >
          <ChevronLeft aria-hidden className="size-5" />
        </button>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="m-0 truncate text-[17px] leading-6 font-semibold text-neutral-900">{phone.title}</p>
          {phone.subtitle && (
            <p className="text-spotlight-muted m-0 truncate text-[12px] leading-[18px]">{phone.subtitle}</p>
          )}
        </div>
        {phone.action}
      </div>
    );
  }
  return (
    <div className="flex w-full items-center gap-2.5 sm:gap-4">
      {/* Phones: an icon button (the bar keeps room for the current page's name). */}
      <button
        type="button"
        onClick={onBack ?? back}
        aria-label="Back"
        className="border-spotlight-tile bg-surface text-spotlight-text flex size-12 shrink-0 items-center justify-center gap-4 rounded-[16px] border text-[14px] leading-5 font-semibold hover:bg-neutral-50 sm:h-[62px] sm:w-auto sm:justify-start sm:rounded-[20px] sm:px-5"
      >
        <MaskIcon src={`${ASSETS}/icon-back.svg`} size={16} />
        <span className="hidden sm:inline">Back</span>
      </button>
      <nav
        aria-label="Breadcrumb"
        className="border-spotlight-tile bg-surface flex h-12 min-w-0 flex-1 items-center justify-between gap-3 rounded-[16px] border px-4 sm:h-[62px] sm:rounded-[20px] sm:px-5"
      >
        <ol className="m-0 flex min-w-0 list-none items-center gap-2.5 p-0 text-[14px] leading-5">
          <li className="shrink-0">
            <Link href={routes.dashboard(exam.slug)} className="text-brand-700 font-bold hover:underline">
              Dashboard
            </Link>
          </li>
          {crumbs.map((crumb, index) => {
            const last = index === crumbs.length - 1;
            return (
              <Fragment key={index}>
                <li aria-hidden className={cx('text-spotlight-caption shrink-0', !last && 'hidden sm:block')}>
                  <MaskIcon src={`${ASSETS}/icon-crumb.svg`} size={16} />
                </li>
                <li className={cx('text-spotlight-muted min-w-0 truncate font-semibold', !last && 'hidden sm:block')}>
                  {crumb.href ? (
                    <Link href={crumb.href} className="hover:text-brand-700 hover:underline">
                      {crumb.label}
                    </Link>
                  ) : (
                    <span aria-current={last ? 'page' : undefined}>{crumb.label}</span>
                  )}
                </li>
              </Fragment>
            );
          })}
        </ol>
        {action}
      </nav>
    </div>
  );
}
