'use client';

import { Skeleton, cx } from '@prepzy/design-system';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useCurrentUser } from '@/features/auth';
import { usePickedClass } from '@/features/exam-engine';
import { SocratesReplyText } from '@/features/my-books/ui';
import { routes } from '@/shared/config/routes';
import { useExam } from '@/shared/hooks/use-exam';
import { userMessage } from '@/shared/lib/errors';
import { socratesApi, timeLabel, titleCase, type Doubt, type DoubtMessage, type SocratesChapter } from '../api';
import { ASK, Composer, type ComposerHandle, type ComposerMessage } from './composer';
import { DoubtsDrawer } from './doubts-drawer';
import { SocratesUsageNote, socratesUsageKey } from './usage-note';

// Prepzy Advantage · Ask Socrates (Figma 13.1 home, 13.2 your doubts, 13.3–13.9 the question box, 13.10 an answer).
// /[exam]/ask-socrates is the home; ?doubt=ID opens that doubt. Sending from the home starts a doubt (the plan's doubt
// limit counts it) and opens it; the question shows at once and Socrates' answer follows.

export const socratesKey = (exam: { category: string; examId: number }) =>
  ['advantage-socrates', exam.category, exam.examId] as const;

interface Pending {
  chatId: number;
  message: ComposerMessage;
  /** Socrates couldn't answer: the question stays with Try again. */
  error: string | null;
}

const Icon = ({ name, size }: { name: string; size: number }) => (
  // eslint-disable-next-line @next/next/no-img-element -- static icon
  <img src={`${ASK}/${name}.svg`} alt="" aria-hidden width={size} height={size} className="shrink-0" />
);

function DoubtsButton({ count, onClick }: { count: number | null; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      className="border-spotlight-tile bg-surface text-spotlight-text flex h-10 shrink-0 items-center gap-2 rounded-[12px] border pr-3.5 pl-3 text-[13px] font-semibold hover:bg-neutral-50"
    >
      <Icon name="icon-doubts" size={17} />
      Your doubts
      {count !== null && (
        <span className="bg-spotlight-track text-brand-700 flex h-5 min-w-5 items-center justify-center rounded-[10px] px-1.5 text-[11px] font-semibold">
          {count}
        </span>
      )}
    </button>
  );
}

function NewDoubtButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="bg-brand-700 text-on-brand hover:bg-brand-800 flex h-10 shrink-0 items-center gap-2 rounded-[12px] px-3.5 text-[13px] font-semibold shadow-[0_8px_16px_0_rgba(61,52,139,0.4)]"
    >
      <Icon name="icon-plus" size={15} />
      New doubt
    </button>
  );
}

/** "Physics · Ch 5": the doubt's subject, and the chapter when it's the one on the chip. */
function chipLabel(doubt: Doubt, chapter: SocratesChapter | null): string | null {
  if (!doubt.subjectName) return null;
  const subject = titleCase(doubt.subjectName);
  return chapter && chapter.subjectId === doubt.subjectId ? `${subject} · Ch ${chapter.number}` : subject;
}

/** Plain text of a doubt for sharing. */
const shareText = (doubt: Doubt) =>
  [doubt.title, '', ...doubt.messages.map((m) => `${m.from === 'student' ? 'Me' : 'Socrates'}: ${m.text}`)].join('\n');

function ShareButton({ doubt }: { doubt: Doubt }) {
  const [done, setDone] = useState(false);
  const share = async () => {
    const text = shareText(doubt);
    try {
      if (typeof navigator.share === 'function') await navigator.share({ title: doubt.title, text });
      else {
        await navigator.clipboard.writeText(text);
        setDone(true);
        window.setTimeout(() => setDone(false), 2000);
      }
    } catch {
      // Cancelled or blocked: nothing to do.
    }
  };
  return (
    <button
      type="button"
      onClick={() => void share()}
      aria-label={done ? 'Copied' : 'Share this doubt'}
      title={done ? 'Copied' : 'Share'}
      className="border-spotlight-tile flex size-9 shrink-0 items-center justify-center rounded-[11px] border hover:bg-neutral-50"
    >
      {done ? (
        <span className="text-brand-700 text-[11px] font-semibold">✓</span>
      ) : (
        <Icon name="icon-share" size={16} />
      )}
    </button>
  );
}

