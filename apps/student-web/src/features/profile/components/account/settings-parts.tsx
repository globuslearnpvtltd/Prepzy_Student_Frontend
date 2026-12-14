'use client';

import { cx } from '@prepzy/design-system';
import type { ReactNode } from 'react';
import { Icon } from '../kit';

/** My Account's settings card ("LEARNING", "PLAN", …) and its rows. */

function Responsive({ mobile, desktop }: { mobile?: string; desktop: string }) {
  if (!mobile || mobile === desktop) return <>{desktop}</>;
  return (
    <>
      <span className="lg:hidden">{mobile}</span>
      <span className="hidden lg:inline">{desktop}</span>
    </>
  );
}

export function SettingsRow({
  name,
  glyph,
  title,
  mobileTitle,
  subtitle,
  mobileSubtitle,
  action,
  last,
  onClick,
}: {
  /** An icon of /illustrations/profile, or `glyph` (a drawn icon) instead. */
  name?: string;
  glyph?: ReactNode;
  title: string;
  mobileTitle?: string;
  subtitle: string;
  mobileSubtitle?: string;
  action?: ReactNode;
  last?: boolean;
  onClick?: () => void;
}) {
  const body = (
    <>
      <div className="bg-brand-75 shrink-0 rounded-[10px] p-[9px]">
        {glyph ?? (name ? <Icon name={name} size={18} /> : null)}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-[2px] text-left">
        <p className="text-account-ink text-[14px] leading-normal font-semibold">
          <Responsive mobile={mobileTitle} desktop={title} />
        </p>
        <p className="text-neutral-550 text-[12px] leading-normal">
          <Responsive mobile={mobileSubtitle} desktop={subtitle} />
        </p>
      </div>
      {action ?? <Icon name="chevron-right.svg" size={16} />}
    </>
  );
  const className = cx('flex w-full items-center gap-[14px] py-[14px]', !last && 'border-account-line border-b');
  // A row with its own button can't be a button itself.
  return onClick && !action ? (
    <button type="button" onClick={onClick} className={cx(className, 'cursor-pointer')}>
      {body}
    </button>
  ) : (
    <div className={className}>{body}</div>
  );
}

export function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="bg-surface border-account-line w-full rounded-[16px] border px-[16px] pt-[20px] pb-[8px] lg:px-[20px]">
      <p className="text-neutral-550 mb-[6px] text-[11px] leading-normal font-semibold tracking-[0.88px]">{title}</p>
      {children}
    </div>
  );
}
