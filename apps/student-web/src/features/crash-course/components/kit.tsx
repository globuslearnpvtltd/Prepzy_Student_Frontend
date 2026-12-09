'use client';

import { cx } from '@prepzy/design-system';
import {
  Atom,
  BookOpen,
  Calculator,
  ChevronLeft,
  CircleCheck,
  ClipboardList,
  Dna,
  FileText,
  Globe,
  Landmark,
  Languages,
  Lock,
  NotebookPen,
  TestTube,
  Video,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ComponentProps, ComponentType, MouseEvent, ReactNode } from 'react';
import { userMessage } from '@/shared/lib/errors';
import { canGoBackInApp } from '@/shared/lib/history';
import type { CrashState, ItemType, Subject } from '../api';

/** White card with a thin border (~16px radius), the crash pages' one container. */
export function Card({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section className={cx('bg-surface border-crash-line shadow-crash-card rounded-lg border', className)} {...props} />
  );
}

/** Serif heading (Noto Serif token). */
export function SerifTitle({
  as: Tag = 'h2',
  className,
  ...props
}: { as?: 'h1' | 'h2' | 'h3' } & ComponentProps<'h2'>) {
  return (
    <Tag className={cx('font-crash-serif text-crash-ink m-0 font-semibold tracking-[-0.01em]', className)} {...props} />
  );
}

/** Small brand-coloured line above a title ("Today · Day 20 of 65", "Maths · Chapter 5"). */
export function Eyebrow({
  className,
  tone = 'brand',
  ...props
}: { tone?: 'brand' | 'done' | 'muted' } & ComponentProps<'p'>) {
  return (
    <p
      className={cx(
        'm-0 text-[13px] leading-5 font-semibold',
        tone === 'brand' ? 'text-brand' : tone === 'done' ? 'text-crash-done' : 'text-crash-muted',
        className,
      )}
      {...props}
    />
  );
}

