'use client';

import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@prepzy/design-system';
import { useQuery } from '@tanstack/react-query';
import { Book, Star, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { planTier, useActivePlan, useCurrentUser } from '@/features/auth';
import { titleCase } from '@/features/learn';
import { classLabel, formatInr } from '@/features/plans';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import { dashboardApi, type AdvantageOffer } from './api';

// "New on Prepzy" popup (design: Prepzy Advantage – launch screens, "CBSE · popup after login" / "JAC · popup after
// login"): on a board exam's dashboard, Prepzy Advantage for the class the student is on. Shown at most once a day
// per account and class (India date, in this browser): right after login / sign-up, on the first dashboard visit of
// the day of a student who is still signed in, and on switching to another class that day. Which classes get it is the
// backend's call (a class with a live paid Advantage plan and books, that the student has no Advantage plan for), so a
// new class needs only data.

const SEEN_KEY = 'advantageOfferSeen';
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

/** Today in India, YYYY-MM-DD. */
export const istDay = (now: Date = new Date()): string => new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

const seenKey = (accountId: number, classId: number) => `${SEEN_KEY}:${accountId}:${classId}`;

/** Whether this account saw the popup of this class today (India date). Private mode: never seen. */
export function seenToday(accountId: number, classId: number, now: Date = new Date()): boolean {
  try {
    return window.localStorage.getItem(seenKey(accountId, classId)) === istDay(now);
  } catch {
    return false;
  }
}

export function markSeen(accountId: number, classId: number, now: Date = new Date()): void {
  try {
    window.localStorage.setItem(seenKey(accountId, classId), istDay(now));
  } catch {
    // Private mode: it may show again on the next visit today.
  }
}

/** "A", "A and B", "A, B and C". */
const listOf = (items: string[]) =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

const formatDay = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(
    new Date(iso),
  );

/** The board dashboard widget: renders nothing until there is an offer to show today. */
export function AdvantageOfferPopup() {
  const exam = useExam();
  const user = useCurrentUser();
  const plan = useActivePlan(exam);
  const accountId = user.data?.accountId ?? null;
  // The class on screen: the class-switcher plan's, else the account's own class (a student on the free tier).
  const classId = plan.data?.classId ?? (plan.isPending ? null : (user.data?.classId ?? null));

  // The class whose popup is still due today (re-read on switching class). Read after mount: localStorage isn't there
  // on the server.
  const [dueClass, setDueClass] = useState<number | null>(null);
  useEffect(() => {
    setDueClass(accountId !== null && classId !== null && !seenToday(accountId, classId) ? classId : null);
  }, [accountId, classId]);
  const due = classId !== null && dueClass === classId;

  const offer = useQuery({
    queryKey: ['dashboard', 'advantage-offer', exam.examId, classId],
    queryFn: () => dashboardApi.advantageOffer(exam, classId!),
    enabled: exam.category === 'board' && due,
    staleTime: 5 * 60_000,
    retry: false,
  });

  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!due || classId === null || accountId === null || offer.data?.classId !== classId) return;
    // Counted as seen as soon as it opens, so a refresh or another tab doesn't show it again today.
    markSeen(accountId, classId);
    setDueClass(null);
    setOpen(true);
  }, [due, offer.data, classId, accountId]);

  if (!offer.data) return null;
  return <AdvantageOfferDialog offer={offer.data} open={open} onOpenChange={setOpen} boardLabel={exam.label} />;
}

export function AdvantageOfferDialog({
  offer,
  open,
  onOpenChange,
  boardLabel,
}: {
  offer: AdvantageOffer;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The board's name, for "Works with any board, including …". */
  boardLabel: string;
}) {
  const className = classLabel(offer.classTitle, offer.streamName);
  const title = `Prepzy Advantage · ${className}`;
  const tier = planTier({ durationMonths: offer.plan.durationMonths });
  const price = `${formatInr(offer.plan.price)} · ${tier} plan${
    offer.plan.validTill ? ` valid till ${formatDay(offer.plan.validTill)}` : ''
  }.`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        // Focus the dialog itself, not the ✕ (it would open with a focus ring); Tab still starts inside it.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement | null)?.focus();
        }}
        overlayClassName="bg-brand-700/55"
        className="max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-[620px] gap-0 overflow-y-auto rounded-[28px] border-0 p-0 outline-none focus:outline-none focus-visible:outline-none shadow-[0_30px_80px_rgba(31,41,55,0.35)]"
      >
        <DialogClose
          aria-label="Close"
          className="text-on-brand absolute top-3.5 right-3.5 grid size-12 place-items-center rounded-xl hover:bg-neutral-0/10"
        >
          <X aria-hidden className="size-5" strokeWidth={2} />
        </DialogClose>

        <div className="bg-brand-700 text-on-brand flex flex-col gap-2.5 px-6 py-6 pr-16 md:px-8 md:py-[30px]">
          <span className="inline-flex items-center gap-2 text-[15px] font-bold">
            <Star aria-hidden className="fill-accent-400 text-accent-400 size-5" strokeWidth={0} />
            New on Prepzy
          </span>
          <DialogTitle className="text-on-brand m-0 text-[24px] leading-[1.15] font-extrabold md:text-[30px]">
            {title}
          </DialogTitle>
          <p className="text-brand-100 m-0 text-[15px] md:text-[17px]">Built for the top of the class.</p>
        </div>

        <div className="flex flex-col gap-3.5 px-6 pt-[26px] pb-[30px] md:px-8">
          {offer.otherBoard && (
            <p className="text-brand-700 m-0 text-[13px] font-semibold">Works with any board, including {boardLabel}.</p>
          )}
          <DialogDescription className="m-0 text-[15px] font-semibold text-neutral-900">
            Study material and practice questions based on popular reference books:
          </DialogDescription>
          <ul className="m-0 grid list-none gap-2 p-0 text-[14px] text-neutral-900">
            {offer.subjects.map((subject) => (
              <li key={subject.id} className="flex items-start gap-2.5">
                <Book aria-hidden className="text-brand-700 mt-0.5 size-4 shrink-0" strokeWidth={1.8} />
                <span>
                  {titleCase(subject.name)} · based on {listOf(subject.books)}
                </span>
              </li>
            ))}
          </ul>
          <p className="m-0 text-[14px] text-neutral-600">
            Full chapter notes, worked examples you try first, and end-of-chapter problems.
          </p>
          <p className="m-0 rounded-xl bg-neutral-50 px-3.5 py-2.5 text-[13px] text-neutral-600">
            Also for you: <strong>Prepzy Advantage · NEET-UG (coming soon)</strong>
          </p>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href={routes.plansPurchase(offer.examSlug, { CLASSID: offer.classId })}
              onClick={() => onOpenChange(false)}
              className="bg-accent-400 text-on-brand hover:bg-accent-500 inline-flex flex-[1_1_200px] items-center justify-center rounded-xl px-[22px] py-[13px] text-[15px] leading-[1.2] font-semibold no-underline transition-colors hover:text-on-brand"
            >
              See what&apos;s inside
            </Link>
            <DialogClose className="text-brand-700 hover:bg-brand-50 inline-flex flex-[0_1_160px] items-center justify-center rounded-xl px-[22px] py-[13px] text-[15px] leading-[1.2] font-semibold">
              Maybe later
            </DialogClose>
          </div>
       
        </div>
      </DialogContent>
    </Dialog>
  );
}
