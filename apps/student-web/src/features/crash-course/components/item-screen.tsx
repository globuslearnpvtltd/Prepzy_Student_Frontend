'use client';

import { cx } from '@prepzy/design-system';
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { routes } from '@/shared/config/routes';
import { lockedDayOf, type Item, type SessionDetail } from '../api';
import { isNotesItem, isQuestionItem, isTestItem, isVideoItem, stepLabel } from '../format';
import { useCrash, useSession } from '../hooks';
import { BackLink, Card, ErrorBlock, LoadingBlock, SerifTitle } from './kit';
import { LockedDay } from './locked-day';
import { NotesItem } from './notes-item';
import { QuestionsItem } from './questions-item';
import { itemShortName, sessionBack } from './session-screen';
import { TestIntro } from './test-intro';
import { VideoItem } from './video-item';

export interface ItemProps {
  session: SessionDetail;
  item: Item;
}

/** A task of a session (Figma 12–16 and section 4): video, notes, questions, or a test / paper's start page. */
export function ItemScreen({ sessionId, itemId }: { sessionId: string; itemId: string }) {
  const { exam } = useCrash();
  const session = useSession(sessionId);
  if (session.isPending) return <LoadingBlock label="Loading" />;
  if (session.isError) {
    const locked = lockedDayOf(session.error);
    if (locked) return <LockedDay day={locked} />;
    return <ErrorBlock error={session.error} onRetry={() => void session.refetch()} />;
  }
  const item = session.data.items.find((candidate) => String(candidate.itemId) === itemId);
  if (!item) return <ErrorBlock error={null} title="This task isn't in the session" />;
  const back = sessionBack(exam.slug, session.data);
  if (item.locked) {
    return (
      <div className="flex max-w-[720px] flex-col gap-5">
        <BackLink href={back.href}>{back.label}</BackLink>
        <Card className="flex flex-col items-start gap-3 p-6">
          <Lock aria-hidden className="text-crash-muted size-6" />
          <SerifTitle className="text-[24px]">{item.title}</SerifTitle>
          <p className="text-crash-muted m-0">
            Opens at 12 AM on Day {session.data.dayNumber}. You can see what it holds now.
          </p>
        </Card>
      </div>
    );
  }
  const props = { session: session.data, item };
  if (isVideoItem(item.itemType)) return <VideoItem key={item.itemId} {...props} />;
  if (isNotesItem(item.itemType)) return <NotesItem key={item.itemId} {...props} />;
  if (isQuestionItem(item.itemType)) return <QuestionsItem key={item.itemId} {...props} />;
  if (isTestItem(item.itemType)) return <TestIntro key={item.itemId} {...props} />;
  return <ErrorBlock error={null} title="This task can't be opened here" />;
}

/** Previous / next task of the session (sideways inside a step). */
export function neighbours(session: SessionDetail, item: Item) {
  const index = session.items.findIndex((candidate) => candidate.itemId === item.itemId);
  return { index, prev: session.items[index - 1] ?? null, next: session.items[index + 1] ?? null };
}

/**
 * The task frame (design 2026-12-01): "‹ Science" back link to the subject page, the page, and on phones the sideways
 * bar "‹ Science · Learn · Summary notes ›" (the first task's left side goes back to the subject page).
 */
export function ItemFrame({
  session,
  item,
  children,
  aside,
  taskBar = true,
}: ItemProps & {
  children: ReactNode;
  aside?: ReactNode;
  /** false: the page has its own phone bar (e.g. "Before you start": Not now / Start exam). */
  taskBar?: boolean;
}) {
  const { exam } = useCrash();
  const back = sessionBack(exam.slug, session);
  const { index, prev, next } = neighbours(session, item);
  const link = (target: Item) => routes.crashItem(exam.slug, session.sessionId, target.itemId);
  return (
    <div className="flex flex-col gap-6 pb-[80px] md:pb-0 xl:flex-row xl:items-start xl:gap-8">
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        <BackLink href={back.href}>{back.label}</BackLink>
        {children}
      </div>
      {aside && <aside className="flex w-full flex-col gap-5 xl:w-[400px] xl:shrink-0">{aside}</aside>}
      {taskBar && (
        <nav
          aria-label="Tasks of this session"
          className="bg-surface border-crash-line fixed inset-x-0 bottom-0 z-[45] grid h-[64px] grid-cols-[1fr_auto_1fr] items-center gap-2 border-t px-4 pb-[env(safe-area-inset-bottom)] text-[15px] md:hidden"
        >
          <Link
            href={prev ? link(prev) : back.href}
            className="text-brand flex min-w-0 items-center gap-1 font-semibold"
            aria-label={prev ? `Previous: ${itemShortName(prev, session.items)}` : `Back to ${back.label}`}
          >
            <ChevronLeft aria-hidden className="size-4 shrink-0" />
            <span className="truncate">{prev ? itemShortName(prev, session.items) : back.label}</span>
          </Link>
          <span
            className="text-crash-muted text-center whitespace-nowrap"
            aria-label={`Task ${index + 1} of ${session.items.length}`}
          >
            {stepLabel(session.step)}
          </span>
          {next?.locked ? (
            <span
              className="text-crash-faint flex min-w-0 items-center justify-end gap-1 font-semibold"
              aria-label={`${itemShortName(next, session.items)}, locked`}
            >
              <span className="truncate">{itemShortName(next, session.items)}</span>
              <Lock aria-hidden className="size-4 shrink-0" />
            </span>
          ) : next ? (
            <Link href={link(next)} className="text-brand flex min-w-0 items-center justify-end gap-1 font-semibold">
              <span className="truncate">{itemShortName(next, session.items)}</span>
              <ChevronRight aria-hidden className="size-4 shrink-0" />
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}

/** Desktop cards: "‹ Previous" (the first task: "‹ Back to Science") and "Next · Summary notes ›". */
export function PrevNextCards({ session, item }: ItemProps) {
  const { exam } = useCrash();
  const { prev, next } = neighbours(session, item);
  const back = sessionBack(exam.slug, session);
  const card =
    'border-crash-line bg-surface hover:border-brand hidden min-w-0 items-center gap-3 rounded-[12px] border px-5 py-3.5 md:flex';
  const label = (top: string, name: string) => (
    <span className="flex min-w-0 flex-col">
      <span className="text-crash-muted text-[14px]">{top}</span>
      <span className="text-crash-ink truncate text-[16px] font-semibold">{name}</span>
    </span>
  );
  return (
    <div className="flex justify-between gap-4">
      <Link href={prev ? routes.crashItem(exam.slug, session.sessionId, prev.itemId) : back.href} className={card}>
        <ChevronLeft aria-hidden className="text-crash-ink size-4 shrink-0" />
        {prev ? label('Previous', itemShortName(prev, session.items)) : label('Back to', back.label)}
      </Link>
      {next && !next.locked ? (
        <Link href={routes.crashItem(exam.slug, session.sessionId, next.itemId)} className={cx(card, 'text-right')}>
          {label('Next', itemShortName(next, session.items))}
          <ChevronRight aria-hidden className="text-crash-ink size-4 shrink-0" />
        </Link>
      ) : (
        <span />
      )}
    </div>
  );
}
