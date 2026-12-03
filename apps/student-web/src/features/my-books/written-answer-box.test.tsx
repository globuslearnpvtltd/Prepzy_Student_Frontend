import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { http, HttpResponse } from 'msw';
import { useState } from 'react';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { testExam } from '@/test/exams';
import {
  Subscript,
  Superscript,
  Underline,
  WordLimit,
  countWords,
} from './components/workbook/answer-editor-extensions';
import { searchSymbols } from './components/workbook/answer-symbols';
import { undoubleLatex } from './components/workbook/socrates-box';
import WrittenAnswerBox from './components/workbook/written-answer-box';
import { hasAnswerContent } from './workbook-api';

// Prepzy Advantage · Workbook written answer box (Figma 16.1 / 16.2).

const exam = testExam('cbse');

function Harness({
  initial = '',
  wordLimit = 300,
  onChange = () => undefined,
}: {
  initial?: string;
  wordLimit?: number;
  onChange?: (html: string) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <WrittenAnswerBox
      number={1}
      value={value}
      wordLimit={wordLimit}
      onChange={(html) => {
        setValue(html);
        onChange(html);
      }}
    />
  );
}

/** Minimal MediaRecorder: start() records, stop() emits one chunk then fires onstop. */
class FakeRecorder {
  state: 'inactive' | 'recording' = 'inactive';
  mimeType = '';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(readonly stream: MediaStream) {}
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['audio']) });
    this.onstop?.();
  }
}

describe('answer editor helpers', () => {
  it('counts words and tells blank HTML from an answer', () => {
    expect(countWords('  F = ma,  so a = F/m ')).toBe(7);
    expect(hasAnswerContent('<p></p><p>&nbsp;</p>')).toBe(false);
    expect(hasAnswerContent('<p><img src="x.png"></p>')).toBe(true);
    expect(hasAnswerContent('<p>F = ma</p>')).toBe(true);
  });

  it('word limit: refuses changes past the limit, allows shortening', () => {
    const onBlocked = vi.fn();
    const editor = new Editor({
      extensions: [StarterKit, WordLimit.configure({ limit: 3, onBlocked })],
      content: '<p>one two three</p>',
    });
    editor.commands.insertContentAt(editor.state.doc.content.size - 1, ' four');
    expect(editor.getText()).toBe('one two three');
    expect(onBlocked).toHaveBeenCalledTimes(1);
    // Making a word longer adds no word.
    editor.commands.insertContentAt(editor.state.doc.content.size - 1, 's');
    expect(editor.getText()).toBe('one two threes');
    editor.commands.setContent('<p>one</p>');
    expect(editor.getText()).toBe('one');
    editor.destroy();
  });

  it('underline / superscript / subscript marks round-trip as <u> / <sup> / <sub>', () => {
    const editor = new Editor({
      extensions: [StarterKit, Underline, Superscript, Subscript],
      content: '<p><u>F</u> = ma<sup>2</sup> + H<sub>2</sub></p>',
    });
    expect(editor.getHTML()).toBe('<p><u>F</u> = ma<sup>2</sup> + H<sub>2</sub></p>');
    // x² and x₂ exclude each other.
    editor.commands.selectAll();
    editor.commands.toggleMark('subscript');
    expect(editor.getHTML()).not.toContain('<sup>');
    editor.destroy();
  });

  it('symbol search matches names across subjects', () => {
    expect(searchSymbols('theta').map((s) => s.char)).toEqual(['θ']);
    expect(searchSymbols('arrow').length).toBeGreaterThan(3);
    expect(searchSymbols('')).toEqual([]);
  });
});

describe('Socrates replies', () => {
  it('undoes LaTeX sent with doubled backslashes, leaves normal LaTeX alone', () => {
    expect(undoubleLatex('So \\\\([F]=[MLT^{-2}]\\\\) and \\\\(2\\\\pi\\\\).')).toBe(
      'So \\([F]=[MLT^{-2}]\\) and \\(2\\pi\\).',
    );
    expect(undoubleLatex('\\\\[x^2\\\\]')).toBe('\\[x^2\\]');
    expect(undoubleLatex('Rows: \\(a \\\\ b\\)')).toBe('Rows: \\(a \\\\ b\\)');
    expect(undoubleLatex('No maths here.')).toBe('No maths here.');
  });
});

