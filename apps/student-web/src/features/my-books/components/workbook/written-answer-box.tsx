'use client';

import { cx } from '@prepzy/design-system';
import Image from '@tiptap/extension-image';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { MAX_ANSWER_IMAGES, TOO_MANY_IMAGES, uploadAnswerImage, useVoiceAnswer } from '@/features/exam-engine';
import { useIsPhone } from '@/shared/hooks/use-is-phone';
import { ApiError, userMessage } from '@/shared/lib/errors';
import { notify } from '@/shared/ui/toast';
import { Subscript, Superscript, Underline, WordLimit, countWords } from './answer-editor-extensions';
import { ANSWER_SYMBOLS, SYMBOL_SUBJECTS, searchSymbols, type SymbolSubject } from './answer-symbols';
import { WB } from './parts';

// Prepzy Advantage · Workbook written answer (Figma 16.1 CBSE long answer, 16.2 answer box states): rich text with
// B / I / U / x² / x₂ / √ / a/b and a Symbols panel, a word counter and limit, voice typing (listening → turning
// speech into text, or mic blocked / couldn't hear) and a photo of a handwritten answer. The answer is HTML.

/** The speech service takes about a minute of audio; recording stops on its own then. */
const MAX_RECORDING_SECONDS = 60;
const PHOTO_ALT = 'Handwritten answer';
/** Figma 16.2 waveform: bar heights, and which bars are the lighter tone. */
const WAVE = [8, 14, 22, 12, 26, 18, 10, 20, 28, 16, 9, 22, 14, 24, 11, 18, 26, 12, 8, 16];
const LIGHT_BARS = new Set([2, 5, 11, 15]);
/** Symbols panel: Figma width, and its gap to the answer box's edges when it has to move. */
const PANEL_WIDTH = 440;
const PANEL_INSET = 8;

type VoiceIssue = 'blocked' | 'unheard' | null;

export interface WrittenAnswerBoxProps {
  /** The question's number, for the field's label. */
  number: number;
  /** The answer so far (HTML). */
  value: string;
  wordLimit: number;
  /** Solved with AI: the box is read-only. */
  disabled?: boolean;
  onChange: (html: string) => void;
  /** Leaving the box: the answer is saved. */
  onBlur?: () => void;
}

const isMicDenied = (error: unknown) =>
  typeof DOMException !== 'undefined' &&
  error instanceof DOMException &&
  ['NotAllowedError', 'SecurityError', 'NotFoundError'].includes(error.name);

/** Wraps the selection (or nothing) in `before`/`after` and puts the caret `caret` characters into the result. */
const wrap = (editor: Editor, before: string, after: string, caretInside: 'start' | 'end') => {
  const { from, to } = editor.state.selection;
  const selected = editor.state.doc.textBetween(from, to, ' ');
  const inserted = `${before}${selected}${after}`;
  // Empty: inside the first brackets; with a selection: inside the last ones (a/b: the denominator).
  const caret =
    !selected || caretInside === 'start' ? from + before.length + selected.length : from + inserted.length - 1;
  editor.chain().focus().insertContentAt({ from, to }, inserted).setTextSelection(caret).run();
};

interface Tool {
  label: string;
  glyph: ReactNode;
  className?: string;
  mark?: string;
  /** Not on phones (user decision 2026-12-02): the toolbar fits one line there. */
  desktopOnly?: boolean;
  run: (editor: Editor) => void;
}

const TOOLS: Tool[] = [
  {
    label: 'Bold',
    glyph: 'B',
    className: 'font-bold',
    mark: 'bold',
    desktopOnly: true,
    run: (e) => e.chain().focus().toggleBold().run(),
  },
  {
    label: 'Italic',
    glyph: 'I',
    className: 'font-normal italic',
    mark: 'italic',
    desktopOnly: true,
    run: (e) => e.chain().focus().toggleItalic().run(),
  },
  {
    label: 'Underline',
    glyph: 'U',
    className: 'underline',
    mark: 'underline',
    desktopOnly: true,
    run: (e) => e.chain().focus().toggleMark('underline').run(),
  },
  {
    label: 'Superscript',
    glyph: 'x²',
    mark: 'superscript',
    run: (e) => e.chain().focus().toggleMark('superscript').run(),
  },
  {
    label: 'Subscript',
    glyph: (
      <>
        x<span className="font-serif">₂</span>
      </>
    ),
    mark: 'subscript',
    run: (e) => e.chain().focus().toggleMark('subscript').run(),
  },
  { label: 'Square root', glyph: '√', className: 'font-serif font-normal', run: (e) => wrap(e, '√(', ')', 'start') },
  { label: 'Fraction', glyph: 'a/b', run: (e) => wrap(e, '(', ')/()', 'end') },
];

