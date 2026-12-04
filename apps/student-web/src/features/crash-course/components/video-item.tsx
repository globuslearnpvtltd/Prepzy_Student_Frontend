'use client';

import { cx } from '@prepzy/design-system';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, ChevronDown, ChevronRight, Circle, Languages, MessageSquareText, ScrollText } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { useSolveQuestion } from '@/features/doubt-solver';
import { RichText } from '@/features/exam-engine/ui';
import { learnApi, learnKeys } from '@/features/learn';
import { LectureVideoPlayer } from '@/features/learn/ui';
import { notesApi } from '@/features/notes';
import { routes } from '@/shared/config/routes';
import { userMessage } from '@/shared/lib/errors';
import { notify } from '@/shared/ui/toast';
import { crashApi, type Item, type ProgressOutcome, type SessionDetail } from '../api';
import { isNotesItem, isQuestionItem, isVideoItem } from '../format';
import { crashKeys, useCrash, useItemProgress } from '../hooks';
import { buttonClass, Card, DoneTick, Eyebrow, ItemIcon, Padlock, ProgressBar, SerifTitle } from './kit';
import { sessionHref } from './links';
import { ItemFrame, neighbours, PrevNextCards, type ItemProps } from './item-screen';
import { itemShortName, useAfterProgress } from './session-screen';

/** The player's language key (same as board lectures), so the choice carries across videos. */
const LANGUAGE_KEY = 'cbse_video_language';

function readLanguage(): string | null {
  try {
    return window.localStorage.getItem(LANGUAGE_KEY);
  } catch {
    return null;
  }
}

function saveLanguage(language: string) {
  try {
    window.localStorage.setItem(LANGUAGE_KEY, language);
  } catch {
    // private mode: the choice lasts for this page only
  }
}

const capitalize = (value: string) => (value ? value[0]!.toUpperCase() + value.slice(1) : value);

/** The video's player source: a lecture's language links, or a chapter summary video's single link. */
function useVideo(item: Item) {
  const lectureId = item.content.lectureId ? String(item.content.lectureId) : null;
  const noteId = item.content.noteId ? String(item.content.noteId) : null;
  const lecture = useQuery({
    queryKey: learnKeys.lecture(lectureId ?? ''),
    queryFn: () => learnApi.lecture(lectureId!),
    enabled: item.itemType === 'lecture_video' && !!lectureId,
  });
  const transcript = useQuery({
    queryKey: learnKeys.transcript(lectureId ?? ''),
    queryFn: () => learnApi.transcript(lectureId!),
    enabled: item.itemType === 'lecture_video' && !!lectureId,
  });
  const summary = useQuery({
    queryKey: ['notes', 'summary-video', noteId ?? ''],
    queryFn: () => notesApi.summaryVideo(noteId!),
    enabled: item.itemType === 'summary_video' && !!noteId,
  });
  if (item.itemType === 'summary_video') {
    return {
      pending: summary.isPending,
      error: summary.error,
      videos: summary.data?.videoUrl ? [{ language: '', link: summary.data.videoUrl }] : [],
      description: summary.data?.description ?? null,
      transcript: summary.data?.narrations.join('\n\n') ?? '',
    };
  }
  return {
    pending: lecture.isPending,
    error: lecture.error,
    videos: lecture.data?.videos ?? [],
    description: lecture.data?.description ?? null,
    transcript: transcript.data ?? '',
  };
}

/**
 * Video lesson (design 2026-12-01): "‹ Science", the player, the title with a language pill, Description / Transcript
 * (phones: Language + Transcript chips), Back to / Next cards, and on the right the session's tasks ("Today · Science")
 * and what comes after it. When the video ends: "Up next" with the next task's button (no autoplay), a green
 * "… done · … next" line and, for a lecture video, the quick check.
 */
