'use client';

import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@prepzy/design-system';
import { X } from 'lucide-react';
import { useLeftOut } from '../hooks';
import { ErrorBlock, LoadingBlock, SubjectIcon } from './kit';

/** "See what is left out": the chapters the plan doesn't schedule (worth the fewest marks), by subject. */
export function LeftOutDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const leftOut = useLeftOut(open);
  const groups = new Map<string, NonNullable<typeof leftOut.data>['chapters']>();
  for (const chapter of leftOut.data?.chapters ?? []) {
    groups.set(chapter.subject.name, [...(groups.get(chapter.subject.name) ?? []), chapter]);
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="font-crash-sans max-w-[560px] gap-4 p-5 md:p-7" aria-describedby="left-out-intro">
        <div className="flex items-start justify-between gap-3">
          <DialogTitle className="font-crash-serif text-crash-ink m-0 text-[24px] font-semibold">
            What the plan leaves out
          </DialogTitle>
          <DialogClose
            aria-label="Close"
            className="border-crash-line text-crash-ink hover:bg-canvas flex size-10 shrink-0 items-center justify-center rounded-full border"
          >
            <X aria-hidden className="size-4" />
          </DialogClose>
        </div>
        <DialogDescription id="left-out-intro" className="text-crash-muted m-0 text-[15px] leading-6">
          {leftOut.data && leftOut.data.totalMarks
            ? `The plan covers about ${leftOut.data.marksInPlan} of the ${leftOut.data.totalMarks} theory marks. These chapters are worth the least, so the rest get enough days. They stay open in the Learn library.`
            : 'These chapters are worth the least, so the rest get enough days. They stay open in the Learn library.'}
        </DialogDescription>
        {leftOut.isPending ? (
          <LoadingBlock label="Loading" />
        ) : leftOut.isError ? (
          <ErrorBlock error={leftOut.error} onRetry={() => void leftOut.refetch()} />
        ) : leftOut.data.chapters.length === 0 ? (
          <p className="text-crash-ink m-0">Every chapter is in the plan.</p>
        ) : (
          <div className="flex flex-col gap-5">
            {[...groups.entries()].map(([subject, chapters]) => (
              <section key={subject} aria-label={subject} className="flex flex-col gap-2">
                <h3 className="text-crash-ink m-0 flex items-center gap-2.5 text-[16px] font-semibold">
                  <SubjectIcon subject={chapters[0]!.subject} size="sm" tone="muted" />
                  {subject}
                </h3>
                <ul className="m-0 flex list-none flex-col p-0">
                  {chapters.map((chapter) => (
                    <li
                      key={chapter.name}
                      className="border-crash-line flex items-center justify-between gap-3 border-t py-2.5 text-[15px]"
                    >
                      <span className="text-crash-ink">
                        {chapter.chapterNumber !== null && (
                          <span className="text-crash-muted">Ch {chapter.chapterNumber} · </span>
                        )}
                        {chapter.name}
                      </span>
                      <span className="text-crash-muted shrink-0">about {chapter.marks} marks</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
