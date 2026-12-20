'use client';

import { useRouter } from 'next/navigation';
import type { MouseEvent } from 'react';
import { canGoBackInApp } from '@/shared/lib/history';

/**
 * Back buttons go to the previous page, in every exam (user, 2026-12-08 for the crash course, 2026-12-18 for all).
 *
 * For a Back **link** (`<Link href={fallback} onClick={historyBack}>`): a plain click with an earlier page of the app in
 * this tab goes back in history; opened directly (no earlier page) or a ctrl / cmd / shift / middle click follows the
 * link's own `href`, so the link stays a real link.
 */
export function useHistoryBack() {
  const router = useRouter();
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    if (!canGoBackInApp()) return;
    event.preventDefault();
    router.back();
  };
}

/** For a Back **button**: `goBack(fallback)` goes to the previous page, else (opened directly) to `fallback`. */
export function useGoBack() {
  const router = useRouter();
  return (fallback: string) => {
    if (canGoBackInApp()) router.back();
    else router.push(fallback);
  };
}