function StudentMessage({ message }: { message: Pick<DoubtMessage, 'text' | 'images' | 'createdAt'> }) {
  return (
    <li className="flex flex-col items-end gap-2">
      {message.images.length > 0 && (
        <span className="flex flex-wrap justify-end gap-2">
          {message.images.map((src, i) => (
            <a
              key={src}
              href={src}
              target="_blank"
              rel="noreferrer"
              className="border-spotlight-tile bg-ask-thumb block size-[76px] overflow-hidden rounded-[14px] border"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- the student's own photo */}
              <img src={src} alt={`Your photo ${i + 1}`} className="size-full object-cover" />
            </a>
          ))}
        </span>
      )}
      {message.text && (
        <span className="bg-brand-700 text-on-brand max-w-[min(440px,85%)] rounded-[16px] rounded-br-[4px] p-3.5 text-[14px] leading-[22px] break-words whitespace-pre-wrap">
          {message.text}
        </span>
      )}
      {message.createdAt && <span className="text-ask-placeholder text-[12px]">{timeLabel(message.createdAt)}</span>}
    </li>
  );
}

function SocratesMessage({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex min-w-0 items-start gap-3.5">
      <span className="from-accent-300 to-accent-500 flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-linear-to-br">
        <Icon name="avatar-sparkle" size={17} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <span className="text-[13px] font-semibold text-neutral-900">Socrates</span>
        <div className="max-w-[min(720px,100%)] min-w-0 self-start rounded-[16px] rounded-bl-[4px] bg-neutral-50 p-3.5 text-[14px] leading-[22px] text-neutral-900">
          {children}
        </div>
      </div>
    </li>
  );
}

function Thinking() {
  return (
    <span role="status" className="text-spotlight-muted flex items-center gap-1.5 text-[13px]">
      <span className="sr-only">Socrates is thinking</span>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          aria-hidden
          className="bg-brand-700 size-1.5 animate-bounce rounded-full"
          style={{ animationDelay: `${i * 150}ms` }}
        />
      ))}
    </span>
  );
}

