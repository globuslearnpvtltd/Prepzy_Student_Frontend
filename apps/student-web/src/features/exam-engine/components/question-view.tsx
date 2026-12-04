'use client';

import { Button, OptionGroup, OptionTile, cx } from '@prepzy/design-system';
import { useId } from 'react';
import type { ExamCategory } from '@/shared/config/exams';
import type { Answer, ExamQuestion, WrittenAnswer } from '../model';
import { AnswerBox } from './answer-box';
import { RichText } from './rich-text';

const EMPTY_WRITTEN: WrittenAnswer = { text: '', images: [] };

/**
 * Option tiles in the board player (previous app's McqOptions): light brand-tinted cards with a 24px radio circle; the chosen one
 * turns solid brand purple with white bold text and a white ringed circle.
 */
const boardOption =
  'bg-brand-25 border-brand-150 text-neutral-850 rounded-[14px] border-[1.5px] px-6 py-[22px] text-[16px] leading-4 font-medium transition-all duration-300 ease-in-out data-[state=checked]:border-brand data-[state=checked]:bg-brand-600 data-[state=checked]:text-on-brand data-[state=checked]:font-bold [&>span:first-child]:size-6 [&>span:first-child]:border-[1.5px] [&>span:first-child]:border-neutral-300 [&>span:first-child]:bg-surface data-[state=checked]:[&>span:first-child]:border-[6px] data-[state=checked]:[&>span:first-child]:border-surface data-[state=checked]:[&>span:first-child]:bg-brand';

/**
 * One question. `look` follows the exam category's player: board papers show "1. question" on a tinted header
 * strip; competitive papers show a "Question 1" chip and lettered options.
 */
export function QuestionView({
  question,
  number,
  answer,
  onAnswer,
  look = 'competitive',
  draftKey,
  partIndex,
  showMarks = false,
}: {
  question: ExamQuestion;
  number: number;
  answer: Answer | undefined;
  onAnswer: (answer: Answer | null) => void;
  look?: Exclude<ExamCategory, 'reference'>;
  /** This attempt + question: handwriting drafts of written answers are kept per question. */
  draftKey?: string;
  /**
   * Multipart (case based, unseen passage …): show only this sub-question under the passage, the previous app's
   * board player (one sub-question at a time). Without it every part is listed.
   */
  partIndex?: number;
  /** Competitive look: "Short answer · 3 marks" under the chip (papers that mix question types). */
  showMarks?: boolean;
}) {
  const headingId = useId();
  const board = look === 'board';
  return (
    <article aria-labelledby={headingId} className="flex flex-col">
      {board ? (
        <header
          className={cx(
            'border-brand-150 flex flex-col gap-3 border-b-2 p-6',
            question.typeLabel === 'Case based' ? 'bg-surface' : 'bg-brand-25',
          )}
        >
          <h2 id={headingId} className="sr-only">
            Question {number}
          </h2>
          {/* Previous app's ExamQuestionCard heading: "1." and the question in 20px bold (18px on phones). */}
          <div className="text-neutral-850 flex items-baseline gap-2 font-bold">
            <span className="text-[20px] leading-5" aria-hidden>
              {number}.
            </span>
            <RichText
              html={question.html}
              className="min-w-0 flex-1 text-[18px] leading-6 md:text-[20px] md:leading-[26px]"
            />
          </div>
          {/* Question type and marks (kept from the rebuild, user decision), lined up under the question text. */}
          {question.marks !== null && (
            <p className="m-0 pl-[26px] text-[13px] leading-4 font-medium text-neutral-500">
              {question.typeLabel} · {question.marks} {question.marks === 1 ? 'mark' : 'marks'}
            </p>
          )}
        </header>
      ) : (
        <header className="flex flex-col gap-4">
          <h2
            id={headingId}
            className="bg-brand-75 text-brand w-fit rounded-md px-4 py-1.5 text-[11px] leading-4 font-semibold"
          >
            Question {number}
          </h2>
          {showMarks && (
            <p className="m-0 -mt-2 text-[13px] leading-4 font-medium text-neutral-500">
              {question.typeLabel}
              {question.marks !== null && ` · ${question.marks} ${question.marks === 1 ? 'mark' : 'marks'}`}
            </p>
          )}
          <RichText html={question.html} className="text-[16px] leading-7 text-neutral-700" />
        </header>
      )}
      {question.image && (
        // eslint-disable-next-line @next/next/no-img-element -- backend images from arbitrary CDNs
        <img
          src={question.image}
          alt=""
          className={cx('border-border max-h-80 w-auto rounded-md border', board ? 'mx-6 mt-4' : 'mt-4')}
          loading="lazy"
        />
      )}

      <div className={cx('flex flex-col gap-4', board ? 'p-6' : 'mt-10')}>
        {question.kind === 'mcq' && (
          <>
            {!board && (
              <p className="text-sm font-medium text-neutral-800">
                Choose the correct answer from the options given below:
              </p>
            )}
            <OptionGroup
              aria-labelledby={headingId}
              value={answer?.kind === 'option' ? answer.optionId : ''}
              onValueChange={(optionId) => onAnswer({ kind: 'option', optionId })}
              className={board ? 'gap-[17px]' : 'gap-4'}
            >
              {question.options.map((option, i) => (
                <OptionTile
                  key={option.id}
                  value={option.id}
                  marker={board ? '' : String.fromCharCode(65 + i)}
                  className={board ? boardOption : 'min-h-[60px] border-2 px-6'}
                >
                  <RichText html={option.html} />
                  {option.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={option.image} alt="" className="mt-2 max-h-40 w-auto rounded-sm" loading="lazy" />
                  )}
                </OptionTile>
              ))}
            </OptionGroup>
            {answer && (
              <Button intent="ghost" size="sm" className="self-start" onClick={() => onAnswer(null)}>
                Clear response
              </Button>
            )}
          </>
        )}

        {question.kind === 'written' && (
          <AnswerBox
            label="Your answer"
            inkDraftKey={draftKey}
            value={answer?.kind === 'written' ? answer : EMPTY_WRITTEN}
            onChange={(value) => onAnswer({ kind: 'written', ...value })}
          />
        )}

        {question.kind === 'multipart' && partIndex !== undefined && question.parts[partIndex] && (
          <SubQuestion
            key={question.parts[partIndex].id}
            question={question}
            index={partIndex}
            answer={answer}
            onAnswer={onAnswer}
            draftKey={draftKey}
          />
        )}

        {question.kind === 'multipart' &&
          partIndex === undefined &&
          question.parts.map((part, i) => {
            const parts = answer?.kind === 'parts' ? answer.parts : {};
            const letter = String.fromCharCode(97 + i);
            return (
              <section key={part.id} className="border-brand-150 flex flex-col gap-3 rounded-[14px] border-[1.5px] p-4">
                <p className="text-sm font-semibold">
                  Part {letter}
                  {part.marks !== null && (
                    <span className="text-foreground-muted font-normal"> · {part.marks} marks</span>
                  )}
                </p>
                <RichText html={part.html} />
                {part.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={part.image} alt="" className="max-h-60 w-auto rounded-md" loading="lazy" />
                )}
                <AnswerBox
                  label={`Answer for part ${letter}`}
                  inkDraftKey={draftKey && `${draftKey}:${part.id}`}
                  value={parts[part.id] ?? EMPTY_WRITTEN}
                  onChange={(value) => onAnswer({ kind: 'parts', parts: { ...parts, [part.id]: value } })}
                />
              </section>
            );
          })}
      </div>
    </article>
  );
}

