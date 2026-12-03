'use client';

import { cx, Dialog, DialogContent, DialogTitle } from '@prepzy/design-system';
import { ChevronDown, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useMemo, type ReactNode } from 'react';
import { RichText } from '@/features/exam-engine/ui';
import { ASSETS, bottomSheet, MaskIcon, SheetGrip } from '../kit';
import { hasAnswerContent, type SolvingMode } from '../../workbook-api';
import type { WrittenAnswerBoxProps } from './written-answer-box';

// Building blocks shared by the workbook player (Figma 06.2–08.3) and its solutions (06.10).

export const WB = `${ASSETS}/workbook`;
export const pad2 = (n: number) => String(n).padStart(2, '0');
export const card = 'border-spotlight-tile bg-surface rounded-[20px] border-2';

export const MODE_LABEL: Record<SolvingMode, string> = { self: 'Self solve', ai: 'Solve with AI' };

/** Graph-paper texture of the purple cards (chapter card, "Checking answers"). */
export const graphPaper =
  'pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:18px_18px]';

export type OptionState = 'idle' | 'selected' | 'correct' | 'wrong';

/**
 * One option (Figma option-card): letter tile + text. A radio for single-answer questions, a checkbox when several
 * options can be correct. `state` colours it: picked (purple), correct (green), picked but wrong (red).
 */
export function OptionTile({
  letter,
  html,
  image,
  multiple,
  checked,
  state,
  disabled,
  onToggle,
}: {
  letter: string;
  html: string;
  image: string | null;
  multiple: boolean;
  checked: boolean;
  state: OptionState;
  disabled?: boolean;
  onToggle?: () => void;
}) {
  return (
    <button
      type="button"
      role={multiple ? 'checkbox' : 'radio'}
      aria-checked={checked}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onToggle}
      className={cx(
        'flex w-full items-center gap-3 rounded-[14px] border-2 p-3 text-left transition-colors md:gap-4 md:rounded-[16px] md:p-5',
        state === 'idle' && 'border-spotlight-tile bg-surface hover:border-brand-175',
        state === 'selected' && 'border-brand-700 bg-surface shadow-[0_4px_6px_rgba(61,52,139,0.25)]',
        state === 'correct' && 'border-success-400 bg-spotlight-correct-soft shadow-[0_4px_6px_rgba(61,52,139,0.25)]',
        state === 'wrong' && 'border-spotlight-wrong bg-spotlight-wrong-soft shadow-[0_4px_6px_rgba(61,52,139,0.25)]',
        disabled ? 'cursor-default' : 'cursor-pointer',
      )}
    >
      <span
        aria-hidden
        className={cx(
          'flex size-8 shrink-0 items-center justify-center rounded-[10px] text-[14px] leading-6 font-semibold md:size-10 md:rounded-[14px] md:text-[16px]',
          state === 'idle' && 'bg-spotlight-tile text-spotlight-muted',
          state === 'selected' && 'bg-brand-700 text-on-brand',
          state === 'correct' && 'bg-success-400 text-on-brand',
          state === 'wrong' && 'bg-spotlight-wrong text-on-brand',
        )}
      >
        {letter}
      </span>
      <span
        className={cx(
          'flex min-w-0 flex-1 flex-col gap-2 text-[15px] md:text-[16px]',
          state === 'idle' && 'text-spotlight-text font-medium',
          state === 'selected' && 'text-brand-700 font-semibold',
          state === 'correct' && 'text-success-400 font-semibold',
          state === 'wrong' && 'text-spotlight-wrong font-semibold',
        )}
      >
        {html && <RichText html={html} />}
        {image && (
          // eslint-disable-next-line @next/next/no-img-element -- backend images from arbitrary CDNs
          <img src={image} alt="" className="max-h-40 w-auto rounded-md" loading="lazy" />
        )}
      </span>
    </button>
  );
}

/**
 * A written (short / long answer) question's answer box (Figma 16.1 / 16.2); typing in it is Self solve. Loaded
 * lazily: only a workbook with written questions pays for the editor.
 */
