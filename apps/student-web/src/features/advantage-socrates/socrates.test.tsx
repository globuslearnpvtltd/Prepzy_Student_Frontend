import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { examDesignFor, type ExamConfig } from '@/shared/config/exams';
import { navigationFor } from '@/shared/config/navigation';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { navigation } from '@/test/setup';
import { dayGroup, fileSize, titleCase, toDoubt, toDoubts, toHome } from './api';
import { AskSocratesScreen } from './components/socrates-screen';
import { SocratesUsageNote } from './components/usage-note';

// Prepzy Advantage · Ask Socrates (Figma 13.1–13.10).

const advantage: ExamConfig = {
  ...examDesignFor({ name: 'Prepzy Advantage', examSlice: 'prepzy-advantage', category: 'prepzy-advantage' })!,
  examId: 11,
};
const BASE = `${API}/api/v4/dashboard/prepzy-advantage/11/socrates`;
const PICTURE = 'https://res.cloudinary.com/demo/image/upload/q.png';

const HOME = {
  doubt_count: 24,
  subjects: [
    { subject_id: 3, subject_name: 'PHYSICS' },
    { subject_id: 5, subject_name: 'BIOLOGY' },
  ],
  chapter: {
    course_id: 204,
    module_id: 1586,
    number: 5,
    title: "Newton's laws",
    book_title: 'HC Verma',
    subject_id: 3,
    subject_name: 'PHYSICS',
  },
};
const today = new Date().toISOString();
const DOUBTS = {
  doubts: [
    {
      chat_id: 991,
      title: 'Why does a rolling ball stop?',
      preview: "Friction slows it down, it isn't…",
      subject_id: 3,
      subject_name: 'PHYSICS',
      last_message_at: today,
    },
    {
      chat_id: 990,
      title: 'Types of pollination',
      preview: 'Self and cross pollination…',
      subject_id: 5,
      subject_name: 'BIOLOGY',
      last_message_at: today,
    },
  ],
};
const DOUBT = {
  chat: { chat_id: 991, title: 'Contact force between blocks', subject_id: 3, subject_name: 'PHYSICS' },
  messages: [
    {
      message_id: 1,
      from: 'student',
      text: "Solve this step by step. I'm confused about which force to use.",
      images: [PICTURE],
      created_at: today,
    },
    {
      message_id: 2,
      from: 'socrates',
      text: 'Treat both blocks as one body: **a = 2 m/s²**.',
      images: [],
      created_at: today,
    },
  ],
};

const account = http.get(`${API}/api/v4/student/account`, () =>
  HttpResponse.json({ success: true, data: { account_id: 7, first_name: 'Varshika', last_name: 'S' } }),
);
const plans = http.get(`${API}/api/v4/student/plans/active`, () =>
  HttpResponse.json({
    success: true,
    data: {
      plans: [
        {
          plan_id: 25,
          class_id: 4,
          class_name: 'CLASS 11',
          duration_months: 12,
          expiry_date: '2099-01-01',
          status: 'active',
        },
      ],
    },
  }),
);
/** The upload is an XHR with credentials: jsdom checks CORS like a browser (the backend sends these headers). */
const corsHeaders = (request: Request) => ({
  'Access-Control-Allow-Origin': request.headers.get('origin') ?? '*',
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Allow-Methods': 'POST',
  'Access-Control-Allow-Headers': '*',
});
const uploads = (reply: () => { body: unknown; status?: number }) => [
  http.options(
    `${BASE}/uploads`,
    ({ request }) => new HttpResponse(null, { status: 204, headers: corsHeaders(request) }),
  ),
  http.post(`${BASE}/uploads`, ({ request }) => {
    const { body, status } = reply();
    return HttpResponse.json(body as Record<string, unknown>, { status: status ?? 200, headers: corsHeaders(request) });
  }),
];
const home = (data: unknown = HOME) => http.get(BASE, () => HttpResponse.json({ success: true, data }));