/** One sub-question of a multipart question (previous app's CaseBasedAnswerBox): "1. text", its picture and the answer. */
function SubQuestion({
  question,
  index,
  answer,
  onAnswer,
  draftKey,
}: {
  question: ExamQuestion;
  index: number;
  answer: Answer | undefined;
  onAnswer: (answer: Answer | null) => void;
  draftKey?: string;
}) {
  const part = question.parts[index]!;
  const parts = answer?.kind === 'parts' ? answer.parts : {};
  return (
    <section aria-label={`Sub-question ${index + 1} of ${question.parts.length}`} className="flex flex-col gap-4">
      <div
        className={cx(
          'border-brand-150 text-neutral-850 flex flex-col gap-2 border-[1.5px] border-b-2 p-6 font-bold',
          question.typeLabel === 'Case based' ? 'bg-surface' : 'bg-brand-25',
        )}
      >
        <div className="flex items-baseline gap-2">
          <span className="text-[20px] leading-5" aria-hidden>
            {index + 1}.
          </span>
          <RichText
            html={part.html}
            className="min-w-0 flex-1 text-[18px] leading-6 md:text-[20px] md:leading-[26px]"
          />
        </div>
        {part.marks !== null && (
          <p className="m-0 pl-[26px] text-[13px] leading-4 font-medium text-neutral-500">
            {part.marks} {part.marks === 1 ? 'mark' : 'marks'}
          </p>
        )}
      </div>
      {part.image && (
        // eslint-disable-next-line @next/next/no-img-element -- backend images from arbitrary CDNs
        <img src={part.image} alt="" className="max-h-[100px] max-w-[150px] object-contain" loading="lazy" />
      )}
      <AnswerBox
        label={`Answer for sub-question ${index + 1}`}
        inkDraftKey={draftKey && `${draftKey}:${part.id}`}
        value={parts[part.id] ?? EMPTY_WRITTEN}
        onChange={(value) => onAnswer({ kind: 'parts', parts: { ...parts, [part.id]: value } })}
      />
    </section>
  );
}
