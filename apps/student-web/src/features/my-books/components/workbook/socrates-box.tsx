'use client';

import { cx, Dialog, DialogContent, DialogTitle } from '@prepzy/design-system';
import { ChevronUp } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fileSize,
  MAX_PHOTO_BYTES,
  PdfError,
  pdfToImages,
  socratesApi,
  SocratesUsageNote,
} from '@/features/advantage-socrates/ui';
import { Avatar, SOCRATES_IMAGE, toChatHtml, TypingDots } from '@/features/assistant/ui';
import { RichText } from '@/features/exam-engine/ui';
import { useExam } from '@/shared/hooks/use-exam';
import { userMessage } from '@/shared/lib/errors';
import type { SocratesMessage, SocratesTurn } from '../../workbook-api';
import { bottomSheet, MaskIcon, SheetGrip } from '../kit';
import { SOCRATES_SYMBOL_SUBJECTS, SOCRATES_SYMBOLS, type SocratesSymbolSubject } from './answer-symbols';
import { SheetClose, WB } from './parts';

// Prepzy Advantage · Workbook "Solve with AI" (Figma 07.2, M · 07.2): the chat with Socrates (the doubt solver agent)
// about a question, above "Ask for a hint or a concept…" — the box with attach (photo, camera, PDF), fx (symbols) and
// Send (no mic: user decision 2026-12-02). Pictures go through Ask Socrates' upload (stored and read) as soon as they're picked. The messages have
// a fixed maximum height and scroll inside the box; nothing in a reply runs out of it.

const MAX_LENGTH = 1_000;
/** Figma M · 07.2 attach menu: "Upload a PDF · Up to 10 MB". */
const MAX_PDF_BYTES = 10 * 1024 * 1024;

/**
 * Socrates sometimes sends its LaTeX with every backslash doubled ("\\(F=ma\\)", "\\pi"): MathJax reads "\\" as an
 * escaped backslash and prints the formula as raw text. A reply with doubled maths delimiters gets them undone.
 */
