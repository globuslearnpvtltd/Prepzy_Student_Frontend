'use client';

import { cx } from '@prepzy/design-system';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { useVoiceAnswer } from '@/features/exam-engine';
import { useExam } from '@/shared/hooks/use-exam';
import { userMessage } from '@/shared/lib/errors';
import { fileSize, MAX_PDF_PAGES, MAX_PHOTO_BYTES, socratesApi, type Attachment, type SocratesChapter } from '../api';
import { PdfError, pdfToImages } from '../pdf';

// Prepzy Advantage · Ask Socrates question box (Figma 13.1 / 13.3–13.9): the doubt, one photo or PDF, the chapter chip,
// the mic and Send. A photo is uploaded (and read) as soon as it's picked, with progress; a PDF's pages are drawn as
// pictures and uploaded the same way.

export const ASK = '/illustrations/prepzy-advantage/socrates';
const MAX_TEXT = 4_000;
/** PDFs bigger than this aren't opened in the browser. */
const MAX_PDF_BYTES = 25 * 1024 * 1024;
/** Waveform bar heights (Figma 13.7), animated while recording. */
const WAVE = [11, 20, 29, 16, 34, 22, 13, 25, 32, 18, 9, 23, 31, 14, 27, 20, 11, 22, 32, 16, 25, 13, 20, 29, 14, 7, 5];

type Upload =
  | { status: 'uploading'; kind: 'photo' | 'pdf'; file: File; preview: string | null; percent: number; label: string }
  | {
      status: 'ready';
      kind: 'photo' | 'pdf';
      file: File;
      preview: string | null;
      pages: number;
      attachments: Attachment[];
    }
  | {
      status: 'failed';
      kind: 'photo' | 'pdf';
      file: File | null;
      preview: string | null;
      title: string;
      message: string;
      repick: boolean;
    };

export interface ComposerMessage {
  text: string;
  attachments: Attachment[];
  /** Local previews of the pictures, shown in the chat until it reloads. */
  previews: string[];
  moduleId: number | null;
  subjectId: number | null;
}

export interface ComposerHandle {
  fill: (text: string) => void;
  pickPhoto: () => void;
  /** Puts a message that couldn't be sent back in the box. */
  restore: (message: ComposerMessage) => void;
}

const Icon = ({ name, size }: { name: string; size: number }) => (
  // eslint-disable-next-line @next/next/no-img-element -- static icon
  <img src={`${ASK}/${name}.svg`} alt="" aria-hidden width={size} height={size} className="shrink-0" />
);

const toolButton =
  'border-spotlight-tile bg-surface text-spotlight-text flex h-[34px] shrink-0 items-center gap-1.5 rounded-[11px] border px-3 text-[12.5px] font-medium transition-colors hover:bg-neutral-50 disabled:opacity-50';

function Thumbnail({ preview, children }: { preview: string | null; children?: React.ReactNode }) {
  return (
    <span className="border-spotlight-tile bg-ask-thumb relative flex size-[76px] shrink-0 items-center justify-center overflow-hidden rounded-[14px] border">
      {preview && (
        // eslint-disable-next-line @next/next/no-img-element -- local preview of the picked photo
        <img
          src={preview}
          alt=""
          onError={(event) => (event.currentTarget.style.display = 'none')}
          className="size-full object-cover"
        />
      )}
      {children}
    </span>
  );
}

function PdfBadge() {
  return (
    <span className="bg-danger-25 text-ask-red flex h-[46px] w-10 shrink-0 items-center justify-center rounded-[9px] text-[10px] font-bold">
      PDF
    </span>
  );
}

