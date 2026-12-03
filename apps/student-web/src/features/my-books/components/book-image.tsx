'use client';

import { useState } from 'react';

/** Prepzy Advantage: the cover shown for a book without its own image (or whose image fails to load). */
export const DEFAULT_BOOK_IMAGE = '/illustrations/subjects/bookImage.webp';

/** A book's cover from the CMS, else the default book image. Fills its box (`className` sizes and fits it). */
export function BookImage({ src, className }: { src: string | null | undefined; className?: string }) {
  // The URL that failed to load, so a new cover (another book, a CMS update) is tried again.
  const [failed, setFailed] = useState<string | null>(null);
  const shown = src && src !== failed ? src : DEFAULT_BOOK_IMAGE;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- book cover from the CMS (any host / size)
    <img
      src={shown}
      alt=""
      className={className}
      onError={shown === DEFAULT_BOOK_IMAGE ? undefined : () => setFailed(shown)}
    />
  );
}
