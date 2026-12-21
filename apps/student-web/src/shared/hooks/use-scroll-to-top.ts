'use client';

import { useEffect, useRef } from 'react';

/** Scrolls the window to the top straight away (no smooth scrolling). */
export function scrollToTop() {
  if (typeof window !== 'undefined') window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
}

/**
 * Scrolls the window to the top whenever `key` changes after the first render: for steps inside one page (wizard
 * steps, report tabs), which don't change the URL, so the app-wide `ScrollToTop` doesn't see them.
 */
export function useScrollToTopOn(key: unknown) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    scrollToTop();
  }, [key]);
}