export default function WrittenAnswerBox({
  number,
  value,
  wordLimit,
  disabled = false,
  onChange,
  onBlur,
}: WrittenAnswerBoxProps) {
  const [words, setWords] = useState(0);
  const phone = useIsPhone();
  const tools = phone ? TOOLS.filter((tool) => !tool.desktopOnly) : TOOLS;
  const [empty, setEmpty] = useState(!value);
  const [limitHit, setLimitHit] = useState(false);
  const [issue, setIssue] = useState<VoiceIssue>(null);
  const [seconds, setSeconds] = useState(0);
  const [symbolsOpen, setSymbolsOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const sync = (editor: Editor) => {
    const count = countWords(editor.getText());
    setWords(count);
    setEmpty(editor.isEmpty);
    if (count < wordLimit) setLimitHit(false);
  };

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        codeBlock: false,
        code: false,
        horizontalRule: false,
        strike: false,
      }),
      Image,
      Underline,
      Superscript,
      Subscript,
      WordLimit.configure({ limit: wordLimit, onBlocked: () => setLimitHit(true) }),
    ],
    content: value || '',
    editable: !disabled,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': 'Your answer',
        id: `wb-answer-${number}`,
        class:
          'rich-text text-spotlight-body min-h-[190px] w-full text-[16px] leading-6 outline-none [&_img]:my-2 [&_img]:max-h-80 [&_img]:rounded-md',
      },
    },
    onCreate: ({ editor: e }) => sync(e),
    onUpdate: ({ editor: e }) => {
      sync(e);
      onChangeRef.current(e.isEmpty ? '' : e.getHTML());
    },
  });

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [editor, disabled]);

  // ---- voice ----
  const insertSpoken = (text: string) => {
    if (!editor || editor.isDestroyed) return;
    const room = wordLimit - countWords(editor.getText());
    const spoken = text.trim().split(/\s+/).filter(Boolean);
    if (room <= 0) {
      setLimitHit(true);
      return;
    }
    if (spoken.length > room) setLimitHit(true);
    editor
      .chain()
      .focus('end')
      .insertContent(`${editor.isEmpty ? '' : ' '}${spoken.slice(0, room).join(' ')}`)
      .run();
  };
  const voice = useVoiceAnswer(insertSpoken, (error) => {
    if (isMicDenied(error)) setIssue('blocked');
    else if (error instanceof ApiError && error.code === 'NO_SPEECH') setIssue('unheard');
    else notify.error(userMessage(error, "Couldn't turn your speech into text. Please try again."));
  });
  const { state: voiceState, stop: stopVoice } = voice;

  useEffect(() => {
    if (voiceState !== 'recording') {
      setSeconds(0);
      return;
    }
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [voiceState]);
  useEffect(() => {
    if (seconds >= MAX_RECORDING_SECONDS) stopVoice();
  }, [seconds, stopVoice]);

  const startVoice = () => {
    setIssue(null);
    setSymbolsOpen(false);
    void voice.start();
  };

  // ---- photo of a handwritten answer ----
  const onFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !editor) return;
    if ((editor.getHTML().match(/<img\b/gi) ?? []).length >= MAX_ANSWER_IMAGES) {
      notify.error(TOO_MANY_IMAGES);
      return;
    }
    setUploading(true);
    try {
      const image = await uploadAnswerImage(file);
      if (!editor.isDestroyed)
        editor.chain().focus('end').setImage({ src: image.url, alt: PHOTO_ALT }).createParagraphNear().run();
    } catch (error) {
      notify.error(userMessage(error, 'Upload failed. Please try again.'));
    } finally {
      setUploading(false);
    }
  };

  const insertSymbol = (char: string) => editor?.chain().focus().insertContent(char).run();
  const recording = voiceState === 'recording';
  const transcribing = voiceState === 'transcribing';
  const locked = disabled || !editor;
  // Sizes are the SVGs' own (Figma 16.2: stop while listening, crossed-out mic when blocked).
  const micIcon = recording
    ? { file: 'answer-stop.svg', width: 18, height: 18 }
    : issue === 'blocked'
      ? { file: 'answer-mic-off.svg', width: 15, height: 15 }
      : { file: 'answer-mic.svg', width: 11, height: 15 };

  return (
    <div
      className="flex flex-col gap-[14px] pt-2"
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget as Node | null) && onBlur?.()}
    >
      <div ref={box} className="border-spotlight-tile relative flex flex-col rounded-[16px] border-[1.5px]">
        {/* Toolbar */}
        <div
          role="toolbar"
          aria-label="Formatting"
          // Phones: one line (no B / I / U, smaller buttons, Symbols as Ω).
          className="border-spotlight-track flex items-center gap-x-1.5 gap-y-2 rounded-t-[14px] border-b bg-neutral-50 px-3 py-2.5 md:flex-wrap md:gap-x-[14px] md:px-4 md:py-3"
        >
          {tools.map((tool) => {
            const active = !!(tool.mark && editor?.isActive(tool.mark));
            return (
              <button
                key={tool.label}
                type="button"
                aria-label={tool.label}
                title={tool.label}
                aria-pressed={tool.mark ? active : undefined}
                disabled={locked}
                // Keep the selection in the editor.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => editor && tool.run(editor)}
                className={cx(
                  'text-spotlight-body hover:bg-neutral-0 flex size-[30px] shrink-0 items-center justify-center rounded-[8px] text-[14px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 md:size-[34px]',
                  active && 'bg-neutral-0 text-brand-700',
                  tool.className,
                )}
              >
                {tool.glyph}
              </button>
            );
          })}
          <SymbolsButton
            open={symbolsOpen}
            disabled={locked}
            boundary={box}
            onOpenChange={setSymbolsOpen}
            onPick={insertSymbol}
          />
          <p
            aria-live="polite"
            className={cx(
              'm-0 min-w-fit flex-1 text-right text-[11px] font-medium whitespace-nowrap md:text-[12px]',
              words >= wordLimit ? 'text-brand-700' : 'text-spotlight-muted',
            )}
          >
            {words} / {wordLimit} words
          </p>
        </div>

        {/* Write area */}
        <div className="bg-surface flex min-h-[250px] flex-col justify-between gap-3 px-5 pt-[18px] pb-2">
          <div className="relative">
            {empty && !disabled && (
              <p
                aria-hidden
                className="text-advantage-step-idle pointer-events-none absolute inset-x-0 top-0 m-0 text-[16px] leading-6"
              >
                Write your answer here. Answer each part with its label, (a), (b) and (c).
              </p>
            )}
            {disabled && empty && (
              <p className="text-spotlight-caption m-0 text-[16px] leading-6">
                Solved with AI: see the solution below.
              </p>
            )}
            {editor ? <EditorContent editor={editor} /> : <div aria-busy="true" className="min-h-[190px]" />}
          </div>
          {issue === 'blocked' && (
            <Banner
              tone="danger"
              icon="answer-alert.svg"
              title="Microphone access is blocked"
              body="Allow the microphone for Prepzy in your browser settings, then try again. You can keep typing."
              action={startVoice}
            />
          )}
          {issue === 'unheard' && (
            <Banner
              tone="amber"
              icon="answer-no-sound.svg"
              title="We couldn't hear you"
              body="Check that your mic is on and speak a little closer."
              action={startVoice}
            />
          )}
          {limitHit && (
            <Banner
              tone="brand"
              icon="answer-limit.svg"
              title={`You have reached ${wordLimit} words`}
              body="Shorten your answer to add more."
              action={() => {
                setLimitHit(false);
                editor?.commands.focus('end');
              }}
            />
          )}
        </div>

        {/* Bottom bar: voice status and the mic */}
        <div className="border-advantage-divider bg-surface flex items-center justify-end gap-3 rounded-b-[14px] border-t pt-[10px] pr-3 pb-3 pl-5">
          {recording && (
            <div role="status" className="flex min-w-0 flex-1 items-center gap-3">
              <span aria-hidden className="relative size-[10px] shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
                <img
                  src={`${WB}/answer-rec-dot.svg`}
                  alt=""
                  width={18}
                  height={18}
                  className="absolute -inset-1 max-w-none animate-pulse"
                />
              </span>
              <span className="text-[13px] font-semibold text-neutral-900">
                {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
              </span>
              <span aria-hidden className="hidden items-center gap-[3px] sm:flex">
                {WAVE.map((height, i) => (
                  <span
                    key={i}
                    className={cx(
                      'w-[3px] animate-pulse rounded-[2px]',
                      LIGHT_BARS.has(i) ? 'bg-advantage-hint' : 'bg-advantage-wave',
                    )}
                    style={{ height, animationDelay: `${(i % 5) * 120}ms` }}
                  />
                ))}
              </span>
              <span className="text-spotlight-muted text-[13px]">Listening…</span>
            </div>
          )}
          {transcribing && (
            <div role="status" className="flex min-w-0 flex-1 items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- static spinner */}
              <img
                src={`${WB}/answer-spinner.svg`}
                alt=""
                aria-hidden
                width={18}
                height={17}
                className="shrink-0 animate-spin"
              />
              <span className="text-spotlight-muted text-[13px]">Adding your words to the answer…</span>
            </div>
          )}
          {voice.supported && (
            <button
              type="button"
              aria-label={recording ? 'Stop recording' : 'Answer by voice'}
              aria-pressed={recording}
              disabled={locked || transcribing}
              onClick={() => (recording ? stopVoice() : startVoice())}
              className={cx(
                'flex size-10 shrink-0 items-center justify-center rounded-full transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50',
                recording ? 'bg-brand-700' : issue === 'blocked' ? 'bg-advantage-alert-soft' : 'bg-spotlight-tile',
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
              <img src={`${WB}/${micIcon.file}`} alt="" aria-hidden width={micIcon.width} height={micIcon.height} />
            </button>
          )}
        </div>
      </div>

      {/* Photo of a handwritten answer */}
      <button
        type="button"
        disabled={locked || uploading}
        onClick={() => fileInput.current?.click()}
        className="border-spotlight-tile text-brand-700 hover:bg-neutral-0 flex h-14 w-full items-center justify-center gap-[10px] rounded-[14px] border-[1.5px] border-dashed bg-neutral-50 text-[14px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
        <img src={`${WB}/answer-camera.svg`} alt="" aria-hidden width={20} height={20} />
        {uploading ? 'Uploading your photo…' : 'Or upload a photo of your handwritten answer'}
      </button>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => void onFile(event)}
        data-testid="answer-photo"
      />
    </div>
  );
}

