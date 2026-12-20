'use client';

import Link from 'next/link';
import type { ComponentProps } from 'react';
import { useHistoryBack } from '@/shared/hooks/use-history-back';

/**
 * A Back link: goes to the previous page when the tab has one in the app, else to its `href` (opened directly, or a
 * ctrl / cmd / middle click). Same props as next/link.
 */
export function HistoryBackLink({ onClick, ...props }: ComponentProps<typeof Link>) {
  const historyBack = useHistoryBack();
  return (
    <Link
      {...props}
      onClick={(event) => {
        onClick?.(event);
        historyBack(event);
      }}
    />
  );
}
