'use client';

import { memo, useEffect, useMemo, useRef, type MouseEvent } from 'react';
import { RichText } from '@/features/exam-engine/ui';
import { NOTES_SCOPE, notesStyles, prepareNotes, prepareSections } from '../document';
import type { NoteSections } from '../hooks';
import styles from './notes-html.module.css';

/** The next sections are requested this far before the reader gets to the end of the loaded ones. */
const READ_AHEAD = '1200px';

/** Sections that arrived together. They stay as drawn when the next ones come, so maths isn't typeset again. */
const Sections = memo(function Sections({
  html,
  continued,
  className,
}: {
  html: string;
  continued: boolean;
  className?: string;
}) {
  // The stylesheets give a chapter's first element no space or line above it: later sections must not be `:first-child`.
  const clean = useMemo(() => (continued ? '<span hidden></span>' : '') + prepareSections(html), [html, continued]);
  return (
    <div>
      <RichText html={clean} className={className} textFirst />
    </div>
  );
});

/**
 * A chapter's notes; the next sections load as the reader gets near the end of the loaded ones. Notes that bring their own
 * stylesheet (the notes_json header, or the previous app's header around notes_text) are shown with it, scoped to this box
 * so it can't restyle the app; the others use `fallbackClassName` (the reader's token-based notes styles).
 */
export function NotesContent({
  notes,
  fallbackClassName = styles.notes,
}: {
  notes: NoteSections;
  fallbackClassName?: string;
}) {
  const { pages, head, isComplete, isLoadingMore, moreFailed, loadMore, goTo } = notes;
  const { css, fonts } = useMemo(() => notesStyles(head), [head]);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = end.current;
    if (!element || isComplete || isLoadingMore || moreFailed) return;
    if (typeof IntersectionObserver === 'undefined') {
      loadMore();
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) loadMore();
      },
      { rootMargin: `0px 0px ${READ_AHEAD} 0px` },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [pages.length, isComplete, isLoadingMore, moreFailed, loadMore]);

  /** A link inside the notes to a section that isn't loaded yet. */
  const followLink = (event: MouseEvent<HTMLElement>) => {
    const href = (event.target as Element).closest('a[href^="#"]')?.getAttribute('href');
    const id = href?.slice(1);
    if (!id || document.getElementById(id)) return;
    event.preventDefault();
    goTo(id);
  };

  const content = pages.map((page, i) => (
    <Sections
      key={i}
      html={page.html.join('')}
      continued={i > 0}
      className={css ? styles.document : fallbackClassName}
    />
  ));
  return (
    <div {...{ [NOTES_SCOPE]: '' }} className="min-w-0" onClick={followLink}>
      {fonts.map((href) => (
        <link key={href} rel="stylesheet" href={href} precedence="notes-fonts" />
      ))}
      {css && <style>{css}</style>}
      {notes.wrapperClass ? <div className={notes.wrapperClass}>{content}</div> : content}
      {!isComplete && (
        <div ref={end} aria-live="polite" className="flex min-h-12 items-center justify-center pt-4 text-[14px]">
          {moreFailed ? (
            <button type="button" onClick={loadMore} className="text-brand font-semibold underline underline-offset-2">
              Couldn’t load the rest of the notes. Try again
            </button>
          ) : (
            <span className="text-neutral-600">Loading more notes…</span>
          )}
        </div>
      )}
    </div>
  );
}

/** Notes HTML that is already whole and has no contents list (my books). */
export function NotesHtml({ html, fallbackClassName = styles.notes }: { html: string; fallbackClassName?: string }) {
  const doc = useMemo(() => prepareNotes(html, []), [html]);
  return (
    <div {...{ [NOTES_SCOPE]: '' }} className="min-w-0">
      {doc.fonts.map((href) => (
        <link key={href} rel="stylesheet" href={href} precedence="notes-fonts" />
      ))}
      {doc.css && <style>{doc.css}</style>}
      <RichText html={doc.html} className={doc.css ? styles.document : fallbackClassName} textFirst />
    </div>
  );
}
