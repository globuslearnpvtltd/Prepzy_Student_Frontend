'use client';

import { cx, PaletteItem, type PaletteItemProps } from '@prepzy/design-system';
import { Camera, ChevronRight, History, Info, NotebookPen, PenLine, ScrollText, Timer } from 'lucide-react';
import Link from 'next/link';
import { AttemptsDrawer } from '@/features/learn/ui';
import { useId, useState, type ComponentType } from 'react';
import type { PaperOverview } from '../api';
import { usePaperOverview } from '../hooks';
import type { ItemProps } from './item-screen';
import type { StartAttempt } from './test-start';
import { buttonClass, Card, Eyebrow, ErrorBlock, LoadingBlock, SerifTitle, StudentArt, useHistoryBack } from './kit';

/** "3 hours", "1 hour 30 min", "45 min". */
export function paperTime(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${hours} ${hours === 1 ? 'hour' : 'hours'}${rest ? ` ${rest} min` : ''}`;
}

const NOUNS: Record<string, [string, string]> = {
  mcq: ['MCQ', 'MCQs'],
  grammar_mcq: ['MCQ', 'MCQs'],
  case_based: ['case study', 'case studies'],
  unseen_passage: ['passage', 'passages'],
};

/** "20 MCQs · 1 mark each", "3 case studies · 4 marks each", "5 questions · 12 marks". */
export function sectionLine(section: PaperOverview['sections'][number]): string {
  const [one, many] = NOUNS[section.questionType] ?? ['question', 'questions'];
  const count = `${section.questions} ${section.questions === 1 ? one : many}`;
  const marks =
    section.marksEach !== null
      ? `${section.marksEach} ${section.marksEach === 1 ? 'mark' : 'marks'} each`
      : `${section.marks} marks`;
  return `${count} · ${marks}`;
}

const sectionName = (index: number) => `Section ${String.fromCharCode(65 + index)}`;

/** The legend of the player's palette (same statuses and colours as the test player). */
const LEGEND: { status: NonNullable<PaletteItemProps['status']>; label: string }[] = [
  { status: 'not-visited', label: 'Not visited' },
  { status: 'skipped', label: 'Not answered' },
  { status: 'answered', label: 'Answered' },
  { status: 'marked', label: 'Marked for review' },
];

function Note({
  icon: Icon,
  title,
  children,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  children: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span
        aria-hidden
        className="bg-brand-50 text-brand flex size-8 shrink-0 items-center justify-center rounded-[8px]"
      >
        <Icon className="size-[18px]" />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <h3 className="text-crash-ink m-0 text-[15px] font-semibold">{title}</h3>
        <p className="text-crash-body m-0 text-[14px] leading-[21px]">{children}</p>
      </div>
    </div>
  );
}

/**
 * "Before you start" (design 2026-12-03): the task page of mock exams (chapter tests) and full papers, inside the
 * crash shell (sidebar and navbar stay): the day / subject / paper n of m, the last score + "Your attempts" drawer
 * once taken, time · questions · marks, the sections table, how marking / timer / written answers / results work,
 * what to keep ready, the palette legend, and "I have read the instructions" before Start exam. Nothing starts
 * until Start exam (the overview is read only). Not now goes back to the subject page.
 */
export function BeforeYouStart({
  session,
  item,
  kicker,
  target,
  playerHref,
  backHref,
  attempts,
  reviewHref,
  attemptsOpen,
  onAttemptsOpenChange,
}: ItemProps & {
  kicker: string;
  target: { type: string; id: number };
  playerHref: string;
  backHref: string;
  /** Newest first. */
  attempts: StartAttempt[];
  reviewHref: (attemptId: string) => string;
  attemptsOpen: boolean;
  onAttemptsOpenChange: (open: boolean) => void;
}) {
  const overview = usePaperOverview(target);
  const back = useHistoryBack();
  const [read, setRead] = useState(false);
  const checkId = useId();
  const same = session.items.filter((other) => other.itemType === item.itemType);
  const position =
    same.length > 1 ? ` ${same.findIndex((other) => other.itemId === item.itemId) + 1} of ${same.length}` : '';

  if (overview.isPending) return <LoadingBlock label="Loading the paper" />;
  if (overview.isError) return <ErrorBlock error={overview.error} onRetry={() => void overview.refetch()} />;
  const paper = overview.data;
  const written = paper.sections.some((section) => !section.onScreen);
  const latest = attempts[0] ?? null;

  const actions = (
    <>
      <Link href={backHref} onClick={back} className={cx(buttonClass('outline'), 'flex-1 md:flex-none')}>
        Not now
      </Link>
      {read ? (
        <Link href={playerHref} className={cx(buttonClass('primary'), 'flex-1 md:flex-none')}>
          Start exam
        </Link>
      ) : (
        <button type="button" disabled className={cx(buttonClass('primary'), 'flex-1 md:flex-none')}>
          Start exam
        </button>
      )}
    </>
  );

  return (
    <>
      <Card className="flex flex-col gap-6 p-5 md:p-8">
        <header className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <Eyebrow className="text-[13px]">
              Day {session.dayNumber} · {session.subject.name} · {kicker}
              {position}
            </Eyebrow>
            <SerifTitle as="h1" className="text-[26px] leading-[1.2] md:text-[32px]">
              Before you start
            </SerifTitle>
            <p className="text-crash-muted m-0 text-[15px]">{item.title}</p>
            {latest && (
              <div className="mt-1 flex flex-wrap items-center gap-3">
                <span className="text-crash-ink text-[14px]">
                  Last score <strong className="font-semibold">{`${latest.marksObtained}/${latest.totalMarks}`}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => onAttemptsOpenChange(true)}
                  aria-haspopup="dialog"
                  className={buttonClass('outline')}
                >
                  <History aria-hidden className="size-4" />
                  Your attempts · {attempts.length}
                  <ChevronRight aria-hidden className="size-4" />
                </button>
              </div>
            )}
          </div>
          <StudentArt className="w-[96px] shrink-0 md:w-[140px]" />
        </header>

        <dl className="m-0 grid grid-cols-3 gap-2.5">
          {[
            { label: 'Time', value: paperTime(paper.durationMinutes) },
            { label: 'Questions', value: String(paper.totalQuestions) },
            { label: 'Marks', value: String(paper.totalMarks) },
          ].map((tile) => (
            <div key={tile.label} className="bg-canvas flex flex-col-reverse gap-0.5 rounded-[12px] px-4 py-3">
              <dt className="text-crash-muted text-[13px]">{tile.label}</dt>
              <dd className="font-crash-serif text-crash-ink m-0 text-[20px] leading-7 font-semibold md:text-[24px]">
                {tile.value}
              </dd>
            </div>
          ))}
        </dl>

        {paper.sections.length > 0 && (
          <table className="border-crash-line w-full border-separate border-spacing-0 overflow-hidden rounded-[12px] border text-[14px]">
            <caption className="sr-only">Sections</caption>
            <tbody>
              {paper.sections.map((section, index) => (
                <tr key={section.questionType}>
                  <th
                    scope="row"
                    className="border-crash-line text-crash-ink border-b px-4 py-3 text-left align-top font-semibold md:w-[120px]"
                  >
                    {sectionName(index)}
                    <span className="text-crash-muted mt-0.5 block font-normal md:hidden">{sectionLine(section)}</span>
                  </th>
                  <td className="border-crash-line text-crash-body hidden border-b px-2 py-3 md:table-cell">
                    {sectionLine(section)}
                  </td>
                  <td className="border-crash-line border-b px-2 py-3 text-right">
                    <span
                      className={cx(
                        'rounded-full px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap',
                        section.onScreen ? 'bg-brand-50 text-brand' : 'bg-canvas text-crash-ink',
                      )}
                    >
                      {section.onScreen ? 'Tap to answer' : 'Written'}
                    </span>
                  </td>
                  <td className="border-crash-line text-crash-ink border-b px-4 py-3 text-right font-semibold whitespace-nowrap">
                    {section.marks}
                    <span className="hidden md:inline"> marks</span>
                  </td>
                </tr>
              ))}
              <tr className="bg-canvas">
                <th scope="row" className="text-crash-ink px-4 py-3 text-left font-semibold">
                  Total
                </th>
                <td className="hidden md:table-cell" />
                <td />
                <td className="text-crash-ink px-4 py-3 text-right font-semibold whitespace-nowrap">
                  {paper.totalMarks} marks
                </td>
              </tr>
            </tbody>
          </table>
        )}

        <div className="grid gap-5 md:grid-cols-2">
          <Note icon={Info} title="Marking">
            No negative marking. Where a question has an OR choice, answer only one.
          </Note>
          <Note icon={Timer} title="Timer">
            Starts when you press Start exam and keeps running if you leave. At 0:00 the paper is submitted with every
            saved answer.
          </Note>
          {written && (
            <Note icon={NotebookPen} title="Written answers">
              Type your answer, write it on the pad, or add a photo of your page. Put the question number at the top of
              each photo.
            </Note>
          )}
          <Note icon={ScrollText} title="Your result">
            {written
              ? 'MCQs are marked straight away. Written answers are checked with marks and feedback when you submit.'
              : 'Every answer is marked as soon as you submit, with the right answers to review.'}
          </Note>
        </div>

        {written && (
          <section aria-labelledby={`${checkId}-ready`} className="flex flex-col gap-2.5">
            <h2 id={`${checkId}-ready`} className="text-crash-ink m-0 text-[15px] font-semibold">
              Keep ready
            </h2>
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
              {[
                { icon: ScrollText, label: 'Plain sheets' },
                { icon: PenLine, label: 'Blue or black pen' },
                { icon: Camera, label: 'Phone camera' },
              ].map(({ icon: Icon, label }) => (
                <li
                  key={label}
                  className="border-crash-line text-crash-ink flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-semibold"
                >
                  <Icon aria-hidden className="size-4" />
                  {label}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby={`${checkId}-palette`} className="flex flex-col gap-2.5">
          <h2 id={`${checkId}-palette`} className="text-crash-ink m-0 text-[15px] font-semibold">
            Question palette
          </h2>
          <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-3 p-0">
            {LEGEND.map(({ status, label }) => (
              <li key={status} className="text-crash-body flex items-center gap-2 text-[13px]">
                <PaletteItem
                  number={1}
                  status={status}
                  tabIndex={-1}
                  aria-hidden
                  className="pointer-events-none size-9 shrink-0 text-xs"
                />
                {label}
              </li>
            ))}
          </ul>
        </section>

        {/* Always in view: sticks to the bottom of the screen while the instructions scroll (user, 2026-12-03). */}
        <div className="border-crash-line bg-surface sticky bottom-0 z-10 -mx-5 -mb-5 flex flex-col gap-3 rounded-b-lg border-t px-5 pt-4 pb-[max(16px,env(safe-area-inset-bottom))] md:-mx-8 md:-mb-8 md:flex-row md:items-center md:justify-between md:gap-4 md:px-8 md:py-5">
          <label htmlFor={checkId} className="text-crash-ink flex cursor-pointer items-center gap-3 text-[15px]">
            <input
              id={checkId}
              type="checkbox"
              checked={read}
              onChange={(event) => setRead(event.target.checked)}
              className="accent-brand size-5"
            />
            I have read the instructions
          </label>
          <div className="flex gap-3">{actions}</div>
        </div>
      </Card>
      <AttemptsDrawer
        open={attemptsOpen}
        onOpenChange={onAttemptsOpenChange}
        subtitle={item.title}
        attempts={attempts.map((attempt) => ({
          attemptId: String(attempt.attemptId),
          attemptNumber: attempt.attemptNumber,
          score: `${attempt.marksObtained}/${attempt.totalMarks}`,
          date: attempt.attemptDate,
        }))}
        emptyMessage="Take this test. Your score and answers will show up here."
        reviewHref={reviewHref}
      />
    </>
  );
}
