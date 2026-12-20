import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { navigation } from '@/test/setup';
import { atlasEndpoints, imageSrc, toAnswer, toAvatar, toConversation, toHistory, toMessage } from './api';
import { AtlasHost, hidesAtlas, showsAtlasLauncher } from './components/atlas-host';
import { ChatImage, relativeDay, toChatHtml } from './components/chat-kit';
import { Composer } from './components/composer';
import { LectureAtlas } from './components/lecture-atlas';
import { ReviewChat } from './components/review-chat';
import { openAtlas, useAtlas } from './store';
import { testExam } from '@/test/exams';

const cbse = testExam('cbse');
const neet = testExam('neet');

const plan = http.get(`${API}/api/v4/student/plans/active`, () =>
  HttpResponse.json({
    success: true,
    data: {
      plans: [
        {
          plan_id: 1,
          class_id: 12,
          class_name: 'CLASS 12',
          stream_name: 'PCB',
          duration_months: 12,
          expiry_date: '2099-01-01',
          status: 'active',
        },
      ],
    },
  }),
);
/** v4 chat base of the exam a legacy base belonged to. */
const v4Base = (base: string) => (base.includes('/neet/') ? '/api/v4/chat/competitive/2' : '/api/v4/chat/board/1');
/** The dashboard tutor avatar (v4). */
const avatar = (base: string) =>
  http.get(`${API}${v4Base(base)}/dashboard/avatar`, () =>
    HttpResponse.json({ success: true, data: { avatar: [{ id: 1, name: 'Atlas', image: null }] } }),
  );

const conversation = {
  success: true,
  data: {
    latest_chat: 7,
    conversations: [
      { message_id: 1, text: 'What is inertia?', is_student: 1 },
      { message_id: 2, text: '<p>Inertia is resistance to change in motion.</p>', is_student: 0 },
    ],
  },
};

beforeEach(() => {
  useAtlas.setState({ open: false, expanded: false, askSheet: false });
  navigation.searchParams = new URLSearchParams();
  navigation.pathname = '/cbse/dashboard';
});

