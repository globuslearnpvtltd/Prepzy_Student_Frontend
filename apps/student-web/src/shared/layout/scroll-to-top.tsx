'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { scrollToTop } from '@/shared/hooks/use-scroll-to-top';

/**
 * Every page opens at its top (user, 2026-12-19). Next only scrolls a new page into view when its top is out of sight,
 * which left pages such as the diagnostic and study plan opened part-way down. Runs when the path changes, not for
 * query or hash changes (filters, tabs, `#anchors`), and not for the browser's Back / Forward, which restore the
 * position the student left.
 */
export function ScrollToTop() {
  const pathname = usePathname();
  const previous = useRef(pathname);
  const traversing = useRef(false);

  useEffect(() => {
    const onPopState = () => {
      traversing.current = true;
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    if (traversing.current) {
      traversing.current = false;
      return;
    }
    scrollToTop();
  }, [pathname]);

  return null;
}
