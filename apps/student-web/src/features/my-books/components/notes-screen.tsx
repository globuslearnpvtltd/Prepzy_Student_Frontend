'use client';

import { Alert, cx, Skeleton } from '@prepzy/design-system';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { usePickedClass } from '@/features/exam-engine';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import { useIsPhone } from '@/shared/hooks/use-is-phone';
import { isApiError, userMessage } from '@/shared/lib/errors';
import { notify } from '@/shared/ui/toast';
import { basedOn, myBooksApi } from '../api';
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
  const router = useRouter();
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
  // Outlined "Mark as read"; once the notes are marked, a filled "Read" (as on phones, Figma 05.2e).
  const markLabel = allRead ? 'Read' : markRead.isPending ? 'Saving…' : 'Mark as read';
  const markButton = data && data.topics.length > 0 && (
    <button
      type="button"
      onClick={markAll}
      disabled={allRead || markRead.isPending}
      aria-label={markLabel}
      className={cx(
        'border-brand-700 flex h-10 shrink-0 items-center gap-2 rounded-[14px] border-[1.5px] pr-[18px] pl-3.5 text-[12px] font-semibold disabled:cursor-default',
        allRead
          ? 'bg-brand-700 text-on-brand'
          : 'bg-surface text-brand-700 hover:bg-spotlight-tile disabled:opacity-70',
      )}
    >
      <MaskIcon src={`${ASSETS}/icon-mark-read.svg`} size={18} />
      <span className="hidden sm:inline">{markLabel}</span>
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
              <EndCard
                workbookHref={routes.chapterWorkbook(exam.slug, courseId, moduleId)}
                allRead={allRead || data.topics.length === 0}
                busy={markRead.isPending}
                error={markRead.isError ? userMessage(markRead.error, "Couldn't save. Please try again.") : null}
                onStart={() =>
                  markRead.mutate([], {
                    onSuccess: () => router.push(routes.chapterWorkbook(exam.slug, courseId, moduleId)),
                  })
                }
              />
            </>
          )}
        </section>
      </div>
    </div>
  );
}

/**
 * Figma 722:7196 — the end of the notes: "Finished reading all the notes?" and Start Now, on to the workbook (step 2).
 * Notes not marked yet are marked as read on the way (the student says they finished them); marked ones just open it.
 */
function EndCard({
  workbookHref,
  allRead,
  busy,
  error,
  onStart,
}: {
  workbookHref: string;
  allRead: boolean;
  busy: boolean;
  error: string | null;
  onStart: () => void;
}) {
  const cta =
    'bg-brand-700 text-on-brand hover:bg-brand-800 flex h-12 shrink-0 items-center justify-center gap-2 rounded-[16px] px-4 text-[14px] leading-5 font-semibold drop-shadow-[0_4px_6px_rgba(0,0,0,0.08)] max-sm:w-full';
  const arrow = (
    // eslint-disable-next-line @next/next/no-img-element -- static icon from the design
    <img src={`${ASSETS}/notes-end-arrow.svg`} alt="" aria-hidden width={16} height={16} className="size-4" />
  );
  return (
    <section
      aria-labelledby="notes-end"
      className="border-spotlight-track relative flex flex-col gap-2.5 rounded-[20px] border bg-neutral-50 p-5 shadow-[inset_0_1px_2px_rgba(255,255,255,0.25)] drop-shadow-[0_6px_9px_rgba(0,0,0,0.08)]"
    >
      <p aria-hidden className="font-caveat text-accent-400 m-0 text-[22px] leading-normal font-bold">
        you&apos;ve reached the end of notes
      </p>
      <div className="flex w-full flex-col gap-4 sm:flex-row sm:items-start sm:gap-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="bg-spotlight-tile border-spotlight-tile flex size-[42px] shrink-0 items-center justify-center rounded-[21px] border">
            {/* eslint-disable-next-line @next/next/no-img-element -- static icon from the design */}
            <img
              src={`${ASSETS}/notes-end-clipboard.svg`}
              alt=""
              aria-hidden
              width={24}
              height={24}
              className="size-6"
            />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-2 text-neutral-900">
            <h2 id="notes-end" className="m-0 text-[20px] leading-5 font-bold">
              Finished reading all the notes?
            </h2>
            <p className="m-0 text-[14px] leading-5 sm:leading-[14px]">
              Great! Let&apos;s start step 2 and practise with the Workbook.
            </p>
          </div>
        </div>
        {allRead ? (
          <Link href={workbookHref} className={cta}>
            Start Now
            {arrow}
          </Link>
        ) : (
          <button
            type="button"
            onClick={onStart}
            disabled={busy}
            className={cx(cta, 'disabled:cursor-default disabled:opacity-70')}
          >
            {busy ? 'Saving…' : 'Start Now'}
            {arrow}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-spotlight-wrong m-0 text-[12px]">
          {error}
        </p>
      )}
    </section>
  );
}
