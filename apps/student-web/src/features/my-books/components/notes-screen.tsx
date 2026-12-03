'use client';

import { Alert, cx, Skeleton } from '@prepzy/design-system';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { usePickedClass } from '@/features/exam-engine';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import { useIsPhone } from '@/shared/hooks/use-is-phone';
import { isApiError, userMessage } from '@/shared/lib/errors';
import { notify } from '@/shared/ui/toast';
import { basedOn, myBooksApi, type NotesPage, type NotesTopic } from '../api';
import { bookKey } from './chapters-screen';
import { ASSETS, MaskIcon } from './kit';
import { myBooksKey } from './my-books-screen';
import { NotesPhoneView, Unplugged } from './notes-phone';
import { LearningPanel } from './learning-panel';
import { TopBar } from './top-bar';
import { TryAnswerNotes } from './try-answer-notes';

// Prepzy Advantage · a chapter's notes (Figma 05.1 change chapter, 05.2 notes, 05.3 workbook next, 05.4 offline).

export const notesKey = (exam: { category: string; examId: number }, courseId: number, moduleId: number) =>
  ['my-books', 'notes', exam.category, exam.examId, courseId, moduleId] as const;

/** A request that never reached the server (no connection): Figma 05.4. */
const isOffline = (error: unknown) =>
  (isApiError(error) && error.status === 0) || (typeof navigator !== 'undefined' && navigator.onLine === false);