export const AnswerBox = dynamic<WrittenAnswerBoxProps>(() => import('./written-answer-box'), {
  ssr: false,
  loading: () => (
    <div
      aria-busy="true"
      aria-label="Loading the answer box"
      className="border-spotlight-tile mt-2 h-[375px] w-full rounded-[16px] border-[1.5px]"
    />
  ),
});

/** The student's written answer (HTML from the answer box: formatting, photos) in the solutions view. */
export function WrittenAnswer({ html }: { html: string }) {
  return (
    <section aria-label="Your written answer" className="flex flex-col gap-2 pt-2">
      <p className="text-spotlight-muted m-0 text-[12px] leading-4 font-semibold tracking-[0.6px] uppercase">
        Your answer
      </p>
      {hasAnswerContent(html) ? (
        <RichText
          html={html}
          className="border-spotlight-tile text-spotlight-body rounded-[16px] border-[1.5px] bg-neutral-50 p-4 text-[16px] leading-6 [&_img]:my-2 [&_img]:max-h-80 [&_img]:rounded-md"
        />
      ) : (
        <p className="text-spotlight-muted m-0 text-[15px]">You didn&apos;t write an answer.</p>
      )}
    </section>
  );
}

/** review / unanswered: the practice test's marked (purple) and visited-but-not-answered (orange) tiles (Figma 09.2). */
export type PaletteTone = 'current' | 'answered' | 'marked' | 'idle' | 'correct' | 'wrong' | 'review' | 'unanswered';

