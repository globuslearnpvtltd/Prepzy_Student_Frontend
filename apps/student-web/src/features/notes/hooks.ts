'use client';

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { notesApi, type NoteIndexEntry, type NotesPage } from './api';

/** Sections in the first request (what the student sees at once) and in each one after it. */
export const FIRST_SECTIONS = 3;
const MORE_SECTIONS = 5;
/** How long a jump waits for its section to be drawn (the maths renderer loads on first use). */
const DRAW_CHECK_MS = 100;
const DRAW_CHECKS = 30;

/**
 * A book's chapters. The answer also brings the first sections of the chapter being opened (`moduleId`), for
 * useNoteSections' `first`; it isn't part of the cache key, since the list is the same for every chapter.
 */
export function useNoteChapters(courseId: string | null, moduleId: string | null) {
  return useQuery({
    queryKey: ['notes', 'chapters', courseId],
    queryFn: () => notesApi.chapters(courseId!, { moduleId, sections: FIRST_SECTIONS }),
    enabled: courseId !== null,
  });
}

export interface NoteSections {
  noteId: string | null;
  pages: NotesPage[];
  head: string;
  wrapperClass: string | null;
  /** The whole chapter's contents list, also of sections not loaded yet. */
  index: NoteIndexEntry[];
  isPending: boolean;
  /** The first sections couldn't be loaded. */
  error: Error | null;
  /** The chapter has no notes. */
  isEmpty: boolean;
  isComplete: boolean;
  isLoadingMore: boolean;
  /** The next sections couldn't be loaded; `loadMore` tries again. */
  moreFailed: boolean;
  loadMore: () => void;
  /** Scrolls to an element of the notes, loading the sections up to it first. */
  goTo: (id: string) => void;
}

type PageParam = { offset: number; version?: string };

/**
 * A chapter's notes, a few sections at a time (GET /api/v4/notes/:noteId/sections). `first` is the first page when another
 * request already brought it (one of another chapter is ignored); `scrollTo` scrolls to an element that is on the page.
 */
export function useNoteSections(
  noteId: string | null,
  { first, scrollTo }: { first?: NotesPage | null; scrollTo: (id: string) => void },
): NoteSections {
  const query = useInfiniteQuery({
    queryKey: ['notes', 'sections', noteId],
    queryFn: ({ pageParam }) =>
      notesApi.sections(noteId!, { ...pageParam, limit: pageParam.offset === 0 ? FIRST_SECTIONS : MORE_SECTIONS }),
    initialPageParam: { offset: 0 } as PageParam,
    getNextPageParam: (last): PageParam | null =>
      last.next === null ? null : { offset: last.next, version: last.version },
    enabled: noteId !== null,
    // Sections that came with the chapter list aren't asked for again.
    staleTime: 60_000,
    ...(first && first.noteId === noteId ? { initialData: { pages: [first], pageParams: [{ offset: 0 }] } } : {}),
  });
  const { data, hasNextPage, isFetching, isFetchNextPageError, fetchNextPage, refetch } = query;
  const pages = useMemo(() => data?.pages ?? [], [data]);
  const start = pages[0];
  const index = useMemo(() => start?.index ?? [], [start]);

  // The notes were edited while the student was reading: read them again from the start, so versions never mix.
  const changed = pages.some((page) => page.changed);
  useEffect(() => {
    if (changed) void refetch();
  }, [changed, refetch]);

  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetching) void fetchNextPage();
  }, [hasNextPage, isFetching, fetchNextPage]);

  const [target, setTarget] = useState<{ noteId: string | null; id: string } | null>(null);
  const goTo = useCallback(
    (id: string) => {
      setTarget({ noteId, id });
      if (isFetchNextPageError) loadMore();
    },
    [noteId, isFetchNextPageError, loadMore],
  );

  useEffect(() => {
    if (!target) return;
    if (target.noteId !== noteId) {
      setTarget(null);
      return;
    }
    const loaded = pages.reduce((count, page) => count + page.html.length, 0);
    const section = index.find((entry) => entry.id === target.id)?.section ?? Infinity;
    let checks = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arrive = () => {
      if (document.getElementById(target.id)) {
        scrollTo(target.id);
        setTarget(null);
      } else if (section >= loaded && hasNextPage) {
        // After a failure the jump waits for the student's "Try again".
        if (!isFetchNextPageError) loadMore();
      } else if (loaded > 0 && checks++ < DRAW_CHECKS) {
        timer = setTimeout(arrive, DRAW_CHECK_MS);
      } else if (loaded > 0) {
        setTarget(null);
      }
    };
    arrive();
    return () => clearTimeout(timer);
  }, [target, noteId, pages, index, hasNextPage, isFetchNextPageError, loadMore, scrollTo]);

  return {
    noteId,
    pages,
    head: start?.head ?? '',
    wrapperClass: start?.wrapperClass ?? null,
    index,
    isPending: query.isPending,
    error: start ? null : query.error,
    isEmpty: !!start && start.total === 0,
    isComplete: !!start && !hasNextPage,
    isLoadingMore: query.isFetchingNextPage,
    moreFailed: isFetchNextPageError,
    loadMore,
    goTo,
  };
}
