'use client';

import { cx, Skeleton } from '@prepzy/design-system';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { usePickedClass } from '@/features/exam-engine';
import { RichText } from '@/features/exam-engine/ui';
import { useExam } from '@/shared/hooks/use-exam';
import { conceptSpotlightApi, type ConceptCard, type SpotlightOption } from '../api';

const ASSETS = '/illustrations/concept-spotlight';

export const conceptSpotlightKey = (exam: { category: string; examId: number }, classId: number | null) =>
  ['concept-spotlight', exam.category, exam.examId, classId] as const;

/**
 * Dashboard widget: today's concept card (Prepzy Advantage, Figma 01.2–01.6). When there is no card today (none LIVE
 * yet, no backend route, or it can't be loaded) it shows the "we're building this for you" placeholder instead, so the
 * column is never empty and never shows a broken card.
 */
export function ConceptSpotlight() {
  const exam = useExam();
  const { classId, classPending } = usePickedClass();
  const card = useQuery({
    queryKey: conceptSpotlightKey(exam, classId),
    queryFn: () => conceptSpotlightApi.today(exam, classId),
    enabled: !classPending,
    staleTime: 5 * 60_000,
  });
  if (card.isPending)
    return <Skeleton aria-label="Loading concept spotlight" className="h-[520px] w-full rounded-[24px]" />;
  if (!card.data) return <ConceptSpotlightComingSoon />;
  // A new card starts again at step 1.
  return <ConceptSpotlightCard key={card.data.id} card={card.data} />;
}

/**
 * The card's border (Figma): 1px, linear-gradient(135deg, line-from 0%, line-mid 50%, line-to 100%), so the warm
 * yellow sits at the bottom-left and top-right corners. Drawn as a border-box background under a transparent border
 * (border-image would square off the rounded corners), with the white surface on the padding box.
 */
const GRADIENT_BORDER =
  'border border-transparent [background:linear-gradient(var(--color-surface),var(--color-surface))_padding-box,linear-gradient(135deg,var(--color-spotlight-line-from)_0%,var(--color-spotlight-line-mid)_50%,var(--color-spotlight-line-to)_100%)_border-box]';