export function ProgressBar({
  value,
  max,
  tone = 'brand',
  label,
  className,
}: {
  value: number;
  max: number;
  tone?: 'brand' | 'done' | 'buy';
  label?: string;
  className?: string;
}) {
  const percent = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-label={label}
      className={cx('bg-crash-track h-1.5 w-full overflow-hidden rounded-full', className)}
    >
      <div
        className={cx(
          'h-full rounded-full',
          tone === 'brand' ? 'bg-brand' : tone === 'done' ? 'bg-crash-done' : 'bg-crash-buy',
        )}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

/** Round progress ring ("1 of 3"); `tone` catch draws the amber part-done arc of a day tile. */
export function Ring({
  done,
  total,
  size = 72,
  tone = 'brand',
  children,
  label,
}: {
  done: number;
  total: number;
  size?: number;
  tone?: 'brand' | 'catch' | 'light';
  children?: ReactNode;
  label?: string;
}) {
  const stroke = size > 40 ? 6 : 3;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const part = total > 0 ? Math.min(1, done / total) : 0;
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      aria-label={label}
      role={label ? 'img' : undefined}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          className={tone === 'light' ? 'stroke-brand-600' : 'stroke-crash-track'}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${circumference * part} ${circumference}`}
          className={tone === 'catch' ? 'stroke-crash-catch' : tone === 'light' ? 'stroke-surface' : 'stroke-brand'}
        />
      </svg>
      {children && <span className="absolute inset-0 flex items-center justify-center">{children}</span>}
    </span>
  );
}

type IconComponent = ComponentType<{ className?: string }>;

/** Maths (design 2026-12-07): an italic serif "f(x)". */
function MathsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <text
        x="2.5"
        y="17.5"
        fontFamily="var(--font-crash-serif), serif"
        fontStyle="italic"
        fontSize="16"
        fontWeight="500"
      >
        f
      </text>
      <text x="9.5" y="17" fontFamily="var(--font-crash-sans), sans-serif" fontSize="8.5" fontWeight="700">
        (x)
      </text>
    </svg>
  );
}

/** Science (design 2026-12-07): two small blocks over a three-part tray, in the lucide stroke style. */
function ScienceIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <rect x="5" y="4" width="5" height="5" rx="1.5" />
      <rect x="14" y="4" width="5" height="5" rx="1.5" />
      <rect x="4" y="11.5" width="16" height="8.5" rx="2" />
      <path d="M9.33 11.5v8.5M14.67 11.5v8.5" />
    </svg>
  );
}

/**
 * Subject icons of the designs (f(x) Maths, the tray Science, globe Social Science, translate for languages).
 * Social science is matched before science ("SOCIAL SCIENCE" showed the science icon).
 */
const SUBJECT_ICONS: [RegExp, IconComponent][] = [
  [/math/i, MathsIcon],
  [/physics/i, Atom],
  [/chem/i, TestTube],
  [/bio/i, Dna],
  [/social|history|geograph|civics/i, Globe],
  [/science/i, ScienceIcon],
  [/politic|econom/i, Landmark],
  [/english|hindi|sanskrit|language|urdu/i, Languages],
  [/account|business/i, Calculator],
];

export function subjectIcon(name: string): IconComponent {
  return SUBJECT_ICONS.find(([pattern]) => pattern.test(name))?.[1] ?? BookOpen;
}

export function SubjectIcon({
  subject,
  tone = 'brand',
  size = 'md',
}: {
  subject: Pick<Subject, 'name'>;
  tone?: 'brand' | 'done' | 'muted' | 'catch';
  size?: 'sm' | 'md';
}) {
  const Icon = subjectIcon(subject.name);
  return (
    <span
      aria-hidden
      className={cx(
        'flex shrink-0 items-center justify-center rounded-[12px]',
        size === 'md' ? 'size-12' : 'size-9',
        tone === 'done'
          ? 'bg-crash-done-soft text-crash-done'
          : tone === 'muted'
            ? 'bg-crash-chip text-crash-muted'
            : tone === 'catch'
              ? 'bg-crash-catch-soft text-crash-catch'
              : 'bg-brand-75 text-brand',
      )}
    >
      <Icon className={size === 'md' ? 'size-5' : 'size-4'} />
    </span>
  );
}

const ITEM_ICONS: Record<ItemType, LucideIcon> = {
  lecture_video: Video,
  summary_video: Video,
  chapter_notes: FileText,
  notes_recap: FileText,
  ncert_questions: NotebookPen,
  ncert_not_yet: NotebookPen,
  chapter_pyq: ClipboardList,
  pyq_wrong: ClipboardList,
  pyq_mixed_timed: ClipboardList,
  chapter_test: ClipboardList,
  mock_paper: ClipboardList,
  pyq_paper: ClipboardList,
};

export function ItemIcon({ type, className }: { type: ItemType; className?: string }) {
  const Icon = ITEM_ICONS[type];
  return <Icon aria-hidden className={cx('size-5 shrink-0', className)} />;
}

export function DoneTick({ className, label = 'Done' }: { className?: string; label?: string }) {
  return <CircleCheck aria-label={label} className={cx('text-crash-done size-5 shrink-0', className)} />;
}

export function Padlock({ className, label = 'Locked' }: { className?: string; label?: string }) {
  return <Lock aria-label={label} className={cx('text-crash-faint size-[18px] shrink-0', className)} />;
}

/** Pill chips: grey ("Day 22", "Opens Day 61"), brand ("Today"), green done, amber catch-up. */
export function Chip({
  tone = 'grey',
  className,
  ...props
}: { tone?: 'grey' | 'brand' | 'done' | 'catch' | 'solid' } & ComponentProps<'span'>) {
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center rounded-[8px] px-2 py-0.5 text-[12px] leading-5 font-semibold whitespace-nowrap',
        tone === 'grey' && 'bg-crash-chip text-crash-ink',
        tone === 'brand' && 'bg-brand-75 text-brand',
        tone === 'done' && 'bg-crash-done-soft text-crash-done',
        tone === 'catch' && 'bg-crash-catch-soft text-crash-catch',
        tone === 'solid' && 'bg-brand text-on-brand',
        className,
      )}
      {...props}
    />
  );
}

/** Chip tone of a session state (calendar chips, dots): green done, purple today, amber catch-up, grey coming up. */
export function stateTone(state: CrashState): 'done' | 'solid' | 'catch' | 'grey' {
  if (state === 'done') return 'done';
  if (state === 'today' || state === 'in_progress') return 'solid';
  if (state === 'catch_up' || state === 'missed') return 'catch';
  return 'grey';
}

/**
 * Back buttons go to the previous page (user, 2026-12-08): a plain click with an earlier page of the app in this tab
 * goes back in history; opened directly (or a ctrl / cmd / middle click) the link's own page.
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

/** "‹ Day 20", "‹ Science": back to the previous page, else `href` (one level up). */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  const back = useHistoryBack();
  return (
    <Link
      href={href}
      onClick={back}
      className="text-crash-ink hover:text-brand inline-flex items-center gap-2 text-[16px] leading-6 font-semibold"
    >
      <ChevronLeft aria-hidden className="size-5" />
      {children}
    </Link>
  );
}

/** Primary pill button / link (brand), outline, and the orange "Buy Topper". */
export const buttonClass = (tone: 'primary' | 'outline' | 'buy' | 'ghost' = 'primary', size: 'md' | 'lg' = 'md') =>
  cx(
    'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60',
    size === 'lg' ? 'h-14 px-6 text-[17px]' : 'h-11 px-5 text-[15px]',
    tone === 'primary' && 'bg-brand text-on-brand hover:bg-brand-600',
    tone === 'outline' && 'border-brand text-brand bg-surface hover:bg-brand-50 border-[1.5px]',
    tone === 'buy' && 'bg-crash-buy text-crash-ink hover:bg-crash-buy-hover',
    tone === 'ghost' && 'text-brand hover:bg-brand-50',
  );

export function LoadingBlock({ label = 'Loading', className }: { label?: string; className?: string }) {
  return (
    <div aria-busy="true" aria-label={label} className={cx('flex flex-col gap-3', className)}>
      <div className="bg-crash-track h-6 w-1/3 animate-pulse rounded-md" />
      <div className="bg-crash-track h-32 w-full animate-pulse rounded-lg" />
      <div className="bg-crash-track h-24 w-full animate-pulse rounded-lg" />
    </div>
  );
}

export function ErrorBlock({
  error,
  title = "We couldn't load this",
  onRetry,
}: {
  error: unknown;
  title?: string;
  onRetry?: () => void;
}) {
  return (
    <Card className="flex flex-col items-start gap-3 p-6" role="alert">
      <SerifTitle className="text-[22px]">{title}</SerifTitle>
      <p className="text-crash-muted m-0 text-[15px]">{userMessage(error)}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className={buttonClass('outline')}>
          Try again
        </button>
      )}
    </Card>
  );
}

/**
 * The designs' illustration (a student writing, a glass of tea), drawn with tokens so it follows the theme. Used on
 * the Day done, Subject done and chapter test screens.
 */
export function StudentArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 240 180"
      role="img"
      aria-label="A student writing at a desk"
      className={cx('h-auto w-[240px]', className)}
    >
      <ellipse cx="120" cy="160" rx="96" ry="10" className="fill-crash-track" />
      {/* paper */}
      <path
        d="M58 132 L150 118 L170 150 L76 164 Z"
        className="fill-surface stroke-crash-ink"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M84 142 L130 135 M88 150 L120 145"
        className="stroke-crash-faint"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect x="134" y="134" width="10" height="9" rx="1" className="fill-surface stroke-crash-ink" strokeWidth="1.5" />
      <path d="M136 138 l3 3 l6 -7" fill="none" className="stroke-crash-buy" strokeWidth="2" strokeLinecap="round" />
      {/* body and head */}
      <path
        d="M70 128 C70 96 86 78 112 76 C140 74 158 94 160 124 Z"
        className="fill-surface stroke-crash-ink"
        strokeWidth="2"
      />
      <path
        d="M104 78 L114 96 L124 78"
        fill="none"
        className="stroke-crash-ink"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="114" cy="50" r="22" className="fill-surface stroke-crash-ink" strokeWidth="2" />
      <path d="M92 46 C90 26 106 18 118 22 C132 20 142 34 136 48 C130 38 116 36 100 44 Z" className="fill-crash-ink" />
      <path d="M106 58 q8 5 16 0" fill="none" className="stroke-crash-ink" strokeWidth="1.8" strokeLinecap="round" />
      {/* arm and pen */}
      <path
        d="M86 108 C92 124 104 134 118 136"
        fill="none"
        className="stroke-crash-ink"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M116 138 L102 110" className="stroke-brand" strokeWidth="3" strokeLinecap="round" />
      {/* tea */}
      <path
        d="M182 116 L206 116 L202 152 L186 152 Z"
        className="fill-crash-buy stroke-crash-ink"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M182 116 L206 116 L205 124 L183 124 Z" className="fill-surface" opacity="0.6" />
      <path d="M190 104 l2 -8 M198 104 l3 -8" className="stroke-crash-buy" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
