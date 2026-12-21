import Link from 'next/link';
import type { ReactNode } from 'react';
import { env } from '@/shared/config/env';

/**
 * Wraps a Prepzy logo: it opens the marketing website (env `marketingUrl`), like the student navbar's logo. Without a
 * marketing URL it links to `fallback`, or isn't a link at all when there is none.
 */
export function MarketingLogoLink({
  fallback,
  className,
  children,
}: {
  fallback?: string;
  className?: string;
  children: ReactNode;
}) {
  if (env.marketingUrl) {
    return (
      <a href={env.marketingUrl} aria-label="Prepzy website" className={className}>
        {children}
      </a>
    );
  }
  if (fallback) {
    return (
      <Link href={fallback} aria-label="Prepzy home" className={className}>
        {children}
      </Link>
    );
  }
  return <div className={className}>{children}</div>;
}