/** The card's frame: gradient border, white surface and the glow over its top. */
function SpotlightFrame({
  children,
  className,
  label = 'Concept spotlight',
}: {
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <section
      aria-label={label}
      className={cx(
        GRADIENT_BORDER,
        'relative flex w-full flex-col gap-4 overflow-hidden rounded-[24px] px-6 pt-[22px] pb-6',
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- decorative glow stretched over the card's top */}
      <img
        src={`${ASSETS}/glow.svg`}
        alt=""
        aria-hidden
        className="pointer-events-none absolute top-[-1px] left-[-1px] h-[620px] w-[calc(100%+2px)] max-w-none"
      />
      {children}
    </section>
  );
}

/** Bulb tile + "Concept spotlight" (+ the tag, on its own line on phones: Figma Web + Responsive M · 01.3–01.6). */
function SpotlightHeader({ tag }: { tag: string | null }) {
  return (
    <header className="relative flex w-full flex-wrap items-center gap-x-2.5 gap-y-3">
      <span className="bg-spotlight-tile flex size-8 shrink-0 items-center justify-center rounded-[10px]">
        {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
        <img src={`${ASSETS}/bulb.svg`} alt="" aria-hidden width={18} height={18} className="size-[18px]" />
      </span>
      <h2 className="text-brand-700 m-0 shrink-0 text-[14px] leading-[1.5] font-semibold">Concept spotlight</h2>
      <span className="hidden min-w-0 flex-1 sm:block" />
      {tag && (
        <span className="flex w-full min-w-0 sm:w-auto">
          <span className="bg-accent-50 text-accent-400 flex h-[26px] max-w-full min-w-0 items-center truncate rounded-[8px] px-2.5 text-[12px] leading-[1.5] font-semibold">
            {tag}
          </span>
        </span>
      )}
    </header>
  );
}

/** Placeholder while no concept card is live: just "Concept card coming soon" (user 2026-12-03). */
export function ConceptSpotlightComingSoon() {
  return (
    <SpotlightFrame label="Concept card coming soon" className="items-center gap-0 px-6 py-10 text-center">
      <span className="relative flex size-[88px] items-center justify-center">
        <span aria-hidden className="bg-spotlight-tile absolute inset-0 rounded-full" />
        <span aria-hidden className="bg-brand-150 absolute inset-[14px] rounded-full" />
        <Sparkles aria-hidden strokeWidth={1.75} className="text-brand-700 relative size-9" />
        {/* Little twinkles around the badge. */}
        <span
          aria-hidden
          className="bg-accent-400 absolute top-1 right-0 size-2.5 rounded-full motion-safe:animate-pulse"
        />
        <span
          aria-hidden
          className="bg-brand-450 absolute bottom-2 -left-1 size-2 rounded-full [animation-delay:600ms] motion-safe:animate-pulse"
        />
      </span>

      <h2 className="m-0 mt-5 text-[22px] leading-[1.3] font-semibold text-neutral-900">Concept card coming soon</h2>
    </SpotlightFrame>
  );
}

type StepKey = 'try-it' | 'why-it-matters' | 'quick-check';
const STEP_LABEL: Record<StepKey, string> = {
  'try-it': 'Try it',
  'why-it-matters': 'Why it matters',
  'quick-check': 'Quick check',
};

export function ConceptSpotlightCard({ card }: { card: ConceptCard }) {
  const exam = useExam();
  const { classId } = usePickedClass();
  const queryClient = useQueryClient();
  const steps = (['try-it', 'why-it-matters', 'quick-check'] as const).filter((step) =>
    step === 'try-it' ? !!card.tryIt : step === 'why-it-matters' ? !!card.whyItMatters : !!card.quickCheck,
  );
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(card.answeredKey);
  const answer = useMutation({
    mutationFn: (key: string) => conceptSpotlightApi.answer(exam, card.id, key, classId),
    onSuccess: (_, key) =>
      queryClient.setQueryData<ConceptCard | null>(conceptSpotlightKey(exam, classId), (current) =>
        current && current.id === card.id ? { ...current, answeredKey: key } : current,
      ),
  });

  const step = steps[index] ?? steps[0]!;
  const first = index === 0;
  const last = index === steps.length - 1;
  const choose = (option: SpotlightOption) => {
    if (selected) return;
    setSelected(option.key);
    answer.mutate(option.key);
  };

  return (
    <SpotlightFrame>
      <SpotlightHeader tag={card.tag} />

      <div className="relative flex w-full flex-col gap-2">
        <div className="flex w-full gap-1.5" aria-hidden>
          {steps.map((key, position) => (
            <span
              key={key}
              className={cx(
                'h-1 min-w-0 flex-1 rounded-full',
                position <= index ? 'bg-accent-400' : 'bg-spotlight-track',
              )}
            />
          ))}
        </div>
        <p className="text-spotlight-caption m-0 text-[12px] leading-[1.5] font-medium">
          Step {index + 1} of {steps.length} · {STEP_LABEL[step]}
        </p>
      </div>

      <h3 className="relative m-0 text-[24px] leading-[1.25] font-semibold text-neutral-900">{card.title}</h3>

      {/* The card is as tall as its step: the buttons follow the content. Sub headings in the CMS text (<strong>, <b>)
          are not bold in any step. */}
      <div
        className={cx(
          'relative flex w-full flex-col [&_b]:font-normal [&_strong]:font-normal',
          step === 'quick-check' ? 'gap-5' : 'gap-4',
        )}
      >
        {step === 'try-it' && card.tryIt && <TryIt {...card.tryIt} />}
        {step === 'why-it-matters' && card.whyItMatters && <WhyItMatters {...card.whyItMatters} />}
        {step === 'quick-check' && card.quickCheck && (
          <QuickCheck {...card.quickCheck} selected={selected} onChoose={choose} />
        )}
      </div>

      {/* Back from step 2 on; Next until the last step (none there). A one-step card has neither. */}
      {(!first || !last) && (
        <div className="relative flex w-full items-center gap-2.5">
          {!first && (
            <button
              type="button"
              onClick={() => setIndex((value) => value - 1)}
              className="border-spotlight-tile flex h-11 shrink-0 items-center gap-2 rounded-[14px] border bg-transparent px-4 text-[14px] leading-[1.2] font-medium text-neutral-900"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- static icon (the design flips its arrow) */}
              <img
                src={`${ASSETS}/arrow-back.svg`}
                alt=""
                aria-hidden
                width={16}
                height={16}
                className="size-4 -scale-x-100"
              />
              Back
            </button>
          )}
          {!first && !last && <span className="hidden min-w-0 flex-1 sm:block" />}
          {!last && (
            <button
              type="button"
              onClick={() => setIndex((value) => value + 1)}
              className={cx(
                'bg-brand-700 text-on-brand flex h-11 shrink-0 items-center justify-center gap-2 rounded-[14px] px-5 text-[14px] leading-[1.2] font-semibold',
                first ? 'w-full' : 'max-sm:flex-1',
              )}
            >
              Next
              {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
              <img src={`${ASSETS}/arrow-right.svg`} alt="" aria-hidden width={16} height={16} className="size-4" />
            </button>
          )}
        </div>
      )}
    </SpotlightFrame>
  );
}

/** Orange "key idea" box (step 1's "Remember in one line", step 2's key idea). */
function KeyIdea({ children }: { children: ReactNode }) {
  return (
    <div className="border-accent-400/20 bg-accent-400/10 w-full rounded-[16px] border px-4 py-[14px] text-[15px] leading-[1.6] font-medium">
      {children}
    </div>
  );
}

function TryIt({ prompt, imageUrl, body, rememberLine }: NonNullable<ConceptCard['tryIt']>) {
  return (
    <>
      {prompt && <RichText html={prompt} className="text-spotlight-body w-full text-[17px] leading-[1.6]" />}
      {imageUrl && (
        <div className="bg-spotlight-panel flex h-[280px] w-full shrink-0 items-center justify-center overflow-hidden rounded-[16px]">
          {/* eslint-disable-next-line @next/next/no-img-element -- CMS image of any size, fitted to the panel */}
          <img src={imageUrl} alt="" className="size-full object-contain" />
        </div>
      )}
      {body.length > 0 && (
        <div className="text-spotlight-muted [&_strong]:text-spotlight-body w-full text-[16px] leading-[1.55]">
          {body.map((paragraph, position) => (
            <RichText key={position} html={paragraph} />
          ))}
        </div>
      )}
      {rememberLine && (
        <KeyIdea>
          <p className="text-accent-400 m-0">REMEMBER IN ONE LINE</p>
          <RichText html={rememberLine} className="text-spotlight-text" />
        </KeyIdea>
      )}
    </>
  );
}

/** Lettered tile used by examples and options. */
function Letter({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        'flex size-9 shrink-0 items-center justify-center rounded-[10px] text-[14px] leading-[1.2] font-semibold',
        className ?? 'bg-spotlight-tile text-spotlight-muted',
      )}
    >
      {children}
    </span>
  );
}

function WhyItMatters({ keyIdea, examplesTitle, examples }: NonNullable<ConceptCard['whyItMatters']>) {
  return (
    <>
      {keyIdea && (
        <KeyIdea>
          <RichText html={keyIdea} className="text-accent-400" />
        </KeyIdea>
      )}
      {examples.length > 0 && (
        <>
          <p className="text-spotlight-body m-0 w-full text-[17px] leading-[1.6]">{examplesTitle}</p>
          <ul className="m-0 flex w-full list-none flex-col gap-2 p-0">
            {examples.map((example, position) => (
              <li
                key={position}
                className="border-spotlight-tile flex w-full items-start gap-3 rounded-[14px] border px-3 py-2.5"
              >
                <Letter>{String.fromCharCode(65 + position)}</Letter>
                <div className="text-spotlight-muted min-w-0 flex-1 text-[16px] leading-[1.45]">
                  {example.label && <p className="text-spotlight-body m-0">{example.label}:</p>}
                  {example.text && <RichText html={example.text} className="font-medium" />}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function QuickCheck({
  question,
  options,
  explanation,
  selected,
  onChoose,
}: NonNullable<ConceptCard['quickCheck']> & { selected: string | null; onChoose: (option: SpotlightOption) => void }) {
  const chosen = options.find((option) => option.key === selected) ?? null;
  return (
    <>
      <RichText html={question} className="text-spotlight-body w-full text-[16px] leading-[1.6] font-medium" />
      <ul aria-label="Answers" className="m-0 flex w-full list-none flex-col gap-3 p-0">
        {options.map((option) => {
          const picked = option.key === selected;
          // Once answered, the right option is green, also when the student picked a wrong one (that one is red).
          const tone = !selected ? null : option.isCorrect ? 'correct' : picked ? 'wrong' : null;
          return (
            <li key={option.key}>
              <button
                type="button"
                onClick={() => onChoose(option)}
                disabled={!!selected}
                aria-pressed={picked}
                className={cx(
                  'flex w-full items-center gap-3 rounded-[14px] text-left disabled:cursor-default',
                  // 2px border on the chosen option: 1px less padding keeps its size.
                  tone === 'correct' && 'border-success-400 bg-spotlight-correct-soft border-2 px-[11px] py-[15px]',
                  tone === 'wrong' && 'border-spotlight-wrong bg-spotlight-wrong-soft border-2 px-[11px] py-[15px]',
                  !tone && 'border-spotlight-tile border bg-transparent px-3 py-4',
                )}
              >
                <Letter
                  className={
                    tone === 'correct'
                      ? 'bg-success-400 text-on-brand'
                      : tone === 'wrong'
                        ? 'bg-spotlight-wrong text-on-brand'
                        : undefined
                  }
                >
                  {option.key}
                </Letter>
                <RichText
                  html={option.text}
                  className="text-spotlight-muted min-w-0 flex-1 text-[16px] leading-[1.45] font-medium"
                />
                {tone && (
                  <span className="sr-only">
                    {tone === 'correct' ? (picked ? ', your answer, correct' : ', correct answer') : ', your answer, wrong'}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <div aria-live="polite" className="flex w-full flex-col gap-2">
        {!chosen ? (
          <p className="text-spotlight-muted m-0 text-[14px] leading-[1.55]">Pick one answer to check yourself.</p>
        ) : (
          <div
            className={cx(
              'flex flex-wrap gap-x-1 text-[13px] leading-[1.55]',
              chosen.isCorrect ? 'text-success-400' : 'text-spotlight-wrong',
            )}
          >
            <span>{chosen.isCorrect ? 'Correct.' : 'Not quite.'}</span>
            {chosen.feedback && <RichText html={chosen.feedback} className="min-w-0 flex-1" />}
          </div>
        )}
        {/* Why the right answer is right, once answered. */}
        {chosen && explanation && (
          <RichText html={explanation} className="text-spotlight-muted text-[14px] leading-[1.55]" />
        )}
      </div>
    </>
  );
}