beforeAll(() => {
  URL.createObjectURL ??= () => 'blob:preview';
  URL.revokeObjectURL ??= () => undefined;
});
beforeEach(() => {
  navigation.searchParams = new URLSearchParams();
  navigation.push.mockReset();
  server.use(account, plans, home());
});

describe('Ask Socrates helpers', () => {
  it('maps the home, the doubts and a doubt', () => {
    expect(toHome(HOME)).toEqual({
      doubtCount: 24,
      subjects: [
        { id: 3, name: 'PHYSICS' },
        { id: 5, name: 'BIOLOGY' },
      ],
      chapter: {
        courseId: 204,
        moduleId: 1586,
        number: 5,
        title: "Newton's laws",
        subjectId: 3,
        subjectName: 'PHYSICS',
      },
    });
    expect(toHome({ doubt_count: '2', chapter: null })).toEqual({ doubtCount: 2, subjects: [], chapter: null });
    expect(toDoubts(DOUBTS)[1]).toMatchObject({ chatId: 990, subjectName: 'BIOLOGY' });
    expect(toDoubts({ doubts: [{ chat_id: 1, title: '' }] })[0]).toMatchObject({
      title: 'New doubt',
      preview: '',
      subjectId: null,
    });
    const doubt = toDoubt(DOUBT);
    expect(doubt.messages.map((m) => [m.from, m.images.length])).toEqual([
      ['student', 1],
      ['socrates', 0],
    ]);
  });

  it('groups by day, sizes files and title-cases subjects', () => {
    const now = new Date(2026, 11, 1, 18);
    expect(dayGroup(new Date(2026, 11, 1, 9).toISOString(), now)).toBe('Today');
    expect(dayGroup(new Date(2026, 10, 30, 22).toISOString(), now)).toBe('Yesterday');
    expect(dayGroup(new Date(2026, 10, 27).toISOString(), now)).toBe('This week');
    expect(dayGroup(new Date(2026, 9, 1).toISOString(), now)).toBe('Earlier');
    expect(dayGroup(null, now)).toBe('Earlier');
    expect(fileSize(1.2 * 1024 * 1024)).toBe('1.2 MB');
    expect(fileSize(640 * 1024)).toBe('640 KB');
    expect(titleCase('PHYSICS')).toBe('Physics');
  });

  it('Ask Socrates is in the Prepzy Advantage sidebar, after Refer & Earn', () => {
    const items = navigationFor({ category: 'prepzy-advantage' });
    expect(items.map((item) => item.label).slice(-2)).toEqual(['Refer & Earn', 'Ask Socrates']);
    expect(items.find((item) => item.key === 'ask-socrates')?.href('prepzy-advantage')).toBe(
      '/prepzy-advantage/ask-socrates',
    );
  });
});

