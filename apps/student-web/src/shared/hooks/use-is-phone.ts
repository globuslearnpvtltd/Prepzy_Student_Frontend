'use client';

import { useSyncExternalStore } from 'react';

/** Below Tailwind's `md` breakpoint (768px): the app's phone layouts. */
const PHONE = '(max-width: 767.98px)';

const query = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(PHONE) : null;

function subscribe(onChange: () => void) {
  const list = query();
  list?.addEventListener('change', onChange);
  return () => list?.removeEventListener('change', onChange);
}

/**
 * True on phone-width screens, for layouts that differ too much from the desktop one to share markup (e.g. Prepzy
 * Advantage chapters, Figma Web + Responsive 04). False on the server and wherever matchMedia doesn't exist.
 */
export function useIsPhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => query()?.matches ?? false,
    () => false,
  );
}