/** The numbered question grid (Figma card-neet-score): current purple, answered green, marked orange. */
export function Palette({
  tiles,
  onSelect,
  sheet = false,
}: {
  tiles: { tone: PaletteTone; label: string; badge?: SolvingMode | null }[];
  onSelect: (index: number) => void;
  /** In the phones' "All questions" sheet (Figma M · 06.4a): six columns, no card. */
  sheet?: boolean;
}) {
  return (
    <nav aria-label="Questions" className={sheet ? 'w-full' : cx(card, 'w-full p-5 sm:p-8')}>
      <ol
        className={cx(
          'm-0 grid list-none p-0',
          sheet ? 'grid-cols-6 gap-2' : 'grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-4',
        )}
      >
        {tiles.map((tile, i) => (
          <li key={i} className="relative">
            <button
              type="button"
              onClick={() => onSelect(i)}
              aria-label={`Question ${i + 1}, ${tile.label}`}
              aria-current={tile.tone === 'current' ? 'step' : undefined}
              className={cx(
                'flex items-center justify-center text-[16px] leading-7 font-semibold',
                sheet ? 'h-11 w-full rounded-[10px] text-[15px]' : 'size-11 rounded-[12px]',
                (tile.tone === 'current' || tile.tone === 'review') && 'bg-brand-700 text-on-brand',
                (tile.tone === 'answered' || tile.tone === 'correct') && 'bg-success-400 text-on-brand',
                (tile.tone === 'marked' || tile.tone === 'unanswered') && 'bg-accent-400 text-on-brand',
                tile.tone === 'wrong' && 'bg-spotlight-wrong text-on-brand',
                tile.tone === 'idle' && 'border-spotlight-track bg-spotlight-tile text-spotlight-muted border',
              )}
            >
              {pad2(i + 1)}
            </button>
            {tile.badge === 'ai' && (
              // Figma 07: a sparkle on the tile's corner, filled in advantage-hint (user decision 2026-12-02).
              <MaskIcon
                src={`${WB}/mode-ai-filled.svg`}
                size={17}
                className={cx(
                  'text-advantage-hint pointer-events-none absolute -top-[5px]',
                  sheet ? 'right-[-4px]' : 'left-[27px]',
                )}
              />
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

const HTML_TAG = /<\/?[a-z][^>]*>/i;

/**
 * Some stored solutions are plain text with line breaks ("(i) …\r\n\r\n(ii) …"), which HTML would run together into
 * one block. Those become paragraphs (blank lines) and line breaks; HTML solutions are left as they are.
 */
export function solutionHtml(value: string): string {
  if (HTML_TAG.test(value)) return value;
  return value
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map(
      (paragraph) =>
        `<p>${paragraph
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .split('\n')
          .map((line) => line.trim())
          .join('<br>')}</p>`,
    )
    .join('');
}

/** Words before an equation that still leave it an equation ("or, ΔA = …", "Thus, dA/dL = …"). */
const LEAD_IN = /^(or|thus|so|hence|therefore|now|then|and|since|i\.e\.)\b[,:]?\s*/i;
/** Words a line of maths can contain (functions, units) without being a sentence. */
const MATH_WORDS = new Set(['lim', 'sin', 'cos', 'tan', 'cot', 'sec', 'cosec', 'log', 'unit', 'units']);

/** A paragraph that is a line of maths ("a = F / (m₁ + m₂)"), not a sentence with an equation in it. */
export function isEquationLine(text: string): boolean {
  const line = text.trim().replace(LEAD_IN, '');
  if (!line.includes('=') || line.length > 160) return false;
  // A sentence has a real word (5+ letters); variables written together ("axbx", "dA/dL") stay short.
  return (line.match(/[A-Za-z]{5,}/g) ?? []).every((word) => MATH_WORDS.has(word.toLowerCase()));
}

/**
 * The stored solution laid out like Figma 06.10: the equation lines (one after another as one block) go in a formula
 * box (`wb-eq`); the rest stays as it is. Browser only (the solution renders there).
 */
export function solutionLayout(html: string): string {
  if (typeof DOMParser === 'undefined') return html;
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  let box: HTMLElement | null = null;
  for (const node of Array.from(doc.body.children)) {
    if (node.tagName === 'P' && isEquationLine(node.textContent ?? '')) {
      if (!box || box.nextElementSibling !== node) {
        box = doc.createElement('div');
        box.className = 'wb-eq';
        node.before(box);
      }
      box.append(node);
    } else {
      box = null;
    }
  }
  return doc.body.innerHTML;
}

/**
 * Figma 06.10's solution typography: body 16 / 28 grey, bold and step titles (lists, headings) dark, equations in a
 * light formula box (also a quote), spaced 16px apart.
 */
const SOLUTION_TEXT = cx(
  'text-spotlight-text flex flex-col gap-4 text-[16px] leading-7 font-medium [&>*]:m-0',
  '[&_b]:font-semibold [&_b]:text-neutral-900 [&_strong]:font-semibold [&_strong]:text-neutral-900',
  '[&_h3]:text-[16px] [&_h3]:font-semibold [&_h3]:text-neutral-900 [&_h4]:text-[16px] [&_h4]:font-semibold [&_h4]:text-neutral-900',
  '[&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6 [&_li]:marker:font-semibold [&_li]:marker:text-neutral-900',
  '[&_.wb-eq]:flex [&_.wb-eq]:flex-col [&_.wb-eq]:gap-1.5 [&_.wb-eq]:rounded-[16px] [&_.wb-eq]:bg-neutral-50 [&_.wb-eq]:p-6',
  '[&_.wb-eq]:leading-[27px] [&_.wb-eq]:font-bold [&_.wb-eq]:text-neutral-900 [&_.wb-eq_p]:m-0',
  '[&_blockquote]:rounded-[16px] [&_blockquote]:bg-neutral-50 [&_blockquote]:p-6 [&_blockquote]:text-neutral-900',
);

/** "Detailed Solution & Explanation" (Figma 06.10 / 07.2): the stored solution, rich text with formulas. */
export function SolutionCard({ html, image }: { html: string | null; image: string | null }) {
  const laidOut = useMemo(() => (html ? solutionLayout(solutionHtml(html)) : null), [html]);
  return (
    // Scrolled to by "View detailed solution": lands below the fixed header / phone top bar.
    <section
      aria-labelledby="wb-solution"
      className="bg-surface flex w-full scroll-mt-24 flex-col gap-4 rounded-[20px] p-5"
    >
      <h2
        id="wb-solution"
        tabIndex={-1}
        className="m-0 text-[22px] font-semibold tracking-[-0.3px] text-neutral-900 outline-none sm:text-[28px]"
      >
        Detailed Solution &amp; Explanation
      </h2>
      {laidOut ? (
        <RichText html={laidOut} className={SOLUTION_TEXT} />
      ) : (
        <p className="text-spotlight-muted m-0 text-[15px]">No written solution for this question yet.</p>
      )}
      {image && (
        // eslint-disable-next-line @next/next/no-img-element -- backend images from arbitrary CDNs
        <img src={image} alt="" className="max-h-96 w-auto rounded-md" loading="lazy" />
      )}
    </section>
  );
}

/** The question card's head: "Question 1" chip, the question and its picture (Figma CardHeader). */
export function QuestionHead({
  number,
  html,
  image,
  multiple,
  marks = null,
  badge = null,
}: {
  number: number;
  html: string;
  image: string | null;
  multiple: boolean;
  /** A written question's "N Marks" chip (Figma 16.1). */
  marks?: number | null;
  /** Phones: the question's solving mode at the right (Figma M · 06.4 "Self solve", 07.2 "Solve with AI"). */
  badge?: string | null;
}) {
  return (
    <header className="flex flex-col gap-[18px]">
      <div className="flex items-start justify-between gap-3">
        <h2 className="bg-spotlight-tile text-brand-700 m-0 w-fit rounded-[8px] px-[9px] py-[5px] text-[10px] leading-4 font-semibold">
          Question {number}
        </h2>
        <div className="flex items-center gap-2">
          {marks !== null && marks > 0 && (
            <span className="bg-accent-50 text-accent-400 rounded-[24px] px-[13px] py-[5px] text-[10px] leading-4 font-semibold">
              {marks} {marks === 1 ? 'Mark' : 'Marks'}
            </span>
          )}
          {badge && (
            <span className="bg-brand-700 text-on-brand rounded-full px-3 py-1 text-[12px] leading-4 font-semibold">
              {badge}
            </span>
          )}
        </div>
      </div>
      <RichText
        html={html}
        className="text-[18px] leading-[30px] font-semibold tracking-[-0.45px] text-neutral-900 sm:text-[20px] sm:leading-[32.5px]"
      />
      {image && (
        // eslint-disable-next-line @next/next/no-img-element -- backend images from arbitrary CDNs
        <img
          src={image}
          alt=""
          className="border-spotlight-tile max-h-80 w-auto self-start rounded-md border"
          loading="lazy"
        />
      )}
      {multiple && (
        <p className="text-accent-400 m-0 text-[12px] leading-4 font-semibold tracking-[0.6px] uppercase">
          More than one option can be correct · select all that apply
        </p>
      )}
    </header>
  );
}

/**
 * The card a question sits in, with its footer of actions (Figma Card / CardFooter). `phone`: the footer is a bar
 * fixed above the bottom tabs (Figma M · 06.2 Skip / Review / Save & Next, 06.10 Previous / Next).
 */
export function QuestionCard({
  children,
  footer,
  phone = false,
}: {
  children: ReactNode;
  footer: ReactNode;
  phone?: boolean;
}) {
  return (
    <section
      className={cx(
        'bg-surface flex w-full flex-col',
        phone
          ? 'border-spotlight-tile rounded-[16px] border'
          : 'overflow-hidden rounded-[20px] shadow-[0_0_25px_-5px_rgba(30,30,30,0.15)]',
      )}
    >
      <div className={cx('flex flex-col', phone ? 'gap-3.5 p-4' : 'gap-4 p-5 sm:p-8')}>{children}</div>
      <footer
        className={
          phone
            ? 'border-spotlight-tile bg-surface fixed inset-x-0 bottom-0 z-30 flex items-center gap-2.5 border-t px-4 pt-2.5 pb-[calc(90px+env(safe-area-inset-bottom))]'
            : 'border-spotlight-tile flex flex-wrap items-center justify-between gap-3 border-t bg-neutral-50 px-5 py-5 sm:px-8 sm:pt-[25px] sm:pb-8'
        }
      >
        {footer}
      </footer>
    </section>
  );
}

/** Phones: the purple "Your progress" strip under the top bar, with the question picker (Figma M · 06.2). */
export function PhoneProgress({
  label = 'Your progress',
  text,
  done,
  current,
  total,
  onOpen,
}: {
  label?: string;
  text: string;
  /** 0–1: how full the bar is. */
  done: number;
  current: number;
  total: number;
  onOpen: () => void;
}) {
  return (
    <div className="bg-brand-700 sticky top-[70px] z-20 -mx-4 -mt-4 flex items-center gap-3 overflow-hidden px-4 py-3">
      <span aria-hidden className={graphPaper} />
      <div className="relative flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-accent-400 m-0 text-[10px] leading-3 font-bold tracking-[0.6px] uppercase">{label}</p>
        <p className="text-on-brand m-0 truncate text-[15px] leading-5 font-semibold">{text}</p>
        <span
          aria-hidden
          className="bg-neutral-0/20 mt-1 flex h-1.5 w-full max-w-[284px] overflow-hidden rounded-[3px]"
        >
          <span
            className="bg-accent-400 h-full rounded-[3px]"
            style={{ width: `${Math.round(Math.min(1, Math.max(0, done)) * 100)}%` }}
          />
        </span>
      </div>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Question ${current} of ${total}. All questions`}
        className="bg-surface text-brand-700 relative flex h-10 shrink-0 items-center gap-0.5 rounded-[10px] px-3 text-[15px] font-bold"
      >
        {current}
        <span className="text-spotlight-muted text-[12px] font-medium">/{total}</span>
        <ChevronDown aria-hidden className="ml-0.5 size-4" />
      </button>
    </div>
  );
}

/** Phones: "All questions" (Figma M · 06.4a): the status counts, the question grid and an optional submit button. */
export function QuestionsSheet({
  open,
  onOpenChange,
  legend,
  tiles,
  onSelect,
  footer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  legend: { label: string; count: number; tile: string }[];
  tiles: { tone: PaletteTone; label: string; badge?: SolvingMode | null }[];
  onSelect: (index: number) => void;
  footer?: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className={bottomSheet}>
        <SheetGrip />
        <div className="flex shrink-0 items-start gap-3 px-4 pt-2 pb-3">
          <div className="flex min-w-0 flex-1 flex-col">
            <DialogTitle className="m-0 text-[19px] leading-7 font-semibold text-neutral-900">
              All questions
            </DialogTitle>
            <p className="text-spotlight-muted m-0 text-[12.5px]">Tap a number to jump to it</p>
          </div>
          <SheetClose onClick={() => onOpenChange(false)} />
        </div>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-4 pb-4">
          <ul className="border-spotlight-tile m-0 grid list-none grid-cols-4 gap-2 rounded-[16px] border bg-neutral-50 p-3">
            {legend.map((item) => (
              <li key={item.label} className="flex flex-col items-center gap-1.5">
                <span
                  className={cx(
                    'flex size-10 items-center justify-center rounded-[10px] text-[15px] font-bold',
                    item.tile,
                  )}
                >
                  {item.count}
                </span>
                <span className="text-spotlight-body text-center text-[11px] leading-4">{item.label}</span>
              </li>
            ))}
          </ul>
          <Palette
            sheet
            tiles={tiles}
            onSelect={(index) => {
              onOpenChange(false);
              onSelect(index);
            }}
          />
        </div>
        {footer && <div className="shrink-0 px-4 pt-1 pb-5">{footer}</div>}
      </DialogContent>
    </Dialog>
  );
}

/** A bottom sheet's ✕. */
export function SheetClose({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Close"
      className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-neutral-50 text-neutral-900"
    >
      <X aria-hidden className="size-5" />
    </button>
  );
}

/** Tiles of the "All questions" sheet's counts. */
export const LEGEND_TILE = {
  current: 'bg-brand-700 text-on-brand',
  answered: 'bg-success-400 text-on-brand',
  review: 'bg-accent-400 text-on-brand',
  idle: 'border-spotlight-track bg-spotlight-tile text-spotlight-muted border',
  wrong: 'bg-spotlight-wrong text-on-brand',
} as const;

/** Small "i" note under the mode badge (Figma Remember note). */
export function ModeNote({ children }: { children: ReactNode }) {
  return (
    <p className="text-spotlight-caption m-0 flex items-center gap-2 text-[11.5px] leading-[17px]">
      <MaskIcon src={`${WB}/icon-info.svg`} size={16} className="shrink-0" />
      <span>{children}</span>
    </p>
  );
}
