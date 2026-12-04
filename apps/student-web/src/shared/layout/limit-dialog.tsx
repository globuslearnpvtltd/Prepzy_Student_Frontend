'use client';

import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@prepzy/design-system';
import Link from 'next/link';
import { useEffect, useState, type ComponentType } from 'react';
import { create } from 'zustand';
import { routes } from '@/shared/config/routes';
import { useOptionalExam } from '@/shared/hooks/use-exam';
import { onApiEvent } from '@/shared/lib/api-client';
import type { ApiError } from '@/shared/lib/errors';

/**
 * App-wide dialogs (plan limit, session expired) open over everything, chat panels and live talk included (those go up
 * to z-index 130; the shared Dialog's own 50 / 51 put this one behind an open chatbot), with the page behind blurred.
 */
export const TOP_DIALOG = {
  overlayClassName: 'z-[200] backdrop-blur-sm',
  className: 'z-[201]',
} as const;

/**
 * Where the dialog's upgrade button goes when a page knows better than "the exam's plans": crash course pages set the
 * crash Topper checkout of the program on screen ("Buy Topper"). Cleared when that page goes away.
 */
export interface UpgradeTarget {
  href: string;
  label: string;
  title: string;
  /**
   * The page's own dialog body (a `DialogContent`), drawn instead of the default title / message / buttons, e.g. the
   * crash course's "Today's Basic limit is used" sheet. Gets the 429 (message, `details.limit` / `used`) and close.
   */
  view?: ComponentType<{ error: ApiError; close: () => void }>;
}

export const useUpgradeTarget = create<{ target: UpgradeTarget | null; set: (target: UpgradeTarget | null) => void }>(
  (set) => ({
    target: null,
    set: (target) => set({ target }),
  }),
);

/** Shown whenever the backend reports a plan usage limit (HTTP 429). */
export function LimitDialog() {
  const exam = useOptionalExam();
  const target = useUpgradeTarget((state) => state.target);
  const upgrade: UpgradeTarget | null =
    target ?? (exam ? { href: routes.plansPurchase(exam.slug), label: 'See plans', title: 'Limit reached' } : null);
  const [error, setError] = useState<ApiError | null>(null);
  const message = error ? error.message || "You've reached your plan's limit." : null;
  const close = () => setError(null);

  useEffect(() => onApiEvent('rateLimited', setError), []);

  const View = upgrade?.view;
  return (
    <Dialog open={error !== null} onOpenChange={(open) => !open && close()}>
      {View && error ? (
        <View error={error} close={close} />
      ) : (
        <DialogContent overlayClassName={TOP_DIALOG.overlayClassName} className={TOP_DIALOG.className}>
          <DialogTitle>{upgrade?.title ?? 'Limit reached'}</DialogTitle>
          <DialogDescription>{message}</DialogDescription>
          <DialogFooter>
            {upgrade && (
              <Button asChild intent="secondary">
                <Link href={upgrade.href} onClick={close}>
                  {upgrade.label}
                </Link>
              </Button>
            )}
            <Button onClick={close}>Got it</Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