describe('assistant api', () => {
  it('picks the v4 chat routes of the exam, and the lecture endpoints per course', () => {
    expect(atlasEndpoints({ category: 'board', examId: 1 }, { kind: 'dashboard' }).send).toBe(
      '/api/v4/chat/board/1/dashboard/messages',
    );
    expect(atlasEndpoints({ category: 'competitive', examId: 2 }, { kind: 'dashboard' }).history).toBe(
      '/api/v4/chat/competitive/2/dashboard/chats',
    );
    const lecture = atlasEndpoints({ category: 'board', examId: 1 }, { kind: 'lecture', courseId: 5 });
    expect(lecture.conversations).toBe('/api/v4/chat/board/1/lectures/5/conversation');
    expect(lecture.messages(9)).toBe('/api/v4/chat/board/1/lectures/5/chats/9/messages');
    expect(lecture.newChat).toBe('/api/v4/chat/board/1/lectures/5/chats');
    expect(lecture.avatar).toBe('/api/v4/chat/board/1/lectures/5/avatar');
  });

  it('normalises messages, conversations, history, answers and avatars', () => {
    expect(
      toMessage({ message_id: 3, text: 'Hi', is_student: 1, image: 'abc', sources: { Book: 'Physics', Class: '' } }),
    ).toMatchObject({
      id: '3',
      fromStudent: true,
      image: 'data:image/png;base64,abc',
      sources: { book: 'Physics', className: null },
    });
    expect(toMessage({ text: 'x', is_student: false, sources: {} }).sources).toBeNull();
    expect(imageSrc('https://cdn/x.png')).toBe('https://cdn/x.png');
    expect(imageSrc('')).toBeNull();
    expect(toConversation(conversation)).toMatchObject({
      chatId: 7,
      messages: [{ fromStudent: true }, { fromStudent: false }],
    });
    expect(toConversation(null)).toEqual({ chatId: null, messages: [] });
    expect(
      toHistory({ data: { chats: [{ chat_id: 4, title: 'Gravity', last_message_at: '2026-01-01' }, { chat_id: 0 }] } }),
    ).toEqual([{ chatId: 4, title: 'Gravity', lastMessageAt: '2026-01-01' }]);
    expect(toAnswer({ success: true, data: { answer: { text: '<p>A</p>', followups: ['Why?', 2] } } })).toMatchObject({
      message: { text: '<p>A</p>', fromStudent: false },
      followups: ['Why?'],
    });
    expect(() => toAnswer({ success: true, data: { answer: { text: '' } } })).toThrow(/couldn't answer/);
    expect(toAvatar({ data: { avatar: [{ name: 'Vedica, Biology tutor', image: 'x.png' }] } })).toEqual({
      name: 'Vedica',
      image: 'x.png',
    });
    expect(toAvatar({})).toBeNull();
  });

  it('keeps line breaks in plain-text replies and escapes them', () => {
    expect(toChatHtml('a < b\nc')).toBe('a &lt; b<br />c');
    expect(toChatHtml('<p>x</p>')).toBe('<p>x</p>');
    // Formulas keep their line breaks (a <br /> inside one stops MathJax) and are escaped, never read as tags.
    expect(toChatHtml('Use\n$$\nF = ma\n$$\ndone')).toBe('Use<br />$$\nF = ma\n$$<br />done');
    expect(toChatHtml('\\[\na<b\n\\]')).toBe('\\[\na&lt;b\n\\]');
    expect(toChatHtml('If $x<y$ and $y>z$\nthen')).toBe('If $x&lt;y$ and $y&gt;z$<br />then');
    const now = new Date('2026-11-07T12:00:00');
    expect(relativeDay('2026-11-07T08:00:00', now)).toBe('Today');
    expect(relativeDay('2026-11-06T08:00:00', now)).toBe('Yesterday');
    expect(relativeDay('2026-11-03T08:00:00', now)).toBe('4 days ago');
    expect(relativeDay(null, now)).toBe('');
  });

  it('hides the dashboard launcher on chapter pages and the solver', () => {
    expect(showsAtlasLauncher('/cbse/dashboard')).toBe(true);
    expect(showsAtlasLauncher('/cbse/learn/3/4/lecture/9')).toBe(false);
    expect(showsAtlasLauncher('/neet/learn/3/4/video-lectures')).toBe(false);
    expect(showsAtlasLauncher('/neet/doubt-solver')).toBe(false);
    // No Atlas on the diagnostic, study plan and custom test pages (user decisions).
    for (const path of [
      '/cbse/diagnostic',
      '/cbse/diagnostic-result',
      '/neet/diagnostic-test/7',
      '/cbse/study-plan',
      '/cbse/study-plan/chapters',
      '/neet/study-plan/create',
      '/cbse/custom-test',
      '/neet/custom-test/create',
    ]) {
      expect(showsAtlasLauncher(path)).toBe(false);
      expect(hidesAtlas(path)).toBe(true);
    }
    expect(hidesAtlas('/cbse/dashboard')).toBe(false);
    expect(hidesAtlas('/cbse/study-planner')).toBe(false);
  });
});

describe('Atlas on the dashboard', () => {
  it('opens from ?atlas=1, shows the latest chat, sends a question and shows follow-ups', async () => {
    let sent: FormData | null = null;
    server.use(
      plan,
      avatar('/api/v1/chat'),
      http.get(`${API}/api/v4/chat/board/1/dashboard/conversation`, () => HttpResponse.json(conversation)),
      http.get(`${API}/api/v4/chat/board/1/dashboard/chats`, () =>
        HttpResponse.json({ success: true, data: { chats: [] } }),
      ),
      http.post(`${API}/api/v4/chat/board/1/dashboard/messages`, async ({ request }) => {
        sent = await request.formData();
        return HttpResponse.json({
          success: true,
          data: { answer: { text: '<p>F equals ma.</p>', followups: ['Give an example'] } },
        });
      }),
    );
    navigation.searchParams = new URLSearchParams('atlas=1&tab=x');
    renderWithProviders(<AtlasHost />, { exam: cbse });

    const panel = await screen.findByRole('dialog', { name: 'Atlas chat' });
    expect(navigation.replace).toHaveBeenCalledWith('/cbse/dashboard?tab=x', { scroll: false });
    expect(await within(panel).findByText('Inertia is resistance to change in motion.')).toBeInTheDocument();

    await userEvent.type(within(panel).getByRole('textbox', { name: 'Ask your Question...' }), 'Second law?{Enter}');
    expect(await within(panel).findByText('F equals ma.')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Give an example' })).toBeInTheDocument();
    expect(sent!.get('text')).toBe('Second law?');
    expect(sent!.get('chat_id')).toBe('7');
    expect(sent!.get('class_id')).toBe('12');

    await userEvent.click(within(panel).getByRole('button', { name: 'Close chat' }));
    expect(screen.queryByRole('dialog', { name: 'Atlas chat' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ask Atlas' })).toBeInTheDocument();
  });

  it('shows the empty state with suggestions, a failed send, history and new chat (NEET API)', async () => {
    let interactions = 0;
    server.use(
      avatar('/api/neet/chat'),
      http.get(`${API}/api/v4/student/plans/active`, () => HttpResponse.json({ success: true, data: { plans: [] } })),
      http.get(`${API}/api/v4/chat/competitive/2/dashboard/conversation`, () =>
        HttpResponse.json({ success: true, data: { latest_chat: 3, conversations: [] } }),
      ),
      http.get(`${API}/api/v4/chat/competitive/2/dashboard/chats`, () =>
        HttpResponse.json({
          success: true,
          data: { chats: [{ chat_id: 2, title: 'Cell division', last_message_at: null }] },
        }),
      ),
      http.get(`${API}/api/v4/chat/competitive/2/dashboard/chats/2/messages`, () =>
        HttpResponse.json({
          success: true,
          data: { conversations: [{ message_id: 9, text: 'Mitosis has four phases.', is_student: 0 }] },
        }),
      ),
      http.post(`${API}/api/v4/chat/competitive/2/dashboard/chats`, () =>
        HttpResponse.json({ success: true, data: { latest_chat: 11 } }),
      ),
      http.post(`${API}/api/v4/chat/competitive/2/dashboard/messages`, () => {
        interactions += 1;
        return HttpResponse.json({ message: 'boom' }, { status: 500 });
      }),
    );
    renderWithProviders(<AtlasHost />, { exam: neet });
    await userEvent.click(screen.getByRole('button', { name: 'Ask Atlas' }));
    const panel = await screen.findByRole('dialog', { name: 'Atlas chat' });
    await userEvent.click(await within(panel).findByRole('button', { name: 'What is photosynthesis?' }));
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Something went wrong');
    expect(interactions).toBe(1);

    await userEvent.click(within(panel).getByRole('button', { name: 'Chat history' }));
    const drawer = await screen.findByRole('dialog', { name: 'Chat history' });
    await userEvent.click(await within(drawer).findByRole('button', { name: /Cell division/ }));
    expect(await within(panel).findByText('Mitosis has four phases.')).toBeInTheDocument();

    await userEvent.click(within(panel).getByRole('button', { name: 'New chat' }));
    expect(await within(panel).findByText('Ask Atlas anything')).toBeInTheDocument();

    expect(within(panel).getByRole('button', { name: 'Talk live with your tutor' })).toBeInTheDocument();
    await userEvent.click(within(panel).getByRole('button', { name: 'Expand' }));
    expect(useAtlas.getState().expanded).toBe(true);
  });

  it('opens from the mobile Ask sheet: Atlas opens the panel, Socrates opens the solver', async () => {
    server.use(
      plan,
      avatar('/api/v1/chat'),
      http.get(`${API}/api/v4/chat/board/1/dashboard/conversation`, () => HttpResponse.json(conversation)),
    );
    renderWithProviders(<AtlasHost />, { exam: cbse });
    act(() => useAtlas.getState().setAskSheet(true));
    const sheet = await screen.findByRole('dialog', { name: 'Have a Question/Problem?' });
    await userEvent.click(within(sheet).getByRole('button', { name: /Socrates/ }));
    expect(navigation.push).toHaveBeenCalledWith('/cbse/doubt-solver');

    act(() => useAtlas.getState().setAskSheet(true));
    await userEvent.click(
      within(await screen.findByRole('dialog', { name: 'Have a Question/Problem?' })).getByRole('button', {
        name: /Atlas/,
      }),
    );
    expect(await screen.findByRole('dialog', { name: 'Atlas chat' })).toBeInTheDocument();
  });

  it('plays the Atlas vs Socrates video from the mobile Ask sheet', async () => {
    server.use(plan, avatar('/api/v1/chat'));
    renderWithProviders(<AtlasHost />, { exam: cbse });
    act(() => useAtlas.getState().setAskSheet(true));
    const sheet = await screen.findByRole('dialog', { name: 'Have a Question/Problem?' });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Not sure? See how they differ' }));
    const video = await screen.findByRole('dialog', { name: 'Atlas and Socrates compared' });
    expect(video.querySelector('video')).toHaveAttribute('src', '/media/socrates-how-it-works.mp4');
  });

  it('opens on the previous app’s window event and from openAtlas()', async () => {
    server.use(
      plan,
      avatar('/api/v1/chat'),
      http.get(`${API}/api/v4/chat/board/1/dashboard/conversation`, () => HttpResponse.json(conversation)),
    );
    renderWithProviders(<AtlasHost />, { exam: cbse });
    act(() => window.dispatchEvent(new Event('prepzy:open-atlas')));
    expect(await screen.findByRole('dialog', { name: 'Atlas chat' })).toBeInTheDocument();
    act(() => useAtlas.getState().close());
    act(() => openAtlas());
    expect(useAtlas.getState().open).toBe(true);
  });
});

describe('lecture tutor', () => {
  it('uses the course-scoped lecture endpoints and the tutor avatar', async () => {
    let sent: FormData | null = null;
    let speech: unknown = null;
    server.use(
      plan,
      http.post(`${API}/api/v4/chat/speech`, async ({ request }) => {
        speech = await request.json();
        return HttpResponse.json({ success: true, data: { audio: { audioContent: 'bXAz' } } });
      }),
      http.get(`${API}/api/v4/chat/board/1/lectures/5/avatar`, () =>
        HttpResponse.json({ success: true, data: { avatar: [{ id: 2, name: 'Vedica', image: null }] } }),
      ),
      http.get(`${API}/api/v4/chat/board/1/lectures/5/conversation`, () =>
        HttpResponse.json({ success: true, data: { latest_chat: 40, conversations: [] } }),
      ),
      http.post(`${API}/api/v4/chat/board/1/lectures/5/messages`, async ({ request }) => {
        sent = await request.formData();
        return HttpResponse.json({ success: true, data: { answer: { text: 'Look at the graph.' } } });
      }),
    );
    renderWithProviders(<LectureAtlas courseId="5" moduleId="6" lectureId="7" />, { exam: cbse });
    await userEvent.click(await screen.findByRole('button', { name: 'Ask Vedica' }));
    const panel = await screen.findByRole('dialog', { name: 'Vedica chat' });
    expect(await within(panel).findByText('Ask Vedica anything')).toBeInTheDocument();
    await userEvent.type(within(panel).getByRole('textbox'), 'Explain slope{Enter}');
    expect(await within(panel).findByText('Look at the graph.')).toBeInTheDocument();
    expect(Object.fromEntries(['module_id', 'lecture_id', 'chat_id', 'avatar'].map((k) => [k, sent!.get(k)]))).toEqual({
      module_id: '6',
      lecture_id: '7',
      chat_id: '40',
      avatar: 'Vedica',
    });

    // Read aloud in the tutor's own voice (its avatar), not Atlas's.
    await userEvent.click(within(panel).getByRole('button', { name: 'Read aloud' }));
    await waitFor(() =>
      expect(speech).toEqual({ audio_text: 'Look at the graph.', identifier: 'lecture', avatar_id: 2 }),
    );
  });
});

const sse = (frames: string[]) =>
  new HttpResponse(
    new ReadableStream({
      start(controller) {
        frames.forEach((f) => controller.enqueue(new TextEncoder().encode(f)));
        controller.close();
      },
    }),
    { headers: { 'content-type': 'text/event-stream' } },
  );

describe('post-submission chat (Discuss with Vedica)', () => {
  const context = {
    assessmentId: 3,
    questionId: 8,
    attemptId: 21,
    questionText: '<p>Define work.</p>',
    marksAwarded: 1,
    totalMarks: 2,
  };

  it('loads the history and streams the reply (board: form data)', async () => {
    let form: FormData | null = null;
    server.use(
      http.get(`${API}/api/v4/chat/board/1/review/3/8/21/messages`, () =>
        HttpResponse.json({
          success: true,
          data: { conversations: [{ message_id: 1, text: 'Earlier question', is_student: 1 }] },
        }),
      ),
      http.post(`${API}/api/v4/chat/board/1/review/3/8/21/messages`, async ({ request }) => {
        form = await request.formData();
        return sse([
          'data: {"token":"Work is "}\n\n',
          'data: {"token":"F·d."}\n\ndata: {"followups":["Units?"]}\n\n',
          'data: [DONE]\n\n',
        ]);
      }),
    );
    renderWithProviders(<ReviewChat context={context} open onClose={() => undefined} />, { exam: cbse });
    expect(await screen.findByText('Earlier question')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox'), 'Why did I lose a mark?{Enter}');
    expect(await screen.findByText('Work is F·d.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Units?' })).toBeInTheDocument();
    expect(form!.get('marks_awarded')).toBe('1');
    expect(form!.get('text')).toBe('Why did I lose a mark?');
  });

  it('has no Stop button and lets the student ask again only once the answer has arrived', async () => {
    let finish: () => void = () => undefined;
    const encoder = new TextEncoder();
    server.use(
      http.get(`${API}/api/v4/chat/board/1/review/3/8/21/messages`, () =>
        HttpResponse.json({ success: true, data: { conversations: [] } }),
      ),
      http.post(
        `${API}/api/v4/chat/board/1/review/3/8/21/messages`,
        () =>
          new HttpResponse(
            new ReadableStream({
              start(controller) {
                controller.enqueue(encoder.encode('data: {"token":"Half an answer"}\n\n'));
                finish = () => {
                  controller.enqueue(encoder.encode('data: [DONE]\n\n'));
                  controller.close();
                };
              },
            }),
            { headers: { 'content-type': 'text/event-stream' } },
          ),
      ),
    );
    renderWithProviders(<ReviewChat context={context} open onClose={() => undefined} />, { exam: cbse });
    await userEvent.type(await screen.findByRole('textbox'), 'Why?{Enter}');
    expect(await screen.findByText('Half an answer')).toBeInTheDocument();
    // answer on the way: no Stop, and nothing can ask the next question
    expect(screen.queryByRole('button', { name: /stop/i })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Send' })).not.toBeInTheDocument();
    act(() => finish());
    await waitFor(() => expect(screen.getByRole('textbox')).toBeEnabled());
  });

  it('sends JSON for NEET and shows an error when the stream fails', async () => {
    let body: unknown = null;
    server.use(
      http.get(`${API}/api/v4/chat/competitive/2/review/3/8/21/messages`, () =>
        HttpResponse.json({ success: true, data: { conversations: [] } }),
      ),
      http.post(`${API}/api/v4/chat/competitive/2/review/3/8/21/messages`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ message: 'down' }, { status: 503 });
      }),
    );
    const onClose = vi.fn();
    renderWithProviders(
      <ReviewChat
        context={{ ...context, options: [{ id: 1, text: 'A' }], correctOptionId: 1 }}
        open
        onClose={onClose}
      />,
      { exam: neet },
    );
    expect(await screen.findByText('Rather talk it through?')).toBeInTheDocument();
    expect(screen.getByText(/Vedica already has your answer and the explanation/)).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox'), 'Explain{Enter}');
    expect(await screen.findByText('Sorry, something went wrong. Please try again.')).toBeInTheDocument();
    expect(body).toMatchObject({ text: 'Explain', correct_option_id: 1 });
    await userEvent.click(screen.getByRole('button', { name: 'Close chat' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('composer', () => {
  it('inserts maths symbols, attaches a photo and sends both', async () => {
    const onSend = vi.fn();
    URL.createObjectURL = vi.fn(() => 'blob:photo');
    URL.revokeObjectURL = vi.fn();
    renderWithProviders(<Composer placeholder="Ask" onSend={onSend} />);
    await userEvent.type(screen.getByRole('textbox', { name: 'Ask' }), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Math symbols' }));
    await userEvent.click(screen.getByRole('button', { name: '√' }));
    const file = new File(['img'], 'q.png', { type: 'image/png' });
    await userEvent.upload(screen.getByTestId('composer-file'), file);
    expect(screen.getByAltText('Attached photo')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSend).toHaveBeenCalledWith('x√', file);
  });

  it('has no pen unless the writing pad is switched on', () => {
    renderWithProviders(<Composer placeholder="Ask" onSend={() => undefined} />);
    expect(screen.queryByRole('button', { name: 'Write by hand' })).not.toBeInTheDocument();
  });

  it('opens the writing pad, steps back on Escape and sends the handwriting as the image', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => new Proxy({}, { get: () => () => undefined, set: () => true }) as never,
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) =>
      callback(new Blob(['png'], { type: 'image/png' })),
    );
    // A saved draft of this chat: one short line.
    sessionStorage.setItem('prepzy-ink:atlas:7', JSON.stringify([[0, [1, 1, 0.5, 20, 20, 0.5]]]));
    const onSend = vi.fn();
    renderWithProviders(<Composer placeholder="Ask" onSend={onSend} allowInk inkDraftKey="atlas:7" />);

    // The draft is attached; a photo can't be added on top of it.
    expect(await screen.findByRole('button', { name: 'Handwriting attached' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add a photo' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Write by hand' }));
    expect(screen.getByRole('toolbar', { name: 'Handwriting tools' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Math symbols' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Bigger writing area' }));
    expect(screen.getByRole('dialog', { name: 'Write your question' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('toolbar', { name: 'Handwriting tools' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith('', expect.objectContaining({ type: 'image/png' })));
    expect(screen.queryByRole('button', { name: 'Handwriting attached' })).not.toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it('shows a small picture of the attached handwriting (the PNG that will be sent)', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => new Proxy({}, { get: () => () => undefined, set: () => true }) as never,
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) =>
      callback(new Blob(['png'], { type: 'image/png' })),
    );
    URL.createObjectURL = vi.fn(() => 'blob:ink');
    URL.revokeObjectURL = vi.fn();
    sessionStorage.setItem('prepzy-ink:p', JSON.stringify([[0, [1, 1, 0.5, 20, 20, 0.5]]]));
    const view = renderWithProviders(
      <Composer placeholder="Ask" onSend={() => undefined} allowInk inkDraftKey="p" inkTitle="Write your answer" />,
    );
    expect(await screen.findByRole('img', { name: 'Your handwriting' })).toHaveAttribute('src', 'blob:ink');
    // Opening the pad hides the picture (the pad shows the writing itself), and the full-screen dialog has its title.
    await userEvent.click(screen.getByRole('button', { name: 'Handwriting attached' }));
    expect(screen.queryByRole('img', { name: 'Your handwriting' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Bigger writing area' }));
    expect(screen.getByRole('dialog', { name: 'Write your answer' })).toBeInTheDocument();
    view.unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:ink');
    vi.restoreAllMocks();
  });

  it('removes attached handwriting', async () => {
    sessionStorage.setItem('prepzy-ink:k', JSON.stringify([[0, [1, 1, 0.5, 20, 20, 0.5]]]));
    renderWithProviders(<Composer placeholder="Ask" onSend={() => undefined} allowInk inkDraftKey="k" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove handwriting' }));
    expect(screen.queryByRole('button', { name: 'Handwriting attached' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add a photo' })).toBeEnabled();
  });

  it('rejects non-images', async () => {
    renderWithProviders(<Composer placeholder="Ask" onSend={() => undefined} />);
    await userEvent.upload(screen.getByTestId('composer-file'), new File(['x'], 'a.pdf', { type: 'application/pdf' }), {
      applyAccept: false,
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Please choose an image file.');
  });

  it('has no mic button (voice is the Live chat only)', () => {
    renderWithProviders(<Composer placeholder="Ask" onSend={() => undefined} onLiveChat={() => undefined} />);
    expect(screen.queryByRole('button', { name: 'Speak your question' })).toBeNull();
  });
});

describe('ChatImage', () => {
  it('shows the picture whole and opens it full size; Escape closes only the viewer', async () => {
    const onPanelKey = vi.fn();
    window.addEventListener('keydown', onPanelKey);
    renderWithProviders(<ChatImage src="https://cdn.test/ink.png" alt="Your picture" />);
    const thumb = screen.getByRole('img', { name: 'Your picture' });
    expect(thumb).toHaveClass('object-contain');
    expect(thumb).not.toHaveClass('object-cover');

    await userEvent.click(screen.getByRole('button', { name: 'Your picture: open full size' }));
    const viewer = screen.getByRole('dialog', { name: 'Your picture' });
    expect(within(viewer).getByRole('img')).toHaveAttribute('src', 'https://cdn.test/ink.png');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onPanelKey).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Your picture: open full size' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('img'));
    expect(screen.getByRole('dialog')).toBeInTheDocument(); // tapping the picture itself keeps it open
    await userEvent.click(screen.getByRole('button', { name: 'Close picture' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    window.removeEventListener('keydown', onPanelKey);
  });
});