export function VideoItem({ session, item }: ItemProps) {
  const { exam } = useCrash();
  const video = useVideo(item);
  const [tab, setTab] = useState<'description' | 'transcript'>('description');
  const [phoneTranscript, setPhoneTranscript] = useState(false);
  const [language, setLanguage] = useState<string | null>(readLanguage);
  const [finished, setFinished] = useState<ProgressOutcome | null>(null);
  const started = useRef(false);
  const progress = useItemProgress();
  const after = useAfterProgress();
  const chapterName = session.chapter?.name ?? session.title;
  const languages = video.videos.map((v) => v.language).filter(Boolean);
  const current = languages.includes(language ?? '') ? language! : (languages[0] ?? null);

  const onPlay = () => {
    if (started.current || item.state === 'done') return;
    started.current = true;
    progress.mutate({ itemId: item.itemId, status: 'in_progress' });
  };
  const onEnded = () =>
    progress.mutate(
      { itemId: item.itemId, status: 'completed' },
      {
        onSuccess: (outcome) => setFinished(outcome),
        onError: (error) => notify.error(userMessage(error, "Couldn't save your progress. Please try again.")),
      },
    );
  const pickLanguage = (value: string) => {
    setLanguage(value);
    saveLanguage(value);
  };

  return (
    <ItemFrame session={session} item={item} aside={<VideoAside session={session} item={item} />}>
      {finished ? (
        <>
          <UpNext
            session={session}
            outcome={finished}
            onGo={() => after(finished, session)}
            onStay={() => setFinished(null)}
          />
          <p className="bg-crash-done-soft text-crash-done m-0 flex items-center gap-3 rounded-[12px] px-4 py-3.5 text-[16px]">
            <DoneTick />
            {doneLine(session, item, finished)}
          </p>
        </>
      ) : (
        <div className="bg-crash-night relative -mx-4 aspect-video overflow-hidden md:mx-0 md:rounded-2xl">
          {video.pending ? (
            <div aria-busy="true" aria-label="Loading video" className="h-full w-full" />
          ) : video.videos.length === 0 ? (
            <p className="text-crash-night-muted m-0 flex h-full items-center justify-center p-6 text-center">
              {video.error ? userMessage(video.error) : 'This video will be live very soon.'}
            </p>
          ) : (
            <LectureVideoPlayer
              videos={video.videos}
              title={item.title}
              language={current}
              onLanguageChange={pickLanguage}
              onPlay={onPlay}
              onEnded={onEnded}
              analytics={{ examId: exam.slug, subject: session.subject.name, chapterName, lectureTitle: item.title }}
            />
          )}
        </div>
      )}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-6">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Eyebrow className="md:hidden">{session.subject.name}</Eyebrow>
          <SerifTitle as="h1" className="text-[26px] leading-[1.2] md:text-[28px]">
            {item.title}
          </SerifTitle>
        </div>
        {!finished && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {languages.length > 1 && current && (
              <label className="border-crash-line bg-surface text-crash-ink relative flex h-10 items-center gap-2 rounded-full border px-4 text-[15px] font-semibold">
                <Languages aria-hidden className="size-4 shrink-0" />
                <span aria-hidden>{capitalize(current)}</span>
                <ChevronDown aria-hidden className="text-crash-muted size-4 shrink-0" />
                <select
                  aria-label="Video language"
                  value={current}
                  onChange={(event) => pickLanguage(event.target.value)}
                  className="absolute inset-0 cursor-pointer opacity-0"
                >
                  {languages.map((value) => (
                    <option key={value} value={value}>
                      {capitalize(value)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              aria-pressed={phoneTranscript}
              onClick={() => {
                setPhoneTranscript((open) => !open);
                setTab('transcript');
              }}
              className="border-crash-line bg-surface text-crash-ink flex h-10 items-center gap-2 rounded-full border px-4 text-[15px] font-semibold md:hidden"
            >
              <ScrollText aria-hidden className="size-4 shrink-0" />
              Transcript
            </button>
          </div>
        )}
      </div>
      {finished && item.itemType === 'lecture_video' && <QuickCheck item={item} />}
      {!finished && (
        <>
          <div
            role="tablist"
            aria-label="About this video"
            className="border-crash-line flex gap-6 border-b max-md:hidden"
          >
            {(
              [
                ['description', 'Description'],
                ['transcript', 'Transcript'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={cx(
                  '-mb-px border-b-2 pb-2.5 text-[16px] font-medium',
                  tab === key ? 'border-brand text-brand' : 'text-crash-muted border-transparent',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <div
            role="tabpanel"
            className={cx(
              'text-crash-body max-h-[320px] overflow-y-auto text-[16px] leading-7',
              !phoneTranscript && 'max-md:hidden',
            )}
          >
            {tab === 'description' ? (
              <p className="m-0">{video.description || 'No description for this video yet.'}</p>
            ) : video.transcript ? (
              <RichText html={video.transcript} />
            ) : (
              <p className="m-0">No transcript currently available.</p>
            )}
          </div>
          <PrevNextCards session={session} item={item} />
        </>
      )}
      {progress.isError && !finished && (
        <button type="button" onClick={onEnded} className={buttonClass('outline') + ' self-start'}>
          Mark this video watched
        </button>
      )}
    </ItemFrame>
  );
}

/** "Summary video done · notes are next", "Video 2 done · Video 3 is next", "Summary video done · session done". */
function doneLine(session: SessionDetail, item: Item, outcome: ProgressOutcome): string {
  const name = itemShortName(item, session.items);
  const next = outcome.next ? session.items.find((candidate) => candidate.itemId === outcome.next!.itemId) : undefined;
  if (outcome.sessionDone || outcome.dayDone || !next) return `${name} done · ${session.subject.name} session done`;
  if (isNotesItem(next.itemType)) return `${name} done · notes are next`;
  return `${name} done · ${itemShortName(next, session.items)} is next`;
}

/** The next task's button words on the "Up next" panel. */
function openWords(item: Item): string {
  if (isVideoItem(item.itemType)) return 'Play video';
  if (isNotesItem(item.itemType)) return 'Open notes';
  if (isQuestionItem(item.itemType)) return 'Start questions';
  return 'Open';
}

/** "Up next · Summary notes · Open notes / Stay here" (or "Session done · Continue"). Nothing plays by itself. */
function UpNext({
  session,
  outcome,
  onGo,
  onStay,
}: {
  session: SessionDetail;
  outcome: ProgressOutcome;
  onGo: () => void;
  onStay: () => void;
}) {
  const next = outcome.next ? session.items.find((candidate) => candidate.itemId === outcome.next!.itemId) : undefined;
  const finishing = outcome.sessionDone || outcome.dayDone || !next;
  return (
    <section
      aria-live="polite"
      className="bg-crash-night -mx-4 flex flex-col items-center gap-3 px-6 py-8 text-center md:mx-0 md:rounded-2xl"
    >
      <p className="text-on-brand m-0 text-[15px] font-semibold">{finishing ? 'Session done' : 'Up next'}</p>
      {!finishing && (
        <p className="text-on-brand m-0 text-[22px] leading-8 font-semibold">{itemShortName(next, session.items)}</p>
      )}
      <div className="mt-1 flex items-center gap-6">
        <button
          type="button"
          onClick={onGo}
          className="bg-surface text-brand h-12 rounded-full px-8 text-[17px] font-semibold"
        >
          {finishing ? 'Continue' : openWords(next)}
        </button>
        <button type="button" onClick={onStay} className="text-crash-night-muted text-[17px] font-semibold">
          Stay here
        </button>
      </div>
    </section>
  );
}

/** "Quick check · 1 question": one MCQ about the video, answered at once (not stored). */
function QuickCheck({ item }: { item: Item }) {
  const { exam, classId } = useCrash();
  const check = useQuery({
    queryKey: crashKeys.quickCheck(exam.examId, classId, item.itemId),
    queryFn: () => crashApi.quickCheck(exam, classId, item.itemId),
    staleTime: Infinity,
  });
  const answer = useMutation({
    mutationFn: ({ questionId, optionId }: { questionId: number; optionId: number }) =>
      crashApi.answerQuickCheck(exam, classId, item.itemId, questionId, optionId),
  });
  if (!check.data) return null;
  const question = check.data;
  const chosen = answer.variables?.optionId ?? null;
  const result = answer.data;
  return (
    <Card className="flex flex-col gap-3 p-4 md:p-6" aria-label="Quick check">
      <p className="text-crash-muted m-0 text-[15px] font-semibold">Quick check · 1 question</p>
      <RichText html={question.text} className="text-crash-ink text-[17px] font-semibold" />
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {question.options.map((option, index) => {
          const right = result && option.optionId === result.correctOptionId;
          const wrong = result && option.optionId === chosen && !result.correct;
          return (
            <li key={option.optionId}>
              <button
                type="button"
                disabled={!!result || answer.isPending}
                onClick={() => answer.mutate({ questionId: question.questionId, optionId: option.optionId })}
                aria-pressed={chosen === option.optionId}
                className={cx(
                  'flex w-full items-center gap-4 rounded-[14px] border-2 px-4 py-3 text-left text-[16px]',
                  right
                    ? 'border-crash-done bg-crash-done-soft'
                    : wrong
                      ? 'border-crash-wrong bg-crash-wrong-soft'
                      : 'border-crash-line bg-surface',
                )}
              >
                <span
                  className={cx(
                    'flex size-9 shrink-0 items-center justify-center rounded-full text-[15px] font-semibold',
                    right
                      ? 'bg-crash-done text-on-brand'
                      : wrong
                        ? 'bg-crash-wrong text-on-brand'
                        : 'bg-crash-chip text-crash-muted',
                  )}
                >
                  {String.fromCharCode(65 + index)}
                </span>
                <RichText html={option.text} className="text-crash-ink flex-1" />
                {right && <Check aria-label="Right answer" className="text-crash-done size-5" />}
              </button>
            </li>
          );
        })}
      </ul>
      {result && (
        <p className={cx('m-0 text-[15px] font-semibold', result.correct ? 'text-crash-done' : 'text-crash-wrong')}>
          {result.correct ? 'Right.' : 'Not quite.'} {result.explanation ?? ''}
        </p>
      )}
      {answer.isError && <p className="text-danger m-0 text-[14px]">{userMessage(answer.error)}</p>}
    </Card>
  );
}

/**
 * Right column: "Today · Science" with the session's tasks (the current one numbered and shaded) and "After this
 * session · Next: Social Science". Phones: "Up next in this session" and "Pause and ask Socrates about this video".
 */
function VideoAside({ session, item }: ItemProps) {
  const { exam, today } = useCrash();
  const solve = useSolveQuestion(exam);
  const done = session.items.filter((candidate) => candidate.state === 'done').length;
  const index = today.todaySessions.findIndex((s) => s.sessionId === session.sessionId);
  const after = index >= 0 ? today.todaySessions.slice(index + 1).find((s) => s.state !== 'done') : undefined;
  const { index: position } = neighbours(session, item);
  const upNext = session.items.slice(position + 1).find((candidate) => candidate.state !== 'done');
  const isToday =
    session.state === 'today' || session.state === 'in_progress' || session.dayNumber === today.plan.dayNumber;
  const askSocrates = () =>
    solve(
      {
        html: `<p>I am watching the video lesson "${item.title}" of the chapter "${session.chapter?.name ?? session.title}" and did not get a step. Please explain it.</p>`,
      },
      session.subject.name,
    );
  return (
    <>
      <Card className="hidden flex-col gap-2 p-5 md:flex" aria-label="This session">
        <Eyebrow>{isToday ? 'Today' : `Day ${session.dayNumber}`}</Eyebrow>
        <h2 className="text-crash-ink m-0 text-[20px] font-semibold">{session.subject.name}</h2>
        <div className="flex items-center gap-3">
          <ProgressBar value={done} max={session.items.length} className="flex-1" label="Tasks done" />
          <span className="text-crash-muted shrink-0 text-[14px]">
            {done} of {session.items.length} done
          </span>
        </div>
        <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0">
          {session.items.map((task, i) => {
            const isCurrent = task.itemId === item.itemId;
            const name = itemShortName(task, session.items);
            const row = (
              <>
                {task.state === 'done' ? (
                  <DoneTick className="mt-0.5" />
                ) : isCurrent ? (
                  <span className="bg-brand text-on-brand mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold">
                    {i + 1}
                  </span>
                ) : (
                  <ItemIcon type={task.itemType} className="text-crash-muted mt-0.5" />
                )}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span
                    className={cx(
                      'text-[16px]',
                      task.state === 'done' ? 'text-crash-muted' : 'text-crash-ink',
                      isCurrent && 'font-semibold',
                    )}
                  >
                    {name}
                  </span>
                  {task.subtitle && <span className="text-crash-muted text-[13px] font-medium">{task.subtitle}</span>}
                </span>
                {task.locked ? (
                  <Padlock />
                ) : (
                  !isCurrent && <ChevronRight aria-hidden className="text-crash-muted size-4 shrink-0 self-center" />
                )}
              </>
            );
            return (
              <li key={task.itemId} className={cx(i > 0 && !isCurrent && 'border-crash-line border-t')}>
                {task.locked ? (
                  <div className="flex items-start gap-3 px-3 py-3">{row}</div>
                ) : (
                  <Link
                    href={routes.crashItem(exam.slug, session.sessionId, task.itemId)}
                    aria-current={isCurrent ? 'page' : undefined}
                    className={cx(
                      'flex items-start gap-3 rounded-[12px] px-3 py-3',
                      isCurrent ? 'bg-brand-50' : 'hover:bg-canvas',
                    )}
                  >
                    {row}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      {upNext && (
        <Card className="flex flex-col gap-1 p-4 md:hidden" aria-label="Up next in this session">
          <p className="text-crash-muted m-0 text-[15px] font-medium">Up next in this session</p>
          {upNext.locked ? (
            <p className="m-0 flex items-center gap-3 py-2">
              <Padlock />
              <span className="text-crash-ink text-[17px]">{itemShortName(upNext, session.items)}</span>
            </p>
          ) : (
            <Link
              href={routes.crashItem(exam.slug, session.sessionId, upNext.itemId)}
              className="flex items-center gap-3 py-2"
            >
              <Circle aria-hidden className="text-crash-muted size-6 shrink-0" />
              <span className="flex flex-col">
                <span className="text-crash-ink text-[17px]">{itemShortName(upNext, session.items)}</span>
                {upNext.subtitle && <span className="text-crash-muted text-[14px] font-medium">{upNext.subtitle}</span>}
              </span>
            </Link>
          )}
        </Card>
      )}
      <button
        type="button"
        onClick={askSocrates}
        className="bg-brand-50 flex items-center gap-3 rounded-[16px] p-4 text-left md:hidden"
      >
        <MessageSquareText aria-hidden className="text-brand size-6 shrink-0" />
        <span className="text-crash-ink flex-1 text-[16px]">Pause and ask Socrates about this video</span>
        <ChevronRight aria-hidden className="text-crash-muted size-5 shrink-0" />
      </button>
      {after && (
        <Card className="hidden flex-col gap-1.5 p-5 md:flex" aria-label="After this session">
          <p className="text-crash-muted m-0 text-[14px] font-medium">After this session</p>
          <Link href={sessionHref(exam, after)} className="text-crash-ink text-[17px] leading-7 hover:underline">
            Next: {after.subject.name}
          </Link>
        </Card>
      )}
    </>
  );
}
