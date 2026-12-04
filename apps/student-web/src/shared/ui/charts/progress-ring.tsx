import { cx } from '@prepzy/design-system';

/**
 * Circular progress with the percentage in the middle (orange arc on a pale track by default; the class props restyle
 * the track, the arc and the number, e.g. Prepzy Advantage progress uses a dark blue arc).
 */
export function ProgressRing({
  percent,
  size = 56,
  stroke = 4,
  label,
  className,
  trackClassName = 'stroke-brand-75',
  arcClassName = 'stroke-accent-400',
  textClassName = 'text-[14px] leading-[14px] font-semibold tracking-[-0.34px]',
  cap = 'round',
}: {
  percent: number;
  size?: number;
  stroke?: number;
  label: string;
  className?: string;
  trackClassName?: string;
  arcClassName?: string;
  textClassName?: string;
  cap?: 'round' | 'butt';
}) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div
      role="img"
      aria-label={`${label}: ${value}%`}
      className={cx('relative flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className={trackClassName} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={c - (value / 100) * c}
          strokeLinecap={cap}
          className={arcClassName}
        />
      </svg>
      <span className={cx('absolute', textClassName)} aria-hidden="true">
        {value}%
      </span>
    </div>
  );
}