function Conversation({
  doubt,
  pending,
  onRetry,
}: {
  doubt: Doubt | null;
  pending: Pending | null;
  onRetry: () => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const count = (doubt?.messages.length ?? 0) + (pending ? 1 : 0);
  // Opens at, and follows, the newest message (again once MathJax has laid a reply out).
  useEffect(() => {
    const box = list.current;
    if (!box) return;
    const toBottom = () => {
      box.scrollTop = box.scrollHeight;
    };
    toBottom();
    const settle = window.setTimeout(toBottom, 700);
    return () => window.clearTimeout(settle);
  }, [count, pending?.error]);

  return (
    <div ref={list} className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 md:px-6" tabIndex={-1}>
      <ol
        aria-label="Your doubt with Socrates"
        aria-live="polite"
        className="m-0 flex min-h-full list-none flex-col justify-end gap-4 p-0 pb-2"
      >
        {doubt?.messages.map((message) =>
          message.from === 'student' ? (
            <StudentMessage key={message.id} message={message} />
          ) : (
            <SocratesMessage key={message.id}>
              <SocratesReplyText text={message.text} />
              {message.images.map((src) => (
                // eslint-disable-next-line @next/next/no-img-element -- Socrates' diagram
                <img
                  key={src}
                  src={src}
                  alt="Socrates' diagram"
                  className="mt-2 max-h-[320px] max-w-full rounded-[10px]"
                />
              ))}
            </SocratesMessage>
          ),
        )}
        {pending && (
          <>
            <StudentMessage
              message={{ text: pending.message.text, images: pending.message.previews, createdAt: null }}
            />
            {pending.error ? (
              <li
                role="alert"
                className="border-ask-error-line bg-danger-25 flex items-center gap-3 self-start rounded-[14px] border px-3.5 py-2.5"
              >
                <span className="text-ask-error-text text-[13px] font-semibold">{pending.error}</span>
                <button
                  type="button"
                  onClick={onRetry}
                  className="border-ask-error-line bg-surface text-ask-error-text flex h-8 items-center gap-1.5 rounded-[10px] border px-3 text-[12.5px] font-semibold"
                >
                  <Icon name="icon-retry" size={13} />
                  Try again
                </button>
              </li>
            ) : (
              <SocratesMessage>
                <Thinking />
              </SocratesMessage>
            )}
          </>
        )}
      </ol>
    </div>
  );
}

/** Starter cards (Figma 13.1): each fills the box (or opens the camera) for the chapter on the chip. */
function Starters({
  chapter,
  onFill,
  onPhoto,
}: {
  chapter: SocratesChapter | null;
  onFill: (text: string) => void;
  onPhoto: () => void;
}) {
  const topic = chapter?.title ?? null;
  const cards = [
    {
      title: 'Explain a concept',
      text: topic
        ? `Explain the main idea of ${topic} in simple words`
        : 'Explain a concept I find confusing, in simple words',
      icon: 'starter-concept',
      tile: 'bg-spotlight-track',
      act: (text: string) => onFill(text),
    },
    {
      title: 'Solve a numerical',
      text: 'A 2 kg block on a smooth floor is pushed with 10 N. Find its acceleration.',
      icon: 'starter-numerical',
      tile: 'bg-ask-tile-green',
      act: (text: string) => onFill(text),
    },
    {
      title: 'Snap a question',
      text: 'Take a photo of a question from your book or notes',
      icon: 'starter-snap',
      tile: 'bg-ask-tile-orange',
      act: () => onPhoto(),
    },
    {
      title: 'Quick revision',
      text: topic ? `Give me 5 key points of ${topic}` : 'Give me 5 key points of my current chapter',
      icon: 'starter-revision',
      tile: 'bg-spotlight-tile',
      act: (text: string) => onFill(text),
    },
  ];
  return (
    <ul aria-label="Ideas to start with" className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2">
      {cards.map((card) => (
        <li key={card.title} className="flex">
          <button
            type="button"
            onClick={() => card.act(card.text)}
            className="border-spotlight-tile bg-surface flex w-full items-start gap-3 rounded-[16px] border px-4 py-3.5 text-left transition-colors hover:bg-neutral-50"
          >
            <span className={cx('flex size-[34px] shrink-0 items-center justify-center rounded-[10px]', card.tile)}>
              <Icon name={card.icon} size={17} />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-[13.5px] font-semibold text-neutral-900">{card.title}</span>
              <span className="text-spotlight-muted text-[12.5px] leading-[18px]">{card.text}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Hero({ name }: { name: string | null }) {
  return (
    <div className="flex flex-col">
      <p className="font-caveat text-accent-400 m-0 flex h-[42px] w-fit rotate-3 items-center text-[28px] leading-none font-bold">
        hey {name ?? 'there'}!
      </p>
      <h1 className="relative m-0 w-fit text-[32px] leading-[40px] font-bold tracking-[-1.2px] text-neutral-900 md:text-[46px] md:leading-[52px]">
        What&apos;s the <span className="text-brand-700">doubt</span> today?
        {/* eslint-disable-next-line @next/next/no-img-element -- decorative underline */}
        <img
          src={`${ASK}/underline.svg`}
          alt=""
          aria-hidden
          width={145}
          height={12}
          className="absolute top-[40px] left-[163px] hidden md:top-[50px] md:left-[237px] md:block"
        />
      </h1>
      <p className="text-spotlight-muted m-0 mt-3 text-[15px] leading-6">
        Write it, snap it or say it. Socrates answers from your own books, step by step.
      </p>
    </div>
  );
}

export function AskSocratesScreen() {
  const exam = useExam();
  const router = useRouter();
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const user = useCurrentUser();
  const { classId, classPending } = usePickedClass();
  const chatId = Number(params.get('doubt')) || null;
  const composer = useRef<ComposerHandle>(null);
  const [drawer, setDrawer] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [startError, setStartError] = useState<string | null>(null);

  const home = useQuery({
    queryKey: [...socratesKey(exam), 'home', classId],
    queryFn: () => socratesApi.home(exam, classId),
    enabled: !classPending,
    staleTime: 60_000,
  });
  const doubtKey = [...socratesKey(exam), 'doubt', chatId] as const;
  const doubt = useQuery({
    queryKey: doubtKey,
    queryFn: () => socratesApi.doubt(exam, chatId!),
    enabled: !!chatId,
  });
  const doubts = useQuery({
    queryKey: [...socratesKey(exam), 'doubts'],
    queryFn: () => socratesApi.doubts(exam),
    enabled: drawer,
  });

  // Another doubt (or the home) drops what was waiting on the previous one.
  useEffect(() => {
    setPending((p) => (p && p.chatId !== chatId ? null : p));
    setStartError(null);
  }, [chatId]);

  const ask = useCallback(
    async (id: number, message: ComposerMessage) => {
      setPending({ chatId: id, message, error: null });
      try {
        await socratesApi.ask(exam, classId, id, {
          text: message.text,
          attachments: message.attachments,
          moduleId: message.moduleId,
        });
        await queryClient.invalidateQueries({ queryKey: [...socratesKey(exam), 'doubt', id] });
        setPending((p) => (p?.chatId === id ? null : p));
        void queryClient.invalidateQueries({ queryKey: [...socratesKey(exam), 'doubts'] });
        void queryClient.invalidateQueries({ queryKey: [...socratesKey(exam), 'home'] });
        void queryClient.invalidateQueries({ queryKey: socratesUsageKey(exam) });
      } catch (error) {
        setPending((p) =>
          p?.chatId === id
            ? { ...p, error: userMessage(error, "Socrates couldn't answer right now. Please try again.") }
            : p,
        );
      }
    },
    [classId, exam, queryClient],
  );

  const send = useCallback(
    async (message: ComposerMessage) => {
      setStartError(null);
      if (chatId) return ask(chatId, message);
      let id: number;
      try {
        id = await socratesApi.start(exam, classId, message.subjectId);
      } catch (error) {
        setStartError(userMessage(error, "Couldn't start your doubt. Please try again."));
        void queryClient.invalidateQueries({ queryKey: socratesUsageKey(exam) });
        composer.current?.restore(message);
        return;
      }
      // The new doubt is empty until Socrates answers: shown with the question waiting.
      queryClient.setQueryData([...socratesKey(exam), 'doubt', id], {
        chatId: id,
        title: message.text || 'Image question',
        subjectId: message.subjectId,
        subjectName: null,
        messages: [],
      } satisfies Doubt);
      setPending({ chatId: id, message, error: null });
      router.push(routes.askSocrates(exam.slug, id), { scroll: false });
      void ask(id, message);
    },
    [ask, chatId, classId, exam, queryClient, router],
  );

  const chapter = home.data?.chapter ?? null;
  const busy = !!pending && !pending.error;
  const firstName = user.data?.firstName?.trim() || null;
  const count = home.data ? home.data.doubtCount : null;

  const open = (id: number | null) => {
    setDrawer(false);
    router.push(routes.askSocrates(exam.slug, id), { scroll: false });
  };

  const startAlert = startError && (
    <p
      role="alert"
      className="border-ask-error-line bg-danger-25 text-ask-error-text m-0 rounded-[14px] border px-3.5 py-2.5 text-[13px] font-semibold"
    >
      {startError}
    </p>
  );
  const composerBox = (
    <>
      <Composer
        ref={composer}
        chapter={home.isPending ? null : chapter}
        busy={busy}
        onSend={(message) => void send(message)}
      />
      <SocratesUsageNote className="px-1 text-center" />
    </>
  );

  return (
    // Figma 12: the grey area fills the page beside the rail and under the header (24px around the card); on phones it
    // fills the screen between the header and the bottom tab bar. Wider than 1440px: kept inside the layout's centred
    // 1440px page box (exam-shell AppChrome), like every other Advantage page.
    <div className="relative -mx-4 -mt-4 flex h-[calc(100dvh-170px)] min-h-[480px] bg-neutral-50 p-3 md:fixed md:inset-0 md:top-[76px] md:right-[max(0px,calc((100vw-1440px)/2))] md:left-[max(120px,calc((100vw-1440px)/2+120px))] md:m-0 md:h-auto md:min-h-0 md:p-6">
      <div className="border-spotlight-tile bg-surface flex min-w-0 flex-1 flex-col overflow-hidden rounded-[24px] border">
        <div className="flex shrink-0 items-center gap-2.5 px-4 py-4 md:px-5">
          {chatId ? (
            <ConversationTitle doubt={doubt.data ?? null} chapter={chapter} loading={doubt.isPending} />
          ) : (
            <DoubtsButton count={count} onClick={() => setDrawer(true)} />
          )}
          <span className="min-w-0 flex-1" />
          {chatId && doubt.data && doubt.data.messages.length > 0 && <ShareButton doubt={doubt.data} />}
          {chatId && (
            <span className="hidden sm:flex">
              <DoubtsButton count={count} onClick={() => setDrawer(true)} />
            </span>
          )}
          <NewDoubtButton onClick={() => open(null)} />
        </div>

        {chatId ? (
          <>
            {doubt.isError && !pending ? (
              <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                <p className="m-0 text-[16px] font-semibold text-neutral-900">Couldn&apos;t open this doubt</p>
                <p className="text-spotlight-text m-0 text-[14px]">{userMessage(doubt.error, 'Please try again.')}</p>
                <button
                  type="button"
                  onClick={() => void doubt.refetch()}
                  className="bg-brand-700 text-on-brand h-10 rounded-[12px] px-5 text-[13px] font-semibold"
                >
                  Try again
                </button>
              </div>
            ) : doubt.isPending && !pending ? (
              <div aria-label="Loading your doubt" className="flex flex-1 flex-col justify-end gap-4 px-6 pb-4">
                <Skeleton className="h-[60px] w-[360px] max-w-[70%] self-end rounded-[16px]" />
                <Skeleton className="h-[180px] w-[550px] max-w-[85%] rounded-[16px]" />
              </div>
            ) : (
              <Conversation
                doubt={doubt.data ?? null}
                pending={pending?.chatId === chatId ? pending : null}
                onRetry={() => pending && void ask(pending.chatId, pending.message)}
              />
            )}
            {/* Figma 12.10: the question box under the conversation (24px around, 20px above). */}
            <div className="flex shrink-0 flex-col gap-3 px-4 pt-3 pb-4 md:px-6 md:pt-5 md:pb-6">
              {startAlert}
              {composerBox}
            </div>
          </>
        ) : (
          // Figma 12.1: the first view is space on top, then the greeting, heading and question box at the bottom of the
          // card; the starter cards come below it, on scroll. A card too short for the greeting and box scrolls from
          // the top, so nothing is cut off.
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="flex min-h-full flex-col px-4 pt-1 pb-6 md:pt-1 md:pr-10 md:pb-8 md:pl-14">
              <div className="mt-auto flex flex-col">
                <Hero name={firstName} />
                <div className="mt-7 flex flex-col gap-6">
                  {startAlert}
                  {composerBox}
                </div>
              </div>
            </div>
            <div className="px-4 pb-6 md:pr-10 md:pb-[50px] md:pl-14">
              <Starters
                chapter={chapter}
                onFill={(text) => composer.current?.fill(text)}
                onPhoto={() => composer.current?.pickPhoto()}
              />
            </div>
          </div>
        )}
      </div>

      <DoubtsDrawer
        open={drawer}
        doubts={doubts.data ?? []}
        loading={doubts.isPending}
        error={doubts.isError ? doubts.error : null}
        subjects={home.data?.subjects ?? []}
        activeId={chatId}
        onRetry={() => void doubts.refetch()}
        onSelect={(id) => open(id)}
        onClose={() => setDrawer(false)}
      />
    </div>
  );
}

function ConversationTitle({
  doubt,
  chapter,
  loading,
}: {
  doubt: Doubt | null;
  chapter: SocratesChapter | null;
  loading: boolean;
}) {
  if (loading && !doubt) return <Skeleton className="h-6 w-[220px] rounded-[8px]" />;
  if (!doubt) return null;
  const chip = chipLabel(doubt, chapter);
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <h1 className="m-0 truncate text-[16px] font-semibold text-neutral-900">{doubt.title}</h1>
      {chip && (
        <span className="bg-spotlight-track text-brand-700 shrink-0 rounded-[8px] px-[9px] py-[3px] text-[11.5px] font-semibold">
          {chip}
        </span>
      )}
    </div>
  );
}