function AttachmentView({ upload, onRemove, onRetry }: { upload: Upload; onRemove: () => void; onRetry: () => void }) {
  if (upload.status === 'failed') {
    return (
      <div
        role="alert"
        className="border-ask-error-line bg-danger-25 flex w-full items-center gap-3 rounded-[14px] border px-3 py-2.5"
      >
        {upload.kind === 'pdf' ? (
          <PdfBadge />
        ) : (
          <span className="opacity-60">
            <Thumbnail preview={upload.preview} />
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-ask-error-text text-[13px] font-semibold">{upload.title}</span>
          <span className="text-spotlight-text text-[12px]">{upload.message}</span>
        </span>
        <button
          type="button"
          onClick={onRetry}
          className="border-ask-error-line bg-surface text-ask-error-text flex h-8 shrink-0 items-center gap-1.5 rounded-[10px] border px-3 text-[12.5px] font-semibold"
        >
          <Icon name="icon-retry" size={13} />
          Try again
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove"
          className="flex size-7 shrink-0 items-center justify-center rounded-[8px]"
        >
          <Icon name="icon-close" size={12} />
        </button>
      </div>
    );
  }
  if (upload.kind === 'pdf') {
    const detail =
      upload.status === 'uploading'
        ? upload.label
        : `${upload.pages > MAX_PDF_PAGES ? `First ${MAX_PDF_PAGES} of ${upload.pages} pages` : `${upload.pages} page${upload.pages === 1 ? '' : 's'}`} · ${fileSize(upload.file.size)}`;
    return (
      <div className="border-spotlight-tile flex w-full items-center gap-3 rounded-[14px] border bg-neutral-50 px-3 py-2.5">
        <PdfBadge />
        <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <span className="truncate text-[13px] font-semibold text-neutral-900">{upload.file.name}</span>
          <span className="text-spotlight-muted text-[12px]">{detail}</span>
          {upload.status === 'uploading' && <ProgressBar percent={upload.percent} />}
        </span>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${upload.file.name}`}
          className="flex size-7 shrink-0 items-center justify-center rounded-[8px]"
        >
          <Icon name="icon-close" size={14} />
        </button>
      </div>
    );
  }
  if (upload.status === 'uploading') {
    return (
      <div className="flex items-center gap-3 pb-0.5">
        <Thumbnail preview={upload.preview}>
          <span className="bg-ask-veil absolute inset-0 flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- static spinner */}
            <img src={`${ASK}/progress-ring.svg`} alt="" aria-hidden width={28} height={28} className="animate-spin" />
          </span>
        </Thumbnail>
        <span className="flex flex-col gap-1">
          <span className="text-[13px] font-semibold text-neutral-900">{upload.file.name}</span>
          <span className="text-spotlight-muted text-[12px]">{upload.label}</span>
          <ProgressBar percent={upload.percent} />
        </span>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3 pb-0.5">
      <Thumbnail preview={upload.preview}>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${upload.file.name}`}
          className="absolute top-[3px] right-[3px] flex size-5 items-center justify-center rounded-full bg-neutral-900/65"
        >
          <Icon name="icon-remove" size={11} />
        </button>
      </Thumbnail>
      <span className="flex flex-col gap-1">
        <span className="text-[13px] font-semibold text-neutral-900">{upload.file.name}</span>
        <span className="text-spotlight-muted text-[12px]">Photo added</span>
      </span>
    </div>
  );
}

function ProgressBar({ percent }: { percent: number }) {
  return (
    <span
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label="Upload progress"
      className="bg-spotlight-track block h-[5px] w-[180px] overflow-hidden rounded-[3px]"
    >
      <span className="bg-brand-700 block h-full rounded-[3px] transition-[width]" style={{ width: `${percent}%` }} />
    </span>
  );
}

function Recording({
  seconds,
  transcribing,
  onStop,
  onSend,
}: {
  seconds: number;
  transcribing: boolean;
  onStop: () => void;
  onSend: () => void;
}) {
  return (
    <div className="flex w-full flex-col gap-2.5">
      <div className="flex h-14 items-center gap-3.5 pl-3">
        <span
          aria-hidden
          className="bg-ask-red size-2.5 shrink-0 rounded-full shadow-[0_0_0_5px_rgba(209,67,67,0.15)]"
        />
        <span className="text-[13px] font-semibold text-neutral-900 tabular-nums">
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
        </span>
        <span aria-hidden className="flex h-9 min-w-0 flex-1 items-center gap-[3px] overflow-hidden">
          {WAVE.map((height, i) => (
            <span
              key={i}
              className={cx('bg-brand-700 w-1 shrink-0 rounded-[2px]', !transcribing && 'animate-pulse')}
              style={{ height, animationDelay: `${(i % 7) * 120}ms` }}
            />
          ))}
          {[0, 1, 2].map((i) => (
            <span key={`dot-${i}`} className="bg-brand-700 size-1 shrink-0 rounded-[2px]" />
          ))}
        </span>
        {transcribing ? (
          <span className="text-spotlight-muted text-[12.5px] font-medium">Typing it out…</span>
        ) : (
          <button
            type="button"
            onClick={onStop}
            className="border-ask-error-line bg-danger-25 text-ask-red flex h-[38px] shrink-0 items-center gap-1.5 rounded-[12px] border px-3.5 text-[12.5px] font-semibold"
          >
            <span aria-hidden className="bg-ask-red size-2.5 rounded-[2px]" />
            Stop
          </button>
        )}
        <button
          type="button"
          onClick={onSend}
          disabled={transcribing}
          aria-label="Stop and send"
          className="bg-brand-700 flex size-[42px] shrink-0 items-center justify-center rounded-[13px] disabled:opacity-60"
        >
          <Icon name="icon-send" size={18} />
        </button>
      </div>
      <p className="text-spotlight-muted m-0 text-[12px]" aria-live="polite">
        {transcribing
          ? 'Typing out what you said…'
          : 'Listening… speak in Hindi or English. Socrates will type it out for you to check.'}
      </p>
    </div>
  );
}

export const Composer = forwardRef<
  ComposerHandle,
  {
    chapter: SocratesChapter | null;
    busy: boolean;
    onSend: (message: ComposerMessage) => void;
  }
>(function Composer({ chapter, busy, onSend }, ref) {
  const exam = useExam();
  const [text, setText] = useState('');
  const [upload, setUpload] = useState<Upload | null>(null);
  const [chapterOn, setChapterOn] = useState(true);
  const [micError, setMicError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const sendAfterVoice = useRef(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const uploadAbort = useRef<AbortController | null>(null);
  // The mic depends on browser APIs the server doesn't have: decided after mounting, so the first render matches.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // The chip follows the chapter the student is on (a new one shows again).
  useEffect(() => setChapterOn(true), [chapter?.moduleId]);
  useEffect(() => () => uploadAbort.current?.abort(), []);

  const activeChapter = chapterOn ? chapter : null;
  const ready = upload?.status === 'ready' ? upload : null;
  const canSend = !busy && upload?.status !== 'uploading' && (!!text.trim() || !!ready);

  const submit = useCallback(
    (override?: string) => {
      const words = (override ?? text).trim();
      if (busy || upload?.status === 'uploading' || (!words && !ready)) return;
      onSend({
        text: words,
        attachments: ready?.attachments ?? [],
        previews: ready?.kind === 'photo' && ready.preview ? [ready.preview] : [],
        moduleId: activeChapter?.moduleId ?? null,
        subjectId: activeChapter?.subjectId ?? null,
      });
      setText('');
      setUpload(null);
    },
    [activeChapter, busy, onSend, ready, text, upload?.status],
  );

  const voice = useVoiceAnswer(
    (spoken) => {
      setMicError(null);
      const next = [text.trim(), spoken.trim()].filter(Boolean).join(' ').slice(0, MAX_TEXT);
      if (sendAfterVoice.current) {
        sendAfterVoice.current = false;
        submit(next);
      } else {
        setText(next);
        textarea.current?.focus();
      }
    },
    (error) => {
      sendAfterVoice.current = false;
      const denied =
        error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError');
      setMicError(
        denied
          ? 'Microphone access is blocked. Allow it in your browser to speak your doubt.'
          : userMessage(error, "Couldn't hear that. Please try again."),
      );
    },
  );
  const recording = voice.state !== 'idle';

  useEffect(() => {
    if (voice.state !== 'recording') return;
    setSeconds(0);
    const started = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 500);
    return () => window.clearInterval(timer);
  }, [voice.state]);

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
          repick: false,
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
        const attachments: Attachment[] = [];
        for (const [i, page] of pages.entries()) {
          const attachment = await socratesApi.upload(
            exam,
            page,
            `${file.name.replace(/\.pdf$/i, '')}-page-${i + 1}.jpg`,
            (percent) => {
              const overall = Math.round(((i + percent / 100) / pages.length) * 100);
              setUpload((u) =>
                u?.status === 'uploading' && u.file === file
                  ? { ...u, percent: overall, label: `Uploading page ${i + 1} of ${pages.length} · ${overall}%` }
                  : u,
              );
            },
            abort.signal,
          );
          attachments.push(attachment);
        }
        setUpload((u) =>
          u?.file === file ? { status: 'ready', kind: 'pdf', file, preview: null, pages: pageCount, attachments } : u,
        );
      } catch (error) {
        if (abort.signal.aborted) return;
        const message = error instanceof PdfError ? error.message : userMessage(error, 'Please try again.');
        setUpload({
          status: 'failed',
          kind: 'pdf',
          file,
          preview: null,
          title: "Couldn't add this PDF",
          message,
          repick: error instanceof PdfError,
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
          message: "It's over 25 MB. Try a smaller file.",
          repick: true,
        });
        return;
      }
      void uploadPdf(file);
      return;
    }
    const preview = file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
    if (!file.type.startsWith('image/')) {
      setUpload({
        status: 'failed',
        kind: 'photo',
        file: null,
        preview: null,
        title: "Couldn't add this file",
        message: 'Choose a photo (JPG or PNG) or a PDF.',
        repick: true,
      });
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setUpload({
        status: 'failed',
        kind: 'photo',
        file: null,
        preview,
        title: "Couldn't add this photo",
        message: "It's over 10 MB. Try a smaller photo or crop it.",
        repick: true,
      });
      return;
    }
    void uploadPhoto(file, preview);
  };

  const remove = () => {
    uploadAbort.current?.abort();
    setUpload(null);
  };
  const retry = () => {
    if (!upload || upload.status !== 'failed') return;
    if (upload.repick || !upload.file) {
      (upload.kind === 'pdf' ? fileInput : photoInput).current?.click();
      return;
    }
    if (upload.kind === 'pdf') void uploadPdf(upload.file);
    else void uploadPhoto(upload.file, upload.preview);
  };

  useImperativeHandle(
    ref,
    () => ({
      fill: (value) => {
        setText(value.slice(0, MAX_TEXT));
        window.requestAnimationFrame(() => {
          const box = textarea.current;
          if (!box) return;
          box.focus();
          box.setSelectionRange(box.value.length, box.value.length);
        });
      },
      pickPhoto: () => photoInput.current?.click(),
      restore: (message) => {
        setText(message.text);
        if (message.attachments.length) {
          setUpload({
            status: 'ready',
            kind: message.previews.length ? 'photo' : 'pdf',
            file: new File([], message.previews.length ? 'Photo' : 'PDF'),
            preview: message.previews[0] ?? null,
            pages: message.attachments.length,
            attachments: message.attachments,
          });
        }
      },
    }),
    [],
  );

  // The box grows with the doubt (up to a point, then scrolls).
  useEffect(() => {
    const box = textarea.current;
    if (!box) return;
    box.style.height = 'auto';
    box.style.height = `${Math.min(160, Math.max(56, box.scrollHeight))}px`;
  }, [text]);

  return (
    <div className="bg-surface border-ask-line flex w-full flex-col gap-2.5 rounded-[22px] border-[1.5px] px-4 pt-4 pb-3 shadow-[0_18px_40px_0_rgba(61,52,139,0.3)]">
      {recording ? (
        <Recording
          seconds={seconds}
          transcribing={voice.state === 'transcribing'}
          onStop={voice.stop}
          onSend={() => {
            sendAfterVoice.current = true;
            voice.stop();
          }}
        />
      ) : (
        <>
          {upload && <AttachmentView upload={upload} onRemove={remove} onRetry={retry} />}
          {micError && (
            <p role="alert" className="text-ask-error-text m-0 text-[12px]">
              {micError}
            </p>
          )}
          <textarea
            ref={textarea}
            value={text}
            onChange={(event) => setText(event.target.value.slice(0, MAX_TEXT))}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                submit();
              }
            }}
            onPaste={(event) => {
              const file = Array.from(event.clipboardData.files).find((f) => f.type.startsWith('image/'));
              if (file) {
                event.preventDefault();
                pick(file);
              }
            }}
            rows={2}
            aria-label="Your doubt"
            placeholder={
              upload && upload.status !== 'failed'
                ? 'Add a note for Socrates (optional)…'
                : 'Type your doubt, paste a question or snap a photo…'
            }
            className="placeholder:text-ask-placeholder min-h-14 w-full resize-none border-0 bg-transparent p-0 text-[16px] leading-6 text-neutral-900 outline-none"
          />
          {/* Photo, File and the chapter chip wrap on narrow screens; the mic and Send stay on the right. */}
          <div className="flex w-full items-end gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <button
                type="button"
                className={toolButton}
                onClick={() => photoInput.current?.click()}
                disabled={upload?.status === 'uploading'}
              >
                <Icon name="icon-photo" size={15} />
                Photo
              </button>
              <button
                type="button"
                className={toolButton}
                onClick={() => fileInput.current?.click()}
                disabled={upload?.status === 'uploading'}
              >
                <Icon name="icon-file" size={15} />
                File
              </button>
              {activeChapter && (
                <span className="border-ask-line bg-spotlight-tile flex h-[34px] max-w-full min-w-0 items-center gap-1.5 rounded-[11px] border pr-1.5 pl-3">
                  <Icon name="icon-chapter" size={14} />
                  <span className="text-brand-700 truncate text-[12.5px] font-semibold">
                    Ch {activeChapter.number} · {activeChapter.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => setChapterOn(false)}
                    aria-label={`Don't ask about Ch ${activeChapter.number} · ${activeChapter.title}`}
                    className="text-ask-placeholder hover:bg-neutral-0 flex size-6 shrink-0 items-center justify-center rounded-[6px] text-[13px]"
                  >
                    ×
                  </button>
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMicError(null);
                  void voice.start();
                }}
                disabled={!mounted || !voice.supported || busy}
                aria-label="Speak your doubt"
                className="border-spotlight-tile bg-surface flex size-[38px] shrink-0 items-center justify-center rounded-[12px] border hover:bg-neutral-50 disabled:opacity-50"
              >
                <Icon name="icon-mic" size={17} />
              </button>
              <button
                type="button"
                onClick={() => submit()}
                disabled={!canSend}
                aria-label="Send to Socrates"
                className={cx(
                  'flex size-[42px] shrink-0 items-center justify-center rounded-[13px] transition-colors',
                  canSend ? 'bg-brand-700 shadow-[0_8px_16px_-6px_rgba(61,52,139,0.45)]' : 'bg-ask-send-off',
                )}
              >
                <Icon name="icon-send" size={18} />
              </button>
            </div>
          </div>
        </>
      )}
      <input
        ref={photoInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          pick(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <input
        ref={fileInput}
        type="file"
        accept="application/pdf,image/*"
        hidden
        onChange={(event) => {
          pick(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
    </div>
  );
});