export const undoubleLatex = (text: string): string => (/\\\\[([]/.test(text) ? text.replace(/\\\\/g, '\\') : text);

type Upload =
  | { status: 'uploading'; kind: 'photo' | 'pdf'; file: File; preview: string | null; percent: number; label: string }
  | {
      status: 'ready';
      kind: 'photo' | 'pdf';
      file: File;
      preview: string | null;
      pages: number;
      attachments: SocratesMessage['attachments'];
    }
  | {
      status: 'failed';
      kind: 'photo' | 'pdf';
      file: File | null;
      preview: string | null;
      title: string;
      message: string;
    };

const Icon = ({ name, size }: { name: string; size: number }) => (
  // eslint-disable-next-line @next/next/no-img-element -- static icon
  <img src={`${WB}/${name}.svg`} alt="" aria-hidden width={size} height={size} className="shrink-0" />
);

/** The picked photo or PDF above the box (Figma M · 07.2 Image Uploading / Uploaded, PDF Uploaded, Upload failed). */
function AttachmentCard({ upload, onRemove, onRetry }: { upload: Upload; onRemove: () => void; onRetry: () => void }) {
  if (upload.status === 'failed') {
    return (
      <div
        role="alert"
        className="border-ask-error-line bg-danger-50 flex w-full items-center gap-2.5 rounded-[12px] border py-2 pr-2.5 pl-2"
      >
        <span className="border-ask-error-line bg-danger-50 text-danger-600 flex size-10 shrink-0 items-center justify-center rounded-[8px] border text-[12px] font-semibold">
          !
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[12px] leading-4 font-semibold text-neutral-900">{upload.title}</span>
          <span className="text-danger-600 text-[10px] leading-[14px]">{upload.message}</span>
        </span>
        <button type="button" onClick={onRetry} className="text-brand-700 shrink-0 text-[12px] font-semibold">
          Try again
        </button>
      </div>
    );
  }
  const detail =
    upload.status === 'uploading'
      ? upload.label
      : upload.kind === 'pdf'
        ? `${upload.pages} page${upload.pages === 1 ? '' : 's'} · ${fileSize(upload.file.size)}`
        : 'Photo added · Socrates will read it';
  return (
    <div className="border-spotlight-tile bg-surface flex w-full items-center gap-2.5 rounded-[12px] border py-2 pr-2.5 pl-2">
      {upload.kind === 'pdf' ? (
        <span className="border-ask-error-line bg-danger-50 text-danger-600 flex size-10 shrink-0 items-center justify-center rounded-[8px] border text-[10px] font-medium">
          PDF
        </span>
      ) : (
        <span className="bg-spotlight-tile flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[8px]">
          <Icon name="ask-photo" size={18} />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[12px] leading-4 font-semibold text-neutral-900">{upload.file.name}</span>
        <span
          className={cx(
            'text-[10px] leading-[14px]',
            upload.status === 'ready' && upload.kind === 'photo' ? 'text-success-600' : 'text-spotlight-caption',
          )}
        >
          {detail}
        </span>
        {upload.status === 'uploading' && (
          <span
            role="progressbar"
            aria-valuenow={upload.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Upload progress"
            className="bg-spotlight-tile block h-1 w-full max-w-[200px] overflow-hidden rounded-[4px]"
          >
            <span
              className="bg-brand-700 block h-full rounded-[4px] transition-[width]"
              style={{ width: `${upload.percent}%` }}
            />
          </span>
        )}
      </span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${upload.file.name}`}
        className="flex size-7 shrink-0 items-center justify-center rounded-[8px]"
      >
        <Icon name="ask-remove" size={14} />
      </button>
    </div>
  );
}

const panelCard =
  'border-spotlight-tile bg-surface w-full rounded-[16px] border shadow-[0_14px_15px_rgba(61,51,140,0.22)]';

/** Figma M · 07.2 Attachment: Upload a Photo, Take a photo, Upload a PDF. */
function AttachMenu({ onPick }: { onPick: (source: 'photo' | 'camera' | 'pdf') => void }) {
  const items = [
    { source: 'photo' as const, icon: 'ask-photo', title: 'Upload a Photo', hint: 'From gallery · JPG, PNG' },
    { source: 'camera' as const, icon: 'ask-camera', title: 'Take a photo', hint: 'Snap your notebook page' },
    { source: 'pdf' as const, icon: 'ask-pdf', title: 'Upload a PDF', hint: 'Up to 10 MB' },
  ];
  return (
    <div role="menu" aria-label="Attach" className={cx(panelCard, 'flex flex-col p-1.5')}>
      {items.map((item) => (
        <button
          key={item.source}
          type="button"
          role="menuitem"
          onClick={() => onPick(item.source)}
          className="flex w-full items-center gap-3 rounded-[12px] p-2 text-left hover:bg-neutral-50"
        >
          <span className="border-spotlight-tile flex size-9 shrink-0 items-center justify-center rounded-[10px] border bg-neutral-50">
            <Icon name={item.icon} size={18} />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-[14px] leading-5 font-semibold text-neutral-900">{item.title}</span>
            <span className="text-spotlight-caption text-[10px] leading-[14px]">{item.hint}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

/** Figma M · 07.2 Symbols Maths / Physics / Chemistry: tap a symbol to add it to the question. */
function SymbolsPanel({ onInsert }: { onInsert: (text: string) => void }) {
  const [subject, setSubject] = useState<SocratesSymbolSubject>('Maths');
  return (
    <div className={cx(panelCard, 'flex flex-col gap-2.5 px-3 py-2.5')}>
      <div role="tablist" aria-label="Symbols" className="flex gap-1.5">
        {SOCRATES_SYMBOL_SUBJECTS.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={subject === name}
            onClick={() => setSubject(name)}
            className={cx(
              'flex h-8 items-center rounded-full border px-3.5 text-[12px] leading-4 font-semibold',
              subject === name
                ? 'border-brand-700 bg-brand-700 text-on-brand'
                : 'border-spotlight-tile bg-surface text-spotlight-muted',
            )}
          >
            {name}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        aria-label={`${subject} symbols`}
        className="grid max-h-[186px] [scrollbar-width:thin] grid-cols-6 gap-1.5 overflow-y-auto pr-1"
      >
        {SOCRATES_SYMBOLS[subject].map((symbol) => (
          <button
            key={symbol.label}
            type="button"
            onClick={() => onInsert(symbol.insert)}
            aria-label={`Add ${symbol.label}`}
            className={cx(
              'border-spotlight-tile bg-surface flex h-10 min-w-0 items-center justify-center rounded-[10px] border font-serif leading-5 text-neutral-900 hover:bg-neutral-50',
              symbol.label.length > 3 ? 'text-[12px]' : 'text-[14px]',
            )}
          >
            {symbol.label}
          </button>
        ))}
      </div>
      <p className="text-spotlight-caption m-0 text-[10px] leading-[14px]">
        Tap a symbol to add it to your question. Scroll for more.
      </p>
    </div>
  );
}

/**
 * "Ask for a hint or a concept…" (Figma 07.2 / M · 07.2 Input): the words, a photo or PDF and symbols. Sending
 * clears the box; a failed reply shows in the chat with Try again.
 */
export function SocratesInput({ busy, onSend }: { busy: boolean; onSend: (message: SocratesMessage) => void }) {
  const exam = useExam();
  const [text, setText] = useState('');
  const [upload, setUpload] = useState<Upload | null>(null);
  const [panel, setPanel] = useState<'attach' | 'symbols' | null>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const pdfInput = useRef<HTMLInputElement>(null);
  const uploadAbort = useRef<AbortController | null>(null);
  // Clicking or scrolling anything but the symbols panel (the page, the chat, the sheet) closes it. Its fx button
  // toggles it itself.
  const symbolsBox = useRef<HTMLDivElement>(null);
  const symbolsButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (panel !== 'symbols') return;
    const outside = (target: EventTarget | null) =>
      !symbolsBox.current?.contains(target as Node) && !symbolsButton.current?.contains(target as Node);
    const close = (event: Event) => outside(event.target) && setPanel(null);
    document.addEventListener('pointerdown', close, true);
    document.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('pointerdown', close, true);
      document.removeEventListener('scroll', close, true);
    };
  }, [panel]);
  useEffect(() => () => uploadAbort.current?.abort(), []);

  const ready = upload?.status === 'ready' ? upload : null;
  const canSend = !busy && upload?.status !== 'uploading' && (!!text.trim() || !!ready);

  const send = () => {
    if (!canSend) return;
    onSend({
      text: text.trim(),
      attachments: ready?.attachments ?? [],
      previews: ready?.kind === 'photo' && ready.preview ? [ready.preview] : [],
    });
    setText('');
    setUpload(null);
    setPanel(null);
  };

  const uploadPhoto = useCallback(
    async (file: File, preview: string | null) => {
      uploadAbort.current?.abort();
      const abort = new AbortController();
      uploadAbort.current = abort;
      setUpload({ status: 'uploading', kind: 'photo', file, preview, percent: 0, label: 'Uploading · 0%' });
      try {
        const attachment = await socratesApi.upload(
          exam,
          file,
          file.name,
          (percent) =>
            setUpload((u) =>
              u?.status === 'uploading' && u.file === file ? { ...u, percent, label: `Uploading · ${percent}%` } : u,
            ),
          abort.signal,
        );
        setUpload((u) =>
          u?.file === file ? { status: 'ready', kind: 'photo', file, preview, pages: 1, attachments: [attachment] } : u,
        );
      } catch (error) {
        if (abort.signal.aborted) return;
        setUpload({
          status: 'failed',
          kind: 'photo',
          file,
          preview,
          title: "Couldn't add this photo",
          message: userMessage(error, 'Please try again.'),
        });
      }
    },
    [exam],
  );

  const uploadPdf = useCallback(
    async (file: File) => {
      uploadAbort.current?.abort();
      const abort = new AbortController();
      uploadAbort.current = abort;
      setUpload({ status: 'uploading', kind: 'pdf', file, preview: null, percent: 0, label: 'Reading pages…' });
      try {
        const { pageCount, pages } = await pdfToImages(file);
        if (abort.signal.aborted) return;
        if (!pages.length) throw new PdfError('This PDF has no pages.');
        const attachments: SocratesMessage['attachments'] = [];
        for (const [i, page] of pages.entries()) {
          attachments.push(
            await socratesApi.upload(
              exam,
              page,
              `${file.name.replace(/\.pdf$/i, '')}-page-${i + 1}.jpg`,
              (percent) => {
                const overall = Math.round(((i + percent / 100) / pages.length) * 100);
                setUpload((u) =>
                  u?.status === 'uploading' && u.file === file
                    ? { ...u, percent: overall, label: `Uploading · ${overall}%` }
                    : u,
                );
              },
              abort.signal,
            ),
          );
        }
        setUpload((u) =>
          u?.file === file ? { status: 'ready', kind: 'pdf', file, preview: null, pages: pageCount, attachments } : u,
        );
      } catch (error) {
        if (abort.signal.aborted) return;
        setUpload({
          status: 'failed',
          kind: 'pdf',
          file,
          preview: null,
          title: "Couldn't add this PDF",
          message: error instanceof PdfError ? error.message : userMessage(error, 'Please try again.'),
        });
      }
    },
    [exam],
  );

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      if (file.size > MAX_PDF_BYTES) {
        setUpload({
          status: 'failed',
          kind: 'pdf',
          file: null,
          preview: null,
          title: "Couldn't add this PDF",
          message: "It's over 10 MB. Try a smaller file.",
        });
        return;
      }
      void uploadPdf(file);
      return;
    }
    if (!file.type.startsWith('image/')) {
      setUpload({
        status: 'failed',
        kind: 'photo',
        file: null,
        preview: null,
        title: "Couldn't add this file",
        message: 'Choose a photo (JPG or PNG) or a PDF.',
      });
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setUpload({
        status: 'failed',
        kind: 'photo',
        file: null,
        preview: null,
        title: "Couldn't add this photo",
        message: "It's over 10 MB. Try a smaller photo or crop it.",
      });
      return;
    }
    void uploadPhoto(file, URL.createObjectURL(file));
  };

  const retry = () => {
    if (upload?.status !== 'failed') return;
    if (!upload.file) {
      (upload.kind === 'pdf' ? pdfInput : photoInput).current?.click();
      return;
    }
    if (upload.kind === 'pdf') void uploadPdf(upload.file);
    else void uploadPhoto(upload.file, upload.preview);
  };

  /** Adds a symbol where the cursor is and closes the symbols panel: back to typing. */
  const insert = (symbol: string) => {
    setPanel(null);
    const box = textarea.current;
    const start = box?.selectionStart ?? text.length;
    const end = box?.selectionEnd ?? text.length;
    const next = (text.slice(0, start) + symbol + text.slice(end)).slice(0, MAX_LENGTH);
    setText(next);
    window.requestAnimationFrame(() => {
      if (!box) return;
      box.focus();
      const at = Math.min(next.length, start + symbol.length);
      box.setSelectionRange(at, at);
    });
  };

  // The box grows with the question (up to a point, then scrolls).
  useEffect(() => {
    const box = textarea.current;
    if (!box) return;
    box.style.height = 'auto';
    box.style.height = `${Math.min(120, Math.max(20, box.scrollHeight))}px`;
  }, [text]);

  /** A tool button: grey, blue while its panel is open (no hover colour then, so it keeps its look). */
  const tool = (on: boolean) =>
    cx(
      'flex size-7 shrink-0 items-center justify-center rounded-[8px] transition-colors disabled:opacity-40',
      on ? 'bg-info-50 text-info-400' : 'text-spotlight-muted hover:bg-neutral-50',
    );

  return (
    <div className="flex w-full flex-col gap-3">
      {panel === 'attach' && (
        <AttachMenu
          onPick={(source) => {
            setPanel(null);
            (source === 'pdf' ? pdfInput : source === 'camera' ? cameraInput : photoInput).current?.click();
          }}
        />
      )}
      {panel === 'symbols' && (
        <div ref={symbolsBox}>
          <SymbolsPanel onInsert={insert} />
        </div>
      )}
      {upload && (
        <AttachmentCard
          upload={upload}
          onRemove={() => {
            uploadAbort.current?.abort();
            setUpload(null);
          }}
          onRetry={retry}
        />
      )}
      <div
        className={cx(
          'bg-surface flex w-full flex-col gap-2.5 rounded-[16px] border pt-3 pr-2.5 pb-2 pl-3.5',
          panel || text ? 'border-brand-175' : 'border-spotlight-track',
        )}
      >
        <textarea
          ref={textarea}
          value={text}
          rows={1}
          onChange={(event) => setText(event.target.value.slice(0, MAX_LENGTH))}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              send();
            }
          }}
          onPaste={(event) => {
            const file = Array.from(event.clipboardData.files).find((f) => f.type.startsWith('image/'));
            if (file) {
              event.preventDefault();
              pick(file);
            }
          }}
          placeholder="Ask for a hint or a concept…"
          aria-label="Ask Socrates for a hint or a concept"
          className="placeholder:text-spotlight-caption max-h-[120px] min-h-5 w-full resize-none border-0 bg-transparent p-0 text-[14px] leading-5 text-neutral-900 outline-none"
        />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPanel(panel === 'attach' ? null : 'attach')}
            disabled={upload?.status === 'uploading'}
            aria-label="Attach a photo or PDF"
            aria-expanded={panel === 'attach'}
            className={tool(panel === 'attach')}
          >
            <MaskIcon src={`${WB}/ask-attach.svg`} size={18} />
          </button>
          <button
            type="button"
            ref={symbolsButton}
            onClick={() => setPanel(panel === 'symbols' ? null : 'symbols')}
            aria-label="Symbols"
            aria-expanded={panel === 'symbols'}
            className={cx(tool(panel === 'symbols'), 'text-[14px] leading-5 font-medium')}
          >
            fx
          </button>
          <span className="flex-1" />
          <button
            type="button"
            onClick={send}
            disabled={!canSend}
            aria-label="Send to Socrates"
            className={cx(
              'flex size-9 shrink-0 items-center justify-center rounded-[10px] transition-colors',
              canSend ? 'bg-brand-700' : 'bg-neutral-50',
            )}
          >
            <Icon name={canSend ? 'ask-send-on' : 'ask-send-off'} size={16} />
          </button>
        </div>
      </div>
      <input
        ref={photoInput}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/*"
        hidden
        onChange={(event) => {
          pick(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(event) => {
          pick(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <input
        ref={pdfInput}
        type="file"
        accept="application/pdf"
        hidden
        onChange={(event) => {
          pick(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
    </div>
  );
}

/**
 * The conversation with Socrates about a question, in the chat box above the input. It has a fixed maximum height and
 * scrolls inside the box (scroll up for past messages); it opens at, and follows, the newest message. `pending`: the
 * message waiting for its reply; `failed`: one whose reply didn't come (Figma M · 07.2 reply failed), with Try again.
 */
export function SocratesThread({
  number,
  turns,
  pending,
  failed = null,
  className = 'max-h-[380px]',
}: {
  number: number;
  turns: SocratesTurn[];
  pending: SocratesTurn | null;
  failed?: SocratesFailure | null;
  /** Its height: a fixed maximum in the mode card, the sheet's free space on phones. */
  className?: string;
}) {
  const list = useRef<HTMLOListElement>(null);
  // The box (not the page) scrolls to the newest message — and again once MathJax has laid a reply out.
  useEffect(() => {
    const box = list.current;
    if (!box) return;
    const toBottom = () => {
      box.scrollTop = box.scrollHeight;
    };
    toBottom();
    const settle = window.setTimeout(toBottom, 600);
    return () => window.clearTimeout(settle);
  }, [turns.length, pending, failed]);

  const waiting = pending ?? failed?.turn ?? null;
  if (!turns.length && !waiting) return null;
  const shown = waiting ? [...turns, waiting] : turns;
  return (
    <ol
      ref={list}
      aria-label={`Your chat with Socrates about question ${number}`}
      aria-live="polite"
      tabIndex={0}
      className={`m-0 flex list-none flex-col gap-2.5 overflow-x-hidden overflow-y-auto p-0 pr-1 ${className}`}
    >
      {shown.map((turn, i) => (
        <Bubble key={i} turn={turn} />
      ))}
      {pending && (
        <li className="flex items-start gap-2">
          <Avatar src={SOCRATES_IMAGE} size={24} alt="Socrates" />
          <span className="rounded-[12px] bg-neutral-50 px-3 py-2">
            <TypingDots label="Socrates is thinking" />
          </span>
        </li>
      )}
      {!pending && failed && (
        <li role="alert" className="flex items-start gap-2">
          <Avatar src={SOCRATES_IMAGE} size={24} alt="Socrates" />
          <span className="bg-danger-50 flex max-w-[85%] flex-col gap-1 rounded-[12px] rounded-tl-[4px] px-3 py-2">
            <span className="text-danger-600 text-[12px] leading-4 font-semibold">Socrates</span>
            <span className="text-[13px] leading-5 text-neutral-900">
              {failed.message ?? "Couldn't load a reply. Check your connection and try again."}
            </span>
            {failed.onRetry && (
              <button
                type="button"
                onClick={failed.onRetry}
                className="text-brand-700 w-fit text-[12px] leading-4 font-semibold"
              >
                Try again
              </button>
            )}
          </span>
        </li>
      )}
    </ol>
  );
}

/**
 * A message whose reply didn't come: the reason (`message`, default "Couldn't load a reply…") and Try again, or no
 * Try again (`onRetry` null) when retrying can't help — e.g. the day's Socrates limit is used up.
 */
export interface SocratesFailure {
  turn: SocratesTurn;
  onRetry: (() => void) | null;
  message?: string;
}

/** Display formulas wider than their bubble get a smaller font so they fit (MathJax can't wrap them). */
function useFitFormulas(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const fit = () => {
      element.querySelectorAll<HTMLElement>('mjx-container[display="true"]').forEach((formula) => {
        formula.style.fontSize = '';
        const ratio = formula.scrollWidth / Math.max(1, formula.clientWidth);
        if (ratio > 1.01) formula.style.fontSize = `${Math.max(60, Math.floor(100 / ratio))}%`;
      });
    };
    fit();
    // MathJax typesets after mounting, and the bubble's width follows the window.
    const mutations = typeof MutationObserver === 'undefined' ? null : new MutationObserver(fit);
    mutations?.observe(element, { childList: true, subtree: true });
    const resizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    resizes?.observe(element);
    return () => {
      mutations?.disconnect();
      resizes?.disconnect();
    };
  }, [root]);
}

/**
 * A boxed sentence ("\[\boxed{\text{…}}\]") is one unbreakable line in MathJax and runs out of the box: it becomes a
 * boxed paragraph that wraps instead. Boxed maths stays a formula.
 */
const BOXED_TEXT = /(?:\\\[|\\\(|\$\$)\s*\\boxed\{\\text\{([^{}]*)\}\}\s*(?:\\\]|\\\)|\$\$)/g;
const boxedTextToHtml = (html: string): string =>
  html.replace(
    BOXED_TEXT,
    (_match, text: string) =>
      `<span class="border-brand-700 my-1 inline-block rounded-[6px] border px-2 py-1 font-semibold">${text.trim()}</span>`,
  );

function Bubble({ turn }: { turn: SocratesTurn }) {
  const bubble = useRef<HTMLDivElement>(null);
  useFitFormulas(bubble);
  if (turn.from === 'student') {
    return (
      <li className="flex flex-col items-end gap-1.5">
        {!!turn.images?.length && (
          <span className="flex max-w-[85%] flex-wrap justify-end gap-1.5">
            {turn.images.map((src) => (
              // eslint-disable-next-line @next/next/no-img-element -- the student's uploaded picture
              <img
                key={src}
                src={src}
                alt="Your picture"
                className="border-spotlight-tile size-16 rounded-[10px] border object-cover"
              />
            ))}
          </span>
        )}
        {turn.text && (
          <span className="bg-brand-700 text-on-brand max-w-[85%] rounded-[12px] rounded-br-[4px] px-3 py-2 text-[13px] leading-5 break-words whitespace-pre-wrap">
            {turn.text}
          </span>
        )}
      </li>
    );
  }
  return (
    <li className="flex min-w-0 items-start gap-2">
      <Avatar src={SOCRATES_IMAGE} size={24} alt="Socrates" />
      {/* The bubble is this wrapper (MathJax wraps the text in its own element). Everything stays inside it: text wraps,
          a boxed sentence wraps, a wide formula shrinks to fit (down to 60%) and only beyond that scrolls on its own. */}
      <div
        ref={bubble}
        className="min-w-0 flex-1 overflow-hidden rounded-[12px] rounded-tl-[4px] bg-neutral-50 px-3 py-2"
      >
        <RichText
          html={boxedTextToHtml(toChatHtml(undoubleLatex(turn.text)))}
          className="text-spotlight-body text-[13px] leading-5 break-words [&_mjx-container]:max-w-full [&_mjx-container[display=true]]:overflow-x-auto [&_mjx-container[display=true]]:overflow-y-hidden [&_mjx-container[display=true]]:py-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1 [&_ul]:list-disc [&_ul]:pl-5"
        />
      </div>
    </li>
  );
}

/**
 * A Socrates reply as rich text (markdown, LaTeX through MathJax), kept inside its box: doubled LaTeX undone, boxed
 * sentences wrap, wide display formulas shrink to fit (down to 60%) and only beyond that scroll on their own. Also used
 * by Ask Socrates.
 */
export function SocratesReplyText({ text, className }: { text: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useFitFormulas(box);
  return (
    <div ref={box} className="min-w-0 overflow-hidden">
      <RichText
        html={boxedTextToHtml(toChatHtml(undoubleLatex(text)))}
        className={`break-words [&_mjx-container]:max-w-full [&_mjx-container[display=true]]:overflow-x-auto [&_mjx-container[display=true]]:overflow-y-hidden [&_mjx-container[display=true]]:py-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1 [&_ul]:list-disc [&_ul]:pl-5 ${className ?? ''}`}
      />
    </div>
  );
}

/** Phones, Solve with AI (Figma M · 07.2): "Ask Socrates about Question N", opening the chat sheet. */
export function AskBar({ number, onOpen }: { number: number; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="border-spotlight-tile bg-surface flex w-full items-center gap-3 rounded-[16px] border p-3 text-left shadow-[0_10px_20px_-12px_rgba(61,52,139,0.45)]"
    >
      <span className="bg-brand-700 text-on-brand flex size-10 shrink-0 items-center justify-center rounded-[12px]">
        <MaskIcon src={`${WB}/mode-ai.svg`} size={18} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[14.5px] leading-5 font-semibold text-neutral-900">
          Ask Socrates about Question {number}
        </span>
        <span className="text-spotlight-muted text-[12.5px]">Hints for this question</span>
      </span>
      <span className="bg-spotlight-tile text-brand-700 flex h-9 shrink-0 items-center gap-1 rounded-[10px] px-3 text-[13px] font-semibold">
        Open
        <ChevronUp aria-hidden className="size-4" />
      </span>
    </button>
  );
}

const STARTERS = ['Give me a hint', 'Explain the concept', 'Check my answer'];

const plainText = (html: string) =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Phones, Solve with AI (Figma M · 07.2): the chat with Socrates about a question, in a bottom sheet. */
export function SocratesSheet({
  open,
  onOpenChange,
  number,
  questionHtml,
  turns,
  pending,
  failed,
  busy,
  onSend,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  number: number;
  questionHtml: string;
  turns: SocratesTurn[];
  pending: SocratesTurn | null;
  failed: SocratesFailure | null;
  busy: boolean;
  onSend: (message: SocratesMessage) => void;
}) {
  const empty = !turns.length && !pending && !failed;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className={cx(bottomSheet, 'h-[88dvh]')}>
        <SheetGrip />
        <div className="flex shrink-0 items-center gap-3 px-4 pt-2 pb-3">
          <span className="bg-brand-700 text-on-brand flex size-10 shrink-0 items-center justify-center rounded-[12px]">
            <MaskIcon src={`${WB}/mode-ai.svg`} size={18} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <DialogTitle className="m-0 text-[19px] leading-6 font-semibold text-neutral-900">Socrates</DialogTitle>
            <p className="text-spotlight-muted m-0 text-[12.5px]">Question {number} · Solve with AI</p>
          </div>
          <SheetClose onClick={() => onOpenChange(false)} />
        </div>
        <div className="border-spotlight-tile mx-4 flex shrink-0 items-start gap-2.5 rounded-[12px] border bg-neutral-50 px-3 py-2.5">
          <MaskIcon src="/illustrations/prepzy-advantage/icon-notes.svg" size={16} className="text-brand-700 mt-0.5" />
          <div className="flex min-w-0 flex-col">
            <span className="text-brand-700 text-[12.5px] font-semibold">About Question {number}</span>
            <span className="text-spotlight-body line-clamp-2 text-[12.5px] leading-[18px]">
              {plainText(questionHtml)}
            </span>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col px-4 pt-4">
          {empty ? (
            <div className="flex flex-1 flex-col items-center gap-2 pt-6 text-center">
              <p className="m-0 text-[16px] font-semibold text-neutral-900">Ask anything about Question {number}</p>
              <p className="text-spotlight-caption m-0 max-w-[300px] text-[12.5px] leading-[18px]">
                Socrates can give a hint, explain a concept or check your working.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-3">
                {STARTERS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    disabled={busy}
                    onClick={() => onSend({ text: starter, attachments: [], previews: [] })}
                    className="border-spotlight-tile text-brand-700 bg-surface rounded-full border px-3.5 py-2 text-[13px] font-semibold disabled:opacity-60"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <SocratesThread
              number={number}
              turns={turns}
              pending={pending}
              failed={failed}
              className="min-h-0 flex-1"
            />
          )}
        </div>
        <div className="flex max-h-[70%] shrink-0 flex-col gap-2 overflow-y-auto px-4 pt-3 pb-4">
          <SocratesInput busy={busy} onSend={onSend} />
          <SocratesUsageNote className="text-center" />
        </div>
      </DialogContent>
    </Dialog>
  );
}
