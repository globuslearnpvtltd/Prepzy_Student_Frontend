'use client';

import {
  notesPdfFileName,
  useNoteChapters,
  useNoteSections,
  useNotesPdfDownload,
  type ChapterNotes,
} from '@/features/notes';
import { NotesContent } from '@/features/notes/ui';
import { userMessage } from '@/shared/lib/errors';
import { notify } from '@/shared/ui/toast';
import { duration } from '../format';
import { useItemProgress } from '../hooks';
import { ItemFrame, PrevNextCards, type ItemProps } from './item-screen';
import { buttonClass, Card, DoneTick, Eyebrow, LoadingBlock, SerifTitle } from './kit';
import { itemShortName, useAfterProgress } from './session-screen';

const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

/**
 * Summary notes / notes recap (design 2026-12-01: "‹ Science", the task's name as the title): the chapter's notes from the notes library (this
 * chapter's module of the book, loaded section by section), an "On this page" jump list, Download PDF when there is one, and Done reading.
 */
export function NotesItem({ session, item }: ItemProps) {
  const courseId = item.content.courseId ?? session.chapter?.courseId ?? null;
  const moduleId = item.content.moduleId ?? session.chapter?.moduleId ?? null;
  const chapters = useNoteChapters(
    courseId === null ? null : String(courseId),
    moduleId === null ? null : String(moduleId),
  );
  const chapter = chapters.data?.chapters.find((note) => Number(note.moduleId) === moduleId) ?? null;
  const notes = useNoteSections(chapter?.noteId ?? null, { first: chapters.data?.first, scrollTo: jump });
  const error = chapters.error ?? notes.error;
  const after = useAfterProgress();
  const progress = useItemProgress();
  const done = item.state === 'done';

  const finish = () =>
    progress.mutate(
      { itemId: item.itemId, status: 'completed' },
      {
        onSuccess: (outcome) => after(outcome, session),
        onError: (error) => notify.error(userMessage(error, "Couldn't save your progress. Please try again.")),
      },
    );

  return (
    <ItemFrame session={session} item={item}>
      <header className="flex flex-col gap-1.5">
        <Eyebrow className="text-[15px]">{itemShortName(item, session.items)}</Eyebrow>
        <SerifTitle as="h1" className="text-[30px] leading-[1.15] md:text-[40px]">
          {item.title}
        </SerifTitle>
        <p className="text-crash-muted m-0 text-[16px]">
          {[
            item.durationMinutes ? `${duration(item.durationMinutes)} read` : item.subtitle,
            'from the Prepzy notes library',
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </header>
      {!error && (chapters.isPending || (chapter && notes.isPending)) ? (
        <LoadingBlock label="Loading the notes" />
      ) : error ? (
        <Card className="p-5" role="alert">
          <p className="text-crash-ink m-0">{userMessage(error)}</p>
        </Card>
      ) : !chapter || notes.isEmpty ? (
        <Card className="p-5">
          <p className="text-crash-ink m-0">These notes will be ready very soon.</p>
        </Card>
      ) : (
        <>
          {notes.index.length > 0 && (
            <label className="bg-surface border-crash-line flex items-center gap-2 rounded-[14px] border px-4 py-3">
              <span className="text-crash-ink shrink-0 text-[16px] font-semibold">On this page:</span>
              <select
                aria-label="On this page"
                defaultValue=""
                onChange={(event) => event.target.value && notes.goTo(event.target.value)}
                className="text-crash-ink min-w-0 flex-1 bg-transparent text-[16px] font-semibold outline-none"
              >
                <option value="" disabled>
                  {notes.index[0]!.title}
                </option>
                {notes.index.map((section) => (
                  <option key={section.id} value={section.id}>
                    {section.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Card className="px-4 py-5 md:px-8 md:py-7">
            <NotesContent notes={notes} />
          </Card>
          <div className="flex flex-wrap items-center gap-3">
            {chapter.pdf && <DownloadPdf key={chapter.noteId} chapter={chapter} />}
            {done ? (
              <span className="text-crash-done flex items-center gap-2 text-[16px] font-semibold">
                <DoneTick />
                Read
              </span>
            ) : (
              <button
                type="button"
                onClick={finish}
                disabled={progress.isPending}
                className={buttonClass('primary', 'lg')}
              >
                {progress.isPending ? 'Saving…' : 'Done reading'}
              </button>
            )}
          </div>
        </>
      )}
      <PrevNextCards session={session} item={item} />
    </ItemFrame>
  );
}

/** Saves the chapter's notes PDF as a file (through the backend, which sends it as an attachment). */
function DownloadPdf({ chapter }: { chapter: ChapterNotes }) {
  const { state, download } = useNotesPdfDownload(
    chapter.noteId,
    notesPdfFileName(chapter.courseName, chapter.moduleName),
  );
  return (
    <button
      type="button"
      onClick={download}
      disabled={state === 'busy'}
      aria-live="polite"
      className={buttonClass('outline', 'lg')}
    >
      {state === 'busy' ? 'Downloading…' : state === 'failed' ? 'Could not download · try again' : 'Download PDF'}
    </button>
  );
}