describe('WrittenAnswerBox', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true });
  });

  it('restores the answer, counts words, inserts √() and symbols from the panel (tabs + search)', async () => {
    const onChange = vi.fn();
    renderWithProviders(<Harness initial="<p>F = <strong>ma</strong></p>" onChange={onChange} />, { exam });
    const editor = await screen.findByRole('textbox', { name: 'Your answer' });
    await waitFor(() => expect(editor).toHaveTextContent('F = ma'));
    expect(screen.getByText('3 / 300 words')).toBeInTheDocument();
    expect(screen.getByRole('toolbar', { name: 'Formatting' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Square root' }));
    await waitFor(() => expect(editor).toHaveTextContent('√()'));

    await userEvent.click(screen.getByRole('button', { name: /Symbols/ }));
    const panel = screen.getByRole('dialog', { name: 'Symbols' });
    expect(within(panel).getByRole('tab', { name: 'Maths' })).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(within(panel).getByRole('tab', { name: 'Physics' }));
    await userEvent.click(within(panel).getByRole('button', { name: /Insert lambda λ/ }));
    await waitFor(() => expect(editor).toHaveTextContent('λ'));
    // Picking a symbol inserts it and closes the panel.
    expect(screen.queryByRole('dialog', { name: 'Symbols' })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: /Symbols/ }));
    const again = screen.getByRole('dialog', { name: 'Symbols' });
    await userEvent.type(within(again).getByRole('searchbox', { name: 'Search symbols' }), 'zzz');
    expect(within(again).getByText(/No symbols match/)).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Symbols' })).toBeNull();

    const last = String(onChange.mock.calls.at(-1)![0]);
    expect(last).toContain('<strong>ma</strong>');
    expect(last).toContain('λ');
  });

  it('upload: a photo of the handwritten answer goes into the answer', async () => {
    server.use(
      http.post(`${API}/api/v4/assessments/answer-images`, () =>
        HttpResponse.json({ success: true, data: { url: 'https://cdn/page.png', public_id: 'p1' } }),
      ),
    );
    const onChange = vi.fn();
    renderWithProviders(<Harness onChange={onChange} />, { exam });
    await screen.findByRole('textbox', { name: 'Your answer' });
    expect(screen.getByRole('button', { name: 'Or upload a photo of your handwritten answer' })).toBeEnabled();
    await userEvent.upload(screen.getByTestId('answer-photo'), new File(['png'], 'page.png', { type: 'image/png' }));
    await waitFor(() => expect(String(onChange.mock.calls.at(-1)?.[0])).toContain('src="https://cdn/page.png"'));
    expect(String(onChange.mock.calls.at(-1)![0])).toContain('alt="Handwritten answer"');
  });

  it('voice: listening → words added (cut at the word limit); mic blocked; could not hear', async () => {
    vi.stubGlobal('MediaRecorder', FakeRecorder);
    const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop: () => undefined }] });
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
    let spoken = 'impulse equals change in momentum';
    server.use(
      http.post(`${API}/api/v4/chat/transcribe`, () => HttpResponse.json({ success: true, data: { text: spoken } })),
    );
    renderWithProviders(<Harness initial="<p>Answer:</p>" wordLimit={4} />, { exam });
    const editor = await screen.findByRole('textbox', { name: 'Your answer' });

    await userEvent.click(screen.getByRole('button', { name: 'Answer by voice' }));
    expect(await screen.findByText('Listening…')).toBeInTheDocument();
    expect(screen.getByText('0:00')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Stop recording' }));
    // 1 word + 3 of the 5 spoken ones fit in 4.
    await waitFor(() => expect(editor).toHaveTextContent('Answer: impulse equals change'));
    expect(screen.getByText('You have reached 4 words')).toBeInTheDocument();
    expect(screen.getByText('4 / 4 words')).toBeInTheDocument();

    getUserMedia.mockRejectedValueOnce(new DOMException('denied', 'NotAllowedError'));
    await userEvent.click(screen.getByRole('button', { name: 'Answer by voice' }));
    expect(await screen.findByText('Microphone access is blocked')).toBeInTheDocument();

    spoken = '';
    await userEvent.click(
      within(screen.getByText('Microphone access is blocked').closest('[role="alert"]') as HTMLElement).getByRole(
        'button',
        { name: 'Try again' },
      ),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Stop recording' }));
    expect(await screen.findByText("We couldn't hear you")).toBeInTheDocument();
    expect(screen.queryByText('Microphone access is blocked')).toBeNull();
  });
});