export function NotesScreen({ courseId, moduleId }: { courseId: number; moduleId: number }) {
  const exam = useExam();
  const queryClient = useQueryClient();
  const phone = useIsPhone();
  const { classId, classPending } = usePickedClass();
  const key = [...notesKey(exam, courseId, moduleId), classId] as const;
  const page = useQuery({
    queryKey: key,
    queryFn: () => myBooksApi.notes(exam, courseId, moduleId, classId),
    enabled: !classPending,
    staleTime: 60_000,
  });
  const markRead = useMutation({
    mutationFn: (lectureIds: number[]) => myBooksApi.markNotesRead(exam, courseId, moduleId, lectureIds, classId),
    onSuccess: (next) => {
      queryClient.setQueryData(key, next);
      // The book's chapter statuses and My Books' "Continue learning" follow the student's reading (any class: the
      // keys below are prefixes of the per-class keys).
      void queryClient.invalidateQueries({ queryKey: bookKey(exam, courseId) });
      void queryClient.invalidateQueries({ queryKey: myBooksKey(exam) });
    },
  });

  if (page.isPending) {
    if (phone) {
      return (
        <div aria-label="Loading notes" className="flex w-full flex-col gap-4">
          <Skeleton className="h-[172px] w-full rounded-[20px]" />
          <Skeleton className="h-[480px] w-full rounded-[16px]" />
        </div>
      );
    }
    return (
      <div aria-label="Loading notes" className="flex w-full flex-col gap-6">
        <Skeleton className="h-[62px] w-full rounded-[20px]" />
        <div className="flex flex-col gap-6 lg:flex-row">
          <Skeleton className="h-[440px] w-full rounded-[24px] lg:w-[287px]" />
          <Skeleton className="h-[640px] w-full flex-1 rounded-[24px]" />
        </div>
      </div>
    );
  }
  if (page.isError && !isOffline(page.error)) {
    return <Alert tone="danger">{userMessage(page.error, "Couldn't load these notes. Please try again.")}</Alert>;
  }

  const data = page.data ?? null;
  const allRead = !!data && data.topics.length > 0 && data.topics.every((topic) => topic.read);
  const markAll = () =>
    markRead.mutate([], {
      onSuccess: () => phone && notify.success('Notes marked as read.'),
      onError: (error) => phone && notify.error(userMessage(error, "Couldn't save. Please try again.")),
    });

  if (phone) {
    // Figma Web + Responsive M · 05: its own top bar, chapter card and sheets.
    return (
      <NotesPhoneView
        page={data}
        courseId={courseId}
        moduleId={moduleId}
        allRead={allRead}
        marking={markRead.isPending}
        onMarkAll={markAll}
      />
    );
  }
  const markButton = data && data.topics.length > 0 && (
    <button
      type="button"
      onClick={markAll}
      disabled={allRead || markRead.isPending}
      className="border-brand-700 bg-surface text-brand-700 hover:bg-spotlight-tile flex h-10 shrink-0 items-center gap-2 rounded-[14px] border-[1.5px] pr-[18px] pl-3.5 text-[12px] font-semibold disabled:cursor-default disabled:opacity-70"
    >
      <MaskIcon src={`${ASSETS}/icon-mark-read.svg`} size={18} />
      <span className="hidden sm:inline">{allRead ? 'Marked as read' : 'Mark as read'}</span>
    </button>
  );

  return (
    <div className="flex w-full flex-col gap-6">
      <TopBar
        crumbs={
          data
            ? [
                { label: data.subjectName, href: routes.myBooks(exam.slug, data.subjectId) },
                { label: basedOn(data.bookTitle) },
                { label: 'Chapters', href: routes.myBook(exam.slug, courseId, moduleId) },
                { label: 'Notes' },
              ]
            : [{ label: 'Notes' }]
        }
        action={markButton}
      />
      <div className="flex w-full flex-col gap-6 lg:flex-row lg:items-start">
        {data && <LearningPanel page={data} current="notes" />}
        <section
          aria-label="Notes"
          className="border-spotlight-tile bg-surface flex min-w-0 flex-1 flex-col gap-6 rounded-[24px] border p-5 sm:p-6"
        >
          {!data ? (
            <Unplugged />
          ) : (
            <>
              <header className="flex flex-col gap-1.5">
                <p className="text-accent-400 m-0 text-[12px] leading-4 font-semibold tracking-[0.9px] uppercase">
                  {data.subjectName} · Chapter {data.chapter.number}
                </p>
                <h1 className="text-brand-700 m-0 text-[26px] leading-[34px] font-bold sm:text-[32px] sm:leading-10">
                  {data.chapter.title}
                </h1>
              </header>
              {data.html ? (
                <TryAnswerNotes html={data.html} />
              ) : (
                <p className="text-spotlight-body m-0 rounded-[16px] bg-neutral-50 p-5 text-[15px] leading-6">
                  This chapter&apos;s notes aren&apos;t published yet. Check back soon.
                </p>
              )}
              {data.topics.length > 0 && (
                <EndCard
                  page={data}
                  busy={markRead.isPending}
                  error={markRead.isError ? userMessage(markRead.error, "Couldn't save. Please try again.") : null}
                  onReadTopic={(topic) => markRead.mutate([topic.lectureId])}
                  onReadAll={markAll}
                />
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

const endCta =
  'bg-brand-700 text-on-brand flex w-full items-center justify-center gap-2 rounded-[14px] px-5 py-[15px] text-[15px] font-semibold shadow-[0_10px_20px_rgba(51,51,127,0.25)]';

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** Figma 05.2 — "you've reached the end": tick topics off, or mark the whole chapter as read. */
function EndCard({
  page,
  busy,
  error,
  onReadTopic,
  onReadAll,
}: {
  page: NotesPage;
  busy: boolean;
  error: string | null;
  onReadTopic: (topic: NotesTopic) => void;
  onReadAll: () => void;
}) {
  const exam = useExam();
  const read = page.topics.filter((topic) => topic.read).length;
  const total = page.topics.length;
  const allRead = read === total;
  const status = allRead
    ? { label: 'Completed', className: 'bg-spotlight-correct-soft text-success-400' }
    : read > 0
      ? { label: 'In progress', className: 'bg-advantage-library-rule text-accent-400' }
      : { label: 'Not started', className: 'bg-advantage-tag text-spotlight-muted' };
  const count = NUMBER_WORDS[total] ?? String(total);
  const hint = allRead
    ? 'Notes done. The workbook is next.'
    : total === 1
      ? 'Read the topic? Tick it off to unlock the workbook.'
      : `Read all ${count} topics? Tick them off to unlock the workbook.`;
  return (
    <section
      aria-labelledby="notes-end"
      className="from-spotlight-track to-advantage-library-line flex flex-col gap-6 overflow-hidden rounded-[20px] bg-linear-150 p-6 sm:p-8 lg:flex-row lg:items-center"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <p aria-hidden className="font-caveat text-accent-400 m-0 text-[22px] font-bold">
          you&apos;ve reached the end
        </p>
        <h2 id="notes-end" className="m-0 text-[20px] font-semibold text-neutral-900">
          {page.chapter.title}
        </h2>
        <ul aria-label="Topics" className="m-0 flex list-none flex-wrap gap-3 p-0">
          {page.topics.map((topic) => (
            <li key={topic.lectureId}>
              <button
                type="button"
                role="checkbox"
                aria-checked={topic.read}
                disabled={topic.read || busy}
                onClick={() => onReadTopic(topic)}
                className="border-brand-175 text-spotlight-body hover:bg-surface/60 flex items-center gap-2.5 rounded-[10px] border border-dashed py-2.5 pr-3.5 pl-3 text-[13px] font-medium disabled:cursor-default"
              >
                <span
                  aria-hidden
                  className={cx(
                    'flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px]',
                    topic.read ? 'border-success-400 bg-success-400 text-on-brand' : 'border-spotlight-muted',
                  )}
                >
                  {topic.read && <MaskIcon src={`${ASSETS}/icon-check-small.svg`} size={12} />}
                </span>
                {topic.title}
              </button>
            </li>
          ))}
        </ul>
        {error && (
          <p role="alert" className="text-spotlight-wrong m-0 text-[12px]">
            {error}
          </p>
        )}
      </div>
      <div className="flex w-full shrink-0 flex-col items-center gap-3 lg:w-[250px] lg:px-6">
        <span className={cx('rounded-[12px] px-3 py-1 text-[12px] font-semibold', status.className)}>
          {status.label}
        </span>
        <p className="text-spotlight-muted m-0 text-center text-[12px] leading-[18px]">{hint}</p>
        {allRead ? (
          // Notes done: on to the workbook (Figma 05.3 → 06.1).
          <Link
            href={routes.chapterWorkbook(exam.slug, page.courseId, page.chapter.moduleId)}
            className={cx(endCta, 'hover:bg-brand-800')}
          >
            Start Workbook
            <MaskIcon src={`${ASSETS}/icon-cta-arrow.svg`} size={18} />
          </Link>
        ) : (
          <button
            type="button"
            onClick={onReadAll}
            disabled={busy}
            className={cx(endCta, 'hover:bg-brand-800 disabled:cursor-default disabled:opacity-70')}
          >
            <MaskIcon src={`${ASSETS}/icon-done.svg`} size={20} />
            {busy ? 'Saving…' : 'Mark as read'}
          </button>
        )}
      </div>
    </section>
  );
}