describe('AskSocratesScreen · home (13.1, 13.3)', () => {
  it('greets the student, shows the doubt count and the chapter chip; starters fill the box', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AskSocratesScreen />, { exam: advantage });

    expect(await screen.findByText('hey Varshika!')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: "What's the doubt today?" })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Your doubts\s*24/ })).toBeInTheDocument();
    expect(await screen.findByText("Ch 5 · Newton's laws")).toBeInTheDocument();
    const send = screen.getByRole('button', { name: 'Send to Socrates' });
    expect(send).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /Quick revision/ }));
    expect(screen.getByRole('textbox', { name: 'Your doubt' })).toHaveValue("Give me 5 key points of Newton's laws");
    expect(send).toBeEnabled();

    await user.click(screen.getByRole('button', { name: "Don't ask about Ch 5 · Newton's laws" }));
    expect(screen.queryByText("Ch 5 · Newton's laws")).toBeNull();
  });

  it('sending starts a doubt with the chapter, opens it and asks Socrates', async () => {
    const user = userEvent.setup();
    let started: unknown = null;
    let asked: unknown = null;
    let askClass: string | null = null;
    server.use(
      http.post(`${BASE}/doubts`, async ({ request }) => {
        started = await request.json();
        return HttpResponse.json({ success: true, data: { chat_id: 992 } });
      }),
      http.post(`${BASE}/doubts/992/ask`, async ({ request }) => {
        asked = await request.json();
        askClass = new URL(request.url).searchParams.get('class_id');
        return HttpResponse.json({ success: true, data: { chat_id: 992, text: 'Here is how…', image: null } });
      }),
      http.get(`${BASE}/doubts/992`, () =>
        HttpResponse.json({ success: true, data: { chat: { chat_id: 992, title: 'x' }, messages: [] } }),
      ),
    );
    renderWithProviders(<AskSocratesScreen />, { exam: advantage });
    await screen.findByText("Ch 5 · Newton's laws");

    await user.type(screen.getByRole('textbox', { name: 'Your doubt' }), 'Why does the 2 kg block move?{Enter}');

    await waitFor(() => expect(asked).not.toBeNull());
    expect(started).toEqual({ subject_id: 3 });
    expect(navigation.push).toHaveBeenCalledWith('/prepzy-advantage/ask-socrates?doubt=992', { scroll: false });
    expect(asked).toEqual({ text: 'Why does the 2 kg block move?', attachments: [], module_id: 1586 });
    expect(askClass).toBe('4');
    expect(screen.getByRole('textbox', { name: 'Your doubt' })).toHaveValue('');
  });

  it("a doubt that can't start (plan limit) shows why and keeps the question", async () => {
    const user = userEvent.setup();
    server.use(
      http.post(`${BASE}/doubts`, () =>
        HttpResponse.json(
          { success: false, code: 'FEATURE_LIMIT_REACHED', message: "You've used all 5 doubts." },
          { status: 429 },
        ),
      ),
    );
    renderWithProviders(<AskSocratesScreen />, { exam: advantage });
    await screen.findByText("Ch 5 · Newton's laws");
    await user.type(screen.getByRole('textbox', { name: 'Your doubt' }), 'Help{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent("You've used all 5 doubts.");
    expect(screen.getByRole('textbox', { name: 'Your doubt' })).toHaveValue('Help');
  });
});