/** A note at the foot of the write area (Figma 16.2: mic blocked, couldn't hear, word limit reached). */
function Banner({
  tone,
  icon,
  title,
  body,
  action,
}: {
  tone: 'danger' | 'amber' | 'brand';
  icon: string;
  title: string;
  body: string;
  action: () => void;
}) {
  return (
    <div
      role={tone === 'brand' ? 'status' : 'alert'}
      className={cx(
        'flex items-center gap-3 rounded-[12px] px-[14px] py-3',
        tone === 'danger' && 'bg-advantage-alert-soft text-spotlight-wrong',
        tone === 'amber' && 'bg-advantage-book-line text-accent-400',
        tone === 'brand' && 'text-brand-700 bg-neutral-50',
      )}
    >
      <span aria-hidden className="flex size-[18px] shrink-0 items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
        <img src={`${WB}/${icon}`} alt="" className="max-h-[18px] max-w-[18px]" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[12px] leading-5">
        <p className="m-0 font-semibold">{title}</p>
        <p className="m-0">{body}</p>
      </div>
      <button
        type="button"
        onClick={action}
        className="text-brand-700 shrink-0 text-[14px] font-semibold hover:underline"
      >
        Try again
      </button>
    </div>
  );
}

/** "Ω Symbols" and its panel: search, subject tabs, symbol grid (Figma 16.2 · Symbols panel). */
function SymbolsButton({
  open,
  disabled,
  boundary,
  onOpenChange,
  onPick,
}: {
  open: boolean;
  disabled: boolean;
  /** The answer box: the panel stays inside it (the question card clips anything wider). */
  boundary: RefObject<HTMLElement | null>;
  onOpenChange: (open: boolean) => void;
  onPick: (char: string) => void;
}) {
  const [subject, setSubject] = useState<SymbolSubject>('Maths');
  const [query, setQuery] = useState('');
  const root = useRef<HTMLDivElement>(null);
  // Under the button (Figma 16.2), moved left as far as needed to end inside the answer box, never wider than it.
  const [place, setPlace] = useState<{ left: number; width: number }>({ left: 0, width: PANEL_WIDTH });

  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const area = boundary.current?.getBoundingClientRect();
      const anchor = root.current?.getBoundingClientRect();
      if (!area || !anchor || !area.width) return;
      const width = Math.min(PANEL_WIDTH, area.width - 2 * PANEL_INSET);
      const overflow = anchor.left + width - (area.right - PANEL_INSET);
      const left = Math.max(area.left + PANEL_INSET - anchor.left, overflow > 0 ? -overflow : 0);
      setPlace({ left, width });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [open, boundary]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) onOpenChange(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onOpenChange(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onOpenChange]);

  const symbols = query.trim() ? searchSymbols(query) : ANSWER_SYMBOLS[subject];

  return (
    <div ref={root} className="relative shrink-0">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        disabled={disabled}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => onOpenChange(!open)}
        className="border-spotlight-tile bg-surface text-brand-700 flex h-[30px] shrink-0 items-center gap-1 rounded-[10px] border px-2 disabled:cursor-not-allowed disabled:opacity-50 md:h-[34px] md:gap-1.5 md:px-2.5"
      >
        <span aria-hidden className="font-serif text-[17px] leading-none">
          Ω
        </span>
        {/* Phones: Ω and the chevron only (the name stays for screen readers). */}
        <span className="text-[13px] font-semibold max-md:sr-only">Symbols</span>
        {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
        <img src={`${WB}/answer-chevron.svg`} alt="" aria-hidden width={14} height={14} />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Symbols"
          style={{ left: place.left, width: place.width }}
          className="border-advantage-card-line bg-surface absolute top-full z-30 mt-2 flex flex-col gap-2.5 rounded-[16px] border p-[14px] shadow-[0_20px_20px_rgba(26,26,46,0.3)]"
        >
          <label className="border-spotlight-tile flex h-[38px] items-center gap-2 rounded-[10px] border px-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
            <img src={`${WB}/answer-search.svg`} alt="" aria-hidden width={16} height={16} />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Search symbols"
              placeholder={'Search symbols, e.g. "theta" or "arrow"'}
              className="placeholder:text-advantage-step-idle min-w-0 flex-1 border-0 bg-transparent text-[13px] text-neutral-900 outline-none"
            />
          </label>
          <div role="tablist" aria-label="Subjects" className="flex flex-wrap gap-1.5">
            {SYMBOL_SUBJECTS.map((name) => {
              const active = !query.trim() && name === subject;
              return (
                <button
                  key={name}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setQuery('');
                    setSubject(name);
                  }}
                  className={cx(
                    'flex h-[30px] items-center rounded-full px-3 text-[12px] font-semibold',
                    active ? 'bg-brand-700 text-on-brand' : 'text-spotlight-muted hover:text-brand-700 bg-neutral-50',
                  )}
                >
                  {name}
                </button>
              );
            })}
          </div>
          {symbols.length ? (
            <div
              role="group"
              aria-label={query.trim() ? 'Matching symbols' : `${subject} symbols`}
              className="flex flex-wrap gap-1.5"
            >
              {symbols.map((symbol) => (
                <button
                  key={symbol.char}
                  type="button"
                  aria-label={`Insert ${symbol.name.split(' ')[0]} ${symbol.char}`}
                  title={symbol.name}
                  // Keep the editor's selection: insert where the student was typing.
                  onMouseDown={(event) => event.preventDefault()}
                  // Insert it and close the panel: back to typing.
                  onClick={() => {
                    onPick(symbol.char);
                    onOpenChange(false);
                  }}
                  className="border-spotlight-tile bg-surface hover:border-brand-175 flex h-[38px] w-10 items-center justify-center rounded-[9px] border font-serif text-[17px] text-neutral-900"
                >
                  {symbol.label ?? symbol.char}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-spotlight-muted m-0 py-2 text-center text-[13px]">No symbols match “{query.trim()}”.</p>
          )}
        </div>
      )}
    </div>
  );
}
