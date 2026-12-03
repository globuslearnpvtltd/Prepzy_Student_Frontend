import { BookOpen } from 'lucide-react';
import type { CSSProperties } from 'react';

// Shared by My Books (Figma 03) and a book's Chapters (Figma 04).

export const ASSETS = '/illustrations/prepzy-advantage';

/** Paints a one-colour icon file in the current text colour (CSS mask), so one file serves every state. */
export const masked = (src: string): CSSProperties => ({
  maskImage: `url(${src})`,
  WebkitMaskImage: `url(${src})`,
  maskSize: '100% 100%',
  WebkitMaskSize: '100% 100%',
  maskRepeat: 'no-repeat',
  WebkitMaskRepeat: 'no-repeat',
});

export function MaskIcon({ src, size, className }: { src: string; size: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={`block shrink-0 bg-current ${className ?? ''}`}
      style={{ width: size, height: size, ...masked(src) }}
    />
  );
}

/** Subjects with an icon in the design; others get an open book. */
const SUBJECT_ICONS = new Set(['physics', 'chemistry', 'botany', 'zoology']);

export function SubjectIcon({ name, size = 22 }: { name: string; size?: number }) {
  const key = name.trim().toLowerCase();
  if (!SUBJECT_ICONS.has(key)) return <BookOpen aria-hidden size={size} strokeWidth={1.83} />;
  return <MaskIcon src={`${ASSETS}/icon-${key}.svg`} size={size} />;
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A Dialog shown as a phone bottom sheet (Prepzy Advantage phone frames: notes, workbook). */
export const bottomSheet =
  'top-auto bottom-0 left-0 flex max-h-[88dvh] w-full max-w-none transform-none flex-col gap-0 rounded-none rounded-t-[24px] p-0 pb-[env(safe-area-inset-bottom)]';

/** The bottom sheet's drag handle. */
export function SheetGrip() {
  return (
    <div className="flex shrink-0 justify-center pt-2.5" aria-hidden>
      <span className="bg-spotlight-track h-1 w-10 rounded-full" />
    </div>
  );
}