describe('AskSocratesScreen · photos and PDFs (13.4–13.9)', () => {
  it('uploads a photo with progress, then sends it with the question', async () => {
    const user = userEvent.setup();
    let asked: { attachments?: unknown } | null = null;
    server.use(
      ...uploads(() => ({ body: { success: true, data: { url: PICTURE, text: 'A 2 kg block' } } })),
      http.post(`${BASE}/doubts`, () => HttpResponse.json({ success: true, data: { chat_id: 993 } })),
      http.post(`${BASE}/doubts/993/ask`, async ({ request }) => {
        asked = (await request.json()) as { attachments?: unknown };
        return HttpResponse.json({ success: true, data: { chat_id: 993, text: 'Answer', image: null } });
      }),
      http.get(`${BASE}/doubts/993`, () =>
        HttpResponse.json({ success: true, data: { chat: { chat_id: 993 }, messages: [] } }),
      ),
    );
    const { container } = renderWithProviders(<AskSocratesScreen />, { exam: advantage });
    await screen.findByText("Ch 5 · Newton's laws");

    const input = container.querySelector<HTMLInputElement>('input[type="file"][accept="image/*"]')!;
    await user.upload(input, new File(['png'], 'IMG_2041.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByText('Photo added', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText('IMG_2041.jpg')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Your doubt' })).toHaveAttribute(
      'placeholder',
      'Add a note for Socrates (optional)…',
    );

    await user.click(screen.getByRole('button', { name: 'Send to Socrates' }));
    await waitFor(() => expect(asked).not.toBeNull());
    expect(asked!.attachments).toEqual([{ url: PICTURE, text: 'A 2 kg block' }]);
  });

  it('a photo over 10 MB isn\'t uploaded: "Couldn\'t add this photo"', async () => {
    const user = userEvent.setup();
    const { container } = renderWithProviders(<AskSocratesScreen />, { exam: advantage });
    await screen.findByText("Ch 5 · Newton's laws");
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'big.jpg', { type: 'image/jpeg' });
    await user.upload(container.querySelector<HTMLInputElement>('input[type="file"][accept="image/*"]')!, big);
    const card = await screen.findByRole('alert');
    expect(card).toHaveTextContent("Couldn't add this photo");
    expect(card).toHaveTextContent("It's over 10 MB. Try a smaller photo or crop it.");
    expect(within(card).getByRole('button', { name: /Try again/ })).toBeInTheDocument();
    // Nothing to send yet (Figma 13.8): the box keeps its usual placeholder and Send stays off.
    expect(screen.getByRole('button', { name: 'Send to Socrates' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Your doubt' })).toHaveAttribute(
      'placeholder',
      'Type your doubt, paste a question or snap a photo…',
    );
  });

  it('a failed upload shows the reason and Try again uploads it again', async () => {
    const user = userEvent.setup();
    let calls = 0;
    server.use(
      ...uploads(() => {
        calls += 1;
        return calls === 1
          ? {
              body: {
                success: false,
                code: 'PHOTO_UNREADABLE',
                message: "Socrates couldn't read this photo. Try a clearer one.",
              },
              status: 422,
            }
          : { body: { success: true, data: { url: PICTURE, text: 'ok' } } };
      }),
    );
    const { container } = renderWithProviders(<AskSocratesScreen />, { exam: advantage });
    await screen.findByText("Ch 5 · Newton's laws");
    await user.upload(
      container.querySelector<HTMLInputElement>('input[type="file"][accept="image/*"]')!,
      new File(['x'], 'q.jpg', { type: 'image/jpeg' }),
    );
    const card = await screen.findByRole('alert', {}, { timeout: 5000 });
    expect(card).toHaveTextContent("Socrates couldn't read this photo. Try a clearer one.");
    await user.click(within(card).getByRole('button', { name: /Try again/ }));
    expect(await screen.findByText('Photo added', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(calls).toBe(2);
  });
});

describe('AskSocratesScreen · a doubt (13.10) and your doubts (13.2)', () => {
  it('shows the conversation with its chip; a follow-up waits for Socrates, then shows the answer', async () => {
    const user = userEvent.setup();
    navigation.searchParams = new URLSearchParams('doubt=991');
    let answered = false;
    server.use(
      http.get(`${BASE}/doubts/991`, () =>
        HttpResponse.json({
          success: true,
          data: answered
            ? {
                ...DOUBT,
                messages: [
                  ...DOUBT.messages,
                  { message_id: 3, from: 'student', text: 'And the 4 kg block?', images: [], created_at: today },
                  { message_id: 4, from: 'socrates', text: 'It pushes back with 4 N.', images: [], created_at: today },
                ],
              }
            : DOUBT,
        }),
      ),
      http.post(`${BASE}/doubts/991/ask`, async () => {
        answered = true;
        return HttpResponse.json({
          success: true,
          data: { chat_id: 991, text: 'It pushes back with 4 N.', image: null },
        });
      }),
    );
    renderWithProviders(<AskSocratesScreen />, { exam: advantage });

    expect(await screen.findByRole('heading', { name: 'Contact force between blocks' })).toBeInTheDocument();
    expect(await screen.findByText('Physics · Ch 5')).toBeInTheDocument();
    const chat = screen.getByRole('list', { name: 'Your doubt with Socrates' });
    expect(
      within(chat).getByText("Solve this step by step. I'm confused about which force to use."),
    ).toBeInTheDocument();
    expect(within(chat).getByRole('img', { name: 'Your photo 1' })).toHaveAttribute('src', PICTURE);
    expect(await within(chat).findByText(/Treat both blocks as one body/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: "What's the doubt today?" })).toBeNull();

    await user.type(screen.getByRole('textbox', { name: 'Your doubt' }), 'And the 4 kg block?{Enter}');
    expect(await within(chat).findByText(/It pushes back with 4 N/, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(within(chat).getAllByText('And the 4 kg block?')).toHaveLength(1);
  });

  it("Socrates couldn't answer: the question stays with Try again", async () => {
    const user = userEvent.setup();
    navigation.searchParams = new URLSearchParams('doubt=991');
    let calls = 0;
    server.use(
      http.get(`${BASE}/doubts/991`, () => HttpResponse.json({ success: true, data: DOUBT })),
      http.post(`${BASE}/doubts/991/ask`, () => {
        calls += 1;
        return HttpResponse.json(
          {
            success: false,
            code: 'TUTOR_UNAVAILABLE',
            message: "Socrates couldn't answer right now. Please try again.",
          },
          { status: 502 },
        );
      }),
    );
    renderWithProviders(<AskSocratesScreen />, { exam: advantage });
    await screen.findByRole('heading', { name: 'Contact force between blocks' });
    await user.type(screen.getByRole('textbox', { name: 'Your doubt' }), 'Why?{Enter}');
    const alert = await screen.findByRole('alert', {}, { timeout: 5000 });
    expect(alert).toHaveTextContent("Socrates couldn't answer right now. Please try again.");
    await user.click(within(alert).getByRole('button', { name: /Try again/ }));
    await waitFor(() => expect(calls).toBe(2));
  });

  it('Your doubts: grouped by day, filtered by subject and search; a doubt opens it', async () => {
    const user = userEvent.setup();
    server.use(http.get(`${BASE}/doubts`, () => HttpResponse.json({ success: true, data: DOUBTS })));
    renderWithProviders(<AskSocratesScreen />, { exam: advantage });

    await user.click(await screen.findByRole('button', { name: /Your doubts/ }));
    const drawer = screen.getByRole('dialog', { name: 'Your doubts' });
    const todayGroup = await within(drawer).findByRole('region', { name: 'Today' });
    expect(within(todayGroup).getAllByRole('button')).toHaveLength(2);

    await user.click(within(drawer).getByRole('button', { name: 'Biology' }));
    expect(within(drawer).queryByText('Why does a rolling ball stop?')).toBeNull();
    expect(within(drawer).getByText('Types of pollination')).toBeInTheDocument();

    await user.click(within(drawer).getByRole('button', { name: 'All' }));
    await user.type(within(drawer).getByRole('searchbox'), 'friction');
    expect(within(drawer).getByText('Why does a rolling ball stop?')).toBeInTheDocument();
    expect(within(drawer).queryByText('Types of pollination')).toBeNull();

    await user.click(within(drawer).getByText('Why does a rolling ball stop?'));
    expect(navigation.push).toHaveBeenCalledWith('/prepzy-advantage/ask-socrates?doubt=991', { scroll: false });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Escape closes Your doubts', async () => {
    const user = userEvent.setup();
    server.use(http.get(`${BASE}/doubts`, () => HttpResponse.json({ success: true, data: { doubts: [] } })));
    renderWithProviders(<AskSocratesScreen />, { exam: advantage });
    await user.click(await screen.findByRole('button', { name: /Your doubts/ }));
    expect(await screen.findByText('No doubts yet. Ask your first one!')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('SocratesUsageNote (LRN-14: a quiet counter from 80% of the day)', () => {
  const usage = (used: number, limit: number | null) =>
    server.use(http.get(`${BASE}/usage`, () => HttpResponse.json({ success: true, data: { limit, used } })));

  it('stays quiet below 80% and for an unlimited plan', async () => {
    usage(19, 25);
    const { unmount } = renderWithProviders(<SocratesUsageNote />, { exam: advantage });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('status')).toBeNull();
    unmount();

    usage(40, null);
    renderWithProviders(<SocratesUsageNote />, { exam: advantage });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows "N of M used today" from 80%, and "All M used" at the limit', async () => {
    usage(20, 25);
    const { unmount } = renderWithProviders(<SocratesUsageNote />, { exam: advantage });
    expect(await screen.findByRole('status')).toHaveTextContent('20 of 25 Socrates helps used today · resets at 5 AM');
    unmount();

    usage(25, 25);
    renderWithProviders(<SocratesUsageNote />, { exam: advantage });
    expect(await screen.findByRole('status')).toHaveTextContent('All 25 Socrates helps used today · resets at 5 AM');
  });
});
