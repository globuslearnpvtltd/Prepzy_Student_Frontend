import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { useAtlas } from '@/features/assistant';
import { usePlanSelection } from '@/features/auth';
import { useFeatureRestrictedDialog } from '@/features/feature-access';
import { isNavLocked } from '@/shared/config/navigation';
import { restrictFeatures } from '@/test/feature-access';
import { catalogExams, examDesignFor, getExam } from '@/shared/config/exams';
import { routes } from '@/shared/config/routes';
import { apiClient } from '@/shared/lib/api-client';
import { useExam } from '@/shared/hooks/use-exam';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { navigation } from '@/test/setup';
import { formatPhone, resetMenuDot } from './account-menu';
import { CompetitiveTabBar, hasTabBar, remainingPercent, resolveDailyPractice } from './competitive-navigation';
import { AccountFrame, AppChrome, ExamFrame } from './exam-shell';
import { LimitDialog } from './limit-dialog';
import { useMobileNav } from './mobile-nav-store';
import { SectionPlaceholder } from './section-placeholder';
import { shellApi, subjectLabel } from './shell-api';
import { testExam } from '@/test/exams';

const purchased = (...exams: [string, string][]) =>
  http.get(`${API}/api/v4/student/exams/purchased`, () =>
    HttpResponse.json({
      success: true,
      data: { exams: exams.map(([slice, name], i) => ({ exam_id: i + 1, exam_slice: slice, exam_name: name })) },
    }),
  );

const account = http.get(`${API}/api/v4/student/account`, () =>
  HttpResponse.json({
    success: true,
    data: {
      account_id: 1,
      first_name: 'Asha',
      last_name: 'Rao',
      phone: '+919876543210',
      language: { id: 1, name: 'english' },
    },
  }),
);
const languages = http.get(`${API}/api/v4/languages`, () =>
  HttpResponse.json({
    success: true,
    data: [
      { id: 1, name: 'english' },
      { id: 2, name: 'hindi' },
    ],
  }),
);
// The mediums CBSE (exam 1) offers: both.
const examLanguages = http.get(`${API}/api/v4/languages/board/1`, () =>
  HttpResponse.json({
    success: true,
    data: [
      { id: 1, name: 'english' },
      { id: 2, name: 'hindi' },
    ],
  }),
);

type RawPlan = Record<string, unknown>;
const boardPlan = (extra: RawPlan = {}): RawPlan => ({
  plan_id: 1,
  class_id: 12,
  class_name: 'CLASS 12',
  stream_name: 'PCB',
  duration_months: 12,
  expiry_date: '2027-05-01',
  status: 'active',
  ...extra,
});
const plans = (...rows: RawPlan[]) =>
  http.get(`${API}/api/v4/student/plans/active`, () => HttpResponse.json({ success: true, data: { plans: rows } }));
/** Plans per exam (the purchased() helper numbers exams 1, 2 … in order). */
const plansByExam = (rows: Record<number, RawPlan[]>) =>
  http.get(`${API}/api/v4/student/plans/active`, ({ request }) =>
    HttpResponse.json({
      success: true,
      data: { plans: rows[Number(new URL(request.url).searchParams.get('exam_id'))] ?? [] },
    }),
  );
const studyPlan = (hasPlan: boolean) =>
  http.get(`${API}/api/v4/study-plan/:category/:examId/classes/:classId/status`, () =>
    HttpResponse.json({ success: true, data: { has_plan: hasPlan } }),
  );

function renderShell(slug: 'cbse' | 'neet') {
  return renderWithProviders(
    <ExamFrame design={getExam(slug)!}>
      <AppChrome>
        <p>Page</p>
      </AppChrome>
    </ExamFrame>,
  );
}

beforeEach(() => {
  localStorage.clear();
  resetMenuDot();
  usePlanSelection.setState({ planId: null });
  useMobileNav.setState({ open: false });
});

describe('ExamFrame access check', () => {
  it("opens a DB-only exam (no registry entry) with its category's design and the backend's exam id", async () => {
    server.use(
      http.get(`${API}/api/v4/exams`, () =>
        HttpResponse.json({
          success: true,
          data: [{ exam_id: 9, exam_name: 'JEE Main', exam_slice: 'jee-main', category: 'competitive' }],
        }),
      ),
      purchased(['jee-main', 'JEE Main']),
    );
    const design = examDesignFor({ examSlice: 'jee-main', name: 'JEE Main', category: 'competitive' })!;
    const Probe = () => {
      const exam = useExam();
      return <p>{`${exam.slug}:${exam.examId}:${exam.label}`}</p>;
    };
    const { container } = renderWithProviders(
      <ExamFrame design={design}>
        <Probe />
      </ExamFrame>,
    );
    expect(await screen.findByText('jee-main:9:JEE Main')).toBeInTheDocument();
    expect(container.querySelector('[data-theme="competitive"]')).not.toBeNull();
    expect(document.cookie).toContain('prepzy_exam=jee-main');
  });

  it('says a DB-only exam is unavailable once it is switched off', async () => {
    server.use(http.get(`${API}/api/v4/exams`, () => HttpResponse.json({ success: true, data: [] })));
    renderWithProviders(
      <ExamFrame design={examDesignFor({ examSlice: 'icse', name: 'ICSE', category: 'board' })!}>
        <p>Dashboard content</p>
      </ExamFrame>,
    );
    expect(await screen.findByRole('heading', { name: "ICSE isn't available right now" })).toBeInTheDocument();
  });

  it('renders the page when the student owns the exam, with the exam theme', async () => {
    server.use(purchased(['cbse', 'CBSE']));
    const { container } = renderWithProviders(
      <ExamFrame design={getExam('cbse')!}>
        <p>Dashboard content</p>
      </ExamFrame>,
    );
    expect(await screen.findByText('Dashboard content')).toBeInTheDocument();
    expect(container.querySelector('[data-theme="board"]')).not.toBeNull();
    expect(document.cookie).toContain('prepzy_exam=cbse');
  });

  it('sends a student without a plan for this exam straight to its purchase page', async () => {
    server.use(purchased(['neet-ug', 'NEET-UG']));
    renderWithProviders(
      <ExamFrame design={getExam('cbse')!}>
        <p>Dashboard content</p>
      </ExamFrame>,
    );
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/purchase?exam=cbse'));
    expect(screen.queryByText('Dashboard content')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does the same for a crash course the student has no plan of, and keeps their saved exam', async () => {
    document.cookie = 'prepzy_exam=cbse; path=/';
    server.use(
      http.get(`${API}/api/v4/exams`, () =>
        HttpResponse.json({
          success: true,
          data: [
            { exam_id: 1, exam_name: 'CBSE', exam_slice: 'cbse', category: 'board' },
            { exam_id: 7, exam_name: 'CBSE Crash Course', exam_slice: 'cbse-crash-course', category: 'crash-course' },
          ],
        }),
      ),
      purchased(['cbse', 'CBSE']),
    );
    const design = examDesignFor({
      examSlice: 'cbse-crash-course',
      name: 'CBSE Crash Course',
      category: 'crash-course',
    })!;
    navigation.searchParams = new URLSearchParams('class_id=31');
    renderWithProviders(
      <ExamFrame design={design}>
        <p>Today page</p>
      </ExamFrame>,
    );
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/purchase?exam=cbse-crash-course&CLASSID=31'));
    expect(screen.queryByText('Today page')).not.toBeInTheDocument();
    // Browsing an exam without a plan doesn't change the student's saved exam.
    expect(document.cookie).toContain('prepzy_exam=cbse');
    expect(document.cookie).not.toContain('prepzy_exam=cbse-crash-course');
  });

  it("a website link's class: switches to the student's plan of it, else opens its purchase page", async () => {
    navigation.pathname = '/cbse/dashboard';
    navigation.searchParams = new URLSearchParams('class_id=12&ref=x');
    server.use(purchased(['cbse', 'CBSE']), plans(boardPlan({ plan_id: 4, class_id: 12 })));
    const { unmount } = renderWithProviders(
      <ExamFrame design={getExam('cbse')!}>
        <p>Dashboard content</p>
      </ExamFrame>,
    );
    expect(await screen.findByText('Dashboard content')).toBeInTheDocument();
    await waitFor(() => expect(usePlanSelection.getState().planId).toBe(4));
    expect(navigation.replace).toHaveBeenCalledWith('/cbse/dashboard?ref=x', { scroll: false });
    unmount();

    navigation.replace.mockClear();
    navigation.searchParams = new URLSearchParams('class_id=10');
    renderWithProviders(
      <ExamFrame design={getExam('cbse')!}>
        <p>Dashboard content</p>
      </ExamFrame>,
    );
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/purchase?exam=cbse&CLASSID=10'));
    expect(screen.queryByText('Dashboard content')).not.toBeInTheDocument();
  });

  it("a competitive link's target year: a plan of another year opens the purchase page with that year", async () => {
    navigation.searchParams = new URLSearchParams('class_id=20&target_year=2028');
    server.use(purchased(['neet-ug', 'NEET-UG']), plans(boardPlan({ plan_id: 5, class_id: 20, year: 2027 })));
    renderWithProviders(
      <ExamFrame design={getExam('neet')!}>
        <p>Dashboard content</p>
      </ExamFrame>,
    );
    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith('/purchase?exam=neet&CLASSID=20&target_year=2028'),
    );
  });
});

describe('board shell', () => {
  beforeEach(() => {
    navigation.pathname = '/cbse/dashboard';
  });

  it('shows the labelled sidebar, the goals pill (no header links, no class switcher) and the active plan card', async () => {
    server.use(purchased(['cbse', 'CBSE']), account, plans(boardPlan()), studyPlan(false));
    renderShell('cbse');
    await screen.findByText('Page');

    const [sidebar, bottomBar] = screen.getAllByRole('navigation', { name: 'Main' });
    expect(within(sidebar!).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
    expect(await within(sidebar!).findByRole('link', { name: 'Learn' })).toHaveAttribute('href', '/cbse/learn');
    expect(within(sidebar!).getByRole('link', { name: 'Refer & Earn' })).toHaveAttribute(
      'href',
      '/cbse/refer-and-earn',
    );
    // No study plan yet: Study Plan is locked and not a link.
    expect(within(sidebar!).queryByRole('link', { name: /Study Plan/ })).not.toBeInTheDocument();
    expect(within(sidebar!).getByText('Study Plan').closest('[aria-disabled]')).not.toBeNull();

    // One header for every exam: no Dashboard / Courses links, the "{Exam} · {Class}" pill instead.
    expect(screen.queryByRole('navigation', { name: 'Header' })).not.toBeInTheDocument();
    const header = screen.getByRole('banner');
    expect(within(header).queryByRole('link', { name: 'Courses' })).not.toBeInTheDocument();
    // The Dashboard pill right of the goals pill, current on the dashboard.
    expect(within(header).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/cbse/dashboard');
    expect(within(header).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
    const [pill] = await within(header).findAllByRole('button', { name: 'My goals: CBSE · Class 12 PCB' });
    expect(pill).toBeInTheDocument();
    // The class is picked from the pill, not the sidebar.
    expect(screen.queryByRole('button', { name: /Switch class/ })).not.toBeInTheDocument();
    expect(screen.queryByText('MY PLANS')).not.toBeInTheDocument();

    expect(await screen.findByRole('link', { name: 'Active plan: CLASS 12 (PCB) Topper. Manage' })).toHaveAttribute(
      'href',
      '/manage-plans',
    );
    expect(screen.getByText('Expires 1 May 2027')).toBeInTheDocument();

    // Mobile bottom bar: four sections and the raised Ask button.
    expect(
      within(bottomBar!)
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual(['Dashboard', 'Learn', 'Assessments', 'Notes']);
    // The raised Ask button opens the Atlas / Socrates sheet.
    await userEvent.click(within(bottomBar!).getByRole('button', { name: 'Ask a question' }));
    expect(await screen.findByRole('dialog', { name: 'Have a Question/Problem?' })).toBeInTheDocument();
  });

  it('locks Learn, Assessments, Notes and Study Plan without a plan', async () => {
    server.use(purchased(['cbse', 'CBSE']), account, plans(), studyPlan(true));
    renderShell('cbse');
    await screen.findByText('Page');
    const [sidebar] = screen.getAllByRole('navigation', { name: 'Main' });
    await waitFor(() => expect(within(sidebar!).getAllByLabelText('Locked')).toHaveLength(4));
    expect(within(sidebar!).queryByRole('link', { name: /Learn/ })).not.toBeInTheDocument();
    expect(screen.getAllByText('Free User').length).toBeGreaterThan(0);
  });

  it('unlocks Study Plan when the student has one', async () => {
    server.use(purchased(['cbse', 'CBSE']), account, plans(boardPlan()), studyPlan(true));
    renderShell('cbse');
    await screen.findByText('Page');
    const [sidebar] = screen.getAllByRole('navigation', { name: 'Main' });
    expect(await within(sidebar!).findByRole('link', { name: 'Study Plan' })).toHaveAttribute(
      'href',
      '/cbse/study-plan',
    );
  });

  const goalPlans = plansByExam({
    1: [
      boardPlan(),
      boardPlan({
        plan_id: 2,
        class_id: 11,
        class_name: 'CLASS 11',
        stream_name: '',
        duration_months: 0,
        expiry_date: null,
      }),
      boardPlan({ plan_id: 3, class_id: 10, class_name: 'CLASS 10', stream_name: '', status: 'expired' }),
    ],
    2: [
      boardPlan({
        plan_id: 7,
        exam_id: 2,
        class_id: 20,
        class_name: 'CLASS 12',
        stream_name: '',
        duration_months: 0,
        expiry_date: null,
      }),
    ],
  });

  it('lists every goal grouped by exam in the goals menu, the current one checked, and switches class', async () => {
    server.use(purchased(['cbse', 'CBSE'], ['neet-ug', 'NEET-UG']), account, studyPlan(false), goalPlans);
    renderShell('cbse');
    const [pill] = await screen.findAllByRole('button', { name: 'My goals: CBSE · Class 12 PCB' });
    await userEvent.click(pill!);
    const menu = await screen.findByRole('menu', { name: /My goals/ });

    const cbse = within(menu).getByRole('group', { name: 'CBSE' });
    expect(
      within(cbse)
        .getAllByRole('menuitem')
        .map((i) => i.getAttribute('aria-label')),
    ).toEqual([
      'CBSE Class 12 PCB, Topper plan · Valid till 1 May 2027, current goal',
      'CBSE Class 11, Basic plan',
      'CBSE Class 10, Topper plan · Valid till 1 May 2027 · expired',
    ]);
    expect(within(cbse).getByRole('menuitem', { name: /Class 12 PCB/ })).toHaveAttribute('aria-current', 'true');
    // Expired plans are listed but can't be switched to.
    expect(within(cbse).getByRole('menuitem', { name: /Class 10/ })).toHaveAttribute('data-disabled');
    const neet = within(menu).getByRole('group', { name: 'NEET-UG' });
    expect(within(neet).getByRole('menuitem', { name: 'NEET-UG Class 12, Basic plan' })).toBeInTheDocument();

    expect(within(menu).getByRole('menuitem', { name: 'Manage plans' })).toHaveAttribute('href', '/manage-plans');
    expect(within(menu).getByRole('menuitem', { name: 'Add another goal' })).toHaveAttribute(
      'href',
      '/purchase?exam=cbse',
    );

    await userEvent.click(within(cbse).getByRole('menuitem', { name: /Class 11/ }));
    expect(localStorage.getItem('selectedPlanId')).toBe('2');
    expect(navigation.push).toHaveBeenCalledWith('/cbse/dashboard');
    expect((await screen.findAllByRole('button', { name: 'My goals: CBSE · Class 11' })).length).toBeGreaterThan(0);
  });

  it('switches exam from the goals menu', async () => {
    server.use(purchased(['cbse', 'CBSE'], ['neet-ug', 'NEET-UG']), account, studyPlan(false), goalPlans);
    renderShell('cbse');
    const [pill] = await screen.findAllByRole('button', { name: /My goals/ });
    await userEvent.click(pill!);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'NEET-UG Class 12, Basic plan' }));
    expect(localStorage.getItem('selectedPlanId')).toBe('7');
    expect(navigation.push).toHaveBeenCalledWith('/neet/dashboard');
  });

  it('opens the goals bottom sheet on mobile and closes it on Escape, the close button and selection', async () => {
    server.use(purchased(['cbse', 'CBSE'], ['neet-ug', 'NEET-UG']), account, studyPlan(false), goalPlans);
    renderShell('cbse');
    const pills = await screen.findAllByRole('button', { name: 'My goals: CBSE · Class 12 PCB' });
    const mobilePill = pills[1]!;
    expect(mobilePill).toHaveAttribute('aria-haspopup', 'dialog');

    await userEvent.click(mobilePill);
    let sheet = await screen.findByRole('dialog', { name: 'My goals' });
    expect(
      within(sheet)
        .getAllByRole('heading')
        .map((h) => h.textContent),
    ).toEqual(['My goals', 'CBSE', 'NEET-UG']);
    expect(within(sheet).getByRole('button', { name: /Class 12 PCB/ })).toHaveAttribute('aria-current', 'true');
    expect(within(sheet).getByRole('button', { name: /Class 10/ })).toBeDisabled();
    expect(within(sheet).getByRole('link', { name: 'Manage plans' })).toHaveAttribute('href', '/manage-plans');
    expect(within(sheet).getByRole('link', { name: 'Add another goal' })).toHaveAttribute(
      'href',
      '/purchase?exam=cbse',
    );
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'My goals' })).not.toBeInTheDocument());

    await userEvent.click(mobilePill);
    await userEvent.click(
      within(await screen.findByRole('dialog', { name: 'My goals' })).getByRole('button', { name: 'Close' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'My goals' })).not.toBeInTheDocument());

    await userEvent.click(mobilePill);
    sheet = await screen.findByRole('dialog', { name: 'My goals' });
    await userEvent.click(within(sheet).getByRole('button', { name: /Class 11/ }));
    expect(localStorage.getItem('selectedPlanId')).toBe('2');
    expect(navigation.push).toHaveBeenCalledWith('/cbse/dashboard');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'My goals' })).not.toBeInTheDocument());
  });

  it('opens the mobile menu drawer with the account menu and the navigation the bottom bar lacks', async () => {
    server.use(purchased(['cbse', 'CBSE'], ['neet-ug', 'NEET-UG']), account, studyPlan(false), plans(boardPlan()));
    renderShell('cbse');
    // The red "new" dot shows until the menu is opened once.
    await userEvent.click(await screen.findByRole('button', { name: 'Open account menu (new: Medium)' }));
    expect(localStorage.getItem('prepzy:account-menu-seen')).toBe('1');
    const drawer = screen.getByRole('dialog', { name: 'Menu' });
    expect(await within(drawer).findByRole('link', { name: 'My profile: Asha Rao' })).toHaveAttribute(
      'href',
      '/cbse/profile',
    );
    expect(within(drawer).getByText('+91 98765 43210')).toBeInTheDocument();
    expect(within(drawer).getByRole('link', { name: /Manage Plans/ })).toHaveAttribute('href', '/manage-plans');
    // Study Plan and Refer & Earn aren't in the bottom bar, so the drawer keeps them (locks as in the sidebar).
    const more = within(drawer).getByRole('navigation', { name: 'More' });
    expect(within(more).getByRole('link', { name: /Refer & Earn/ })).toHaveAttribute('href', '/cbse/refer-and-earn');
    expect(within(more).getByText('Study Plan').closest('[aria-disabled]')).not.toBeNull();
    expect(within(drawer).getByRole('button', { name: 'Logout' })).toBeInTheDocument();
    expect(within(drawer).queryByText('Delete Account')).not.toBeInTheDocument();
    // Classes and exams switch from the goals pill now.
    expect(within(drawer).queryByRole('button', { name: /CLASS 12/ })).not.toBeInTheDocument();

    await userEvent.click(within(drawer).getByRole('button', { name: 'Close menu' }));
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();

    // Medium: the drawer closes and the change-medium sheet opens.
    server.use(languages, examLanguages);
    await userEvent.click(screen.getByRole('button', { name: 'Open account menu' }));
    await userEvent.click(
      within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('button', { name: 'Medium: English' }),
    );
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
    const sheet = screen.getByRole('dialog', { name: 'Change course medium' });
    expect(await within(sheet).findByRole('radio', { name: 'English (current medium)' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await userEvent.click(within(sheet).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog', { name: 'Change course medium' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open account menu' })).toBeInTheDocument();
  });

  it('suggests topics while typing in the search box', async () => {
    let query = '';
    server.use(
      purchased(['cbse', 'CBSE']),
      account,
      studyPlan(false),
      plans(boardPlan()),
      http.get(`${API}/api/v4/search/board/1/suggestions`, ({ request }) => {
        query = new URL(request.url).search;
        return HttpResponse.json({
          success: true,
          data: {
            suggestions: [
              {
                result_id: 4,
                result_name: 'Electric Charge',
                result_type: 'topic',
                subject_name: 'PHYSICS',
                class_name: 'CLASS 12',
                course_id: 7,
                module_id: 8,
                module_name: null,
                anchor_id: null,
              },
            ],
          },
        });
      }),
    );
    renderShell('cbse');
    await screen.findByText('Page');
    const [box] = screen.getAllByRole('combobox', { name: 'Search topics' });
    await userEvent.type(box!, 'elec');
    const suggestion = await screen.findByRole('option', { name: /electric charge/i }, { timeout: 2000 });
    expect(query).toBe('?q=elec&class_id=12');
    expect(suggestion).toHaveTextContent('Physics');
    expect(suggestion).toHaveTextContent('Topic');
  });

  it('submits the search with the arrow button, which is disabled while the box is empty', async () => {
    server.use(purchased(['cbse', 'CBSE']), account, studyPlan(false), plans(boardPlan()));
    renderShell('cbse');
    await screen.findByText('Page');
    const [arrow] = screen.getAllByRole('button', { name: 'Search' });
    expect(arrow).toBeDisabled();
    const [box] = screen.getAllByRole('combobox', { name: 'Search topics' });
    await userEvent.type(box!, 'elec');
    expect(arrow).toBeEnabled();
    let body: unknown;
    server.use(
      http.post(`${API}/api/v4/search/board/1/lectures`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ success: true, data: { result: null } });
      }),
    );
    await userEvent.click(arrow!);
    expect(await screen.findByText('No matching lesson found')).toBeInTheDocument();
    expect(body).toEqual({ query: 'elec', class_id: 12 });
    expect(navigation.push).not.toHaveBeenCalled();
  });
});

describe('competitive shell', () => {
  beforeEach(() => {
    navigation.pathname = '/neet/mock-tests';
  });

  const neetPlan = plans({
    plan_id: 5,
    exam_id: 2,
    class_id: 20,
    class_name: 'NEET',
    duration_months: 12,
    expiry_date: '2099-05-01',
    status: 'active',
    year: 2027,
    related_exams: '[1]',
  });

  it('shows the icon rail with the plan card and switches exams / logs out from the header', async () => {
    let loggedOut = false;
    server.use(
      purchased(['neet-ug', 'NEET-UG'], ['cbse', 'CBSE']),
      account,
      neetPlan,
      // The plan card names the plan by its purchase's display_name.
      http.get(`${API}/api/v4/billing/competitive/2/purchases`, () =>
        HttpResponse.json({
          success: true,
          data: {
            purchases: [
              {
                purchase_id: 9,
                plan_id: 5,
                duration_months: 12,
                status: 'active',
                display_name: 'Topper NEET-UG 2027 + CBSE',
              },
            ],
          },
        }),
      ),
      http.post(`${API}/api/v4/auth/logout`, () => {
        loggedOut = true;
        return HttpResponse.json({ success: true, message: 'Logged out', data: null });
      }),
    );
    renderShell('neet');
    await screen.findByText('Page');

    const rail = screen.getByRole('navigation', { name: 'Main' });
    expect(within(rail).getByRole('link', { name: 'Mock Tests' })).toHaveAttribute('aria-current', 'page');
    expect(within(rail).getByRole('link', { name: 'Custom Exam' })).toHaveAttribute('href', '/neet/custom-test');
    // Daily Practice opens its list (today's paper + every paper), not today's test.
    expect(within(rail).getByRole('link', { name: 'Daily Practice' })).toHaveAttribute('href', '/neet/daily-practice');
    expect(await screen.findByText('Topper NEET-UG 2027 + CBSE')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage plan' })).toHaveAttribute('href', '/manage-plans');

    const dashboardPill = within(screen.getByRole('banner')).getByRole('link', { name: 'Dashboard' });
    expect(dashboardPill).toHaveAttribute('href', '/neet/dashboard');
    expect(dashboardPill).not.toHaveAttribute('aria-current');
    // Same header as board, but the competitive pill names only the class (no "{Exam} · ").
    expect(screen.queryByRole('navigation', { name: 'Header' })).not.toBeInTheDocument();
    const [pill] = await screen.findAllByRole('button', { name: 'My goals: NEET' });
    await userEvent.click(pill!);
    const goals = await screen.findByRole('menu', { name: /My goals/ });
    expect(within(goals).getByRole('menuitem', { name: /^NEET-UG NEET, Topper plan/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(within(goals).getByRole('group', { name: 'CBSE' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');

    // The account menu: profile row, Medium (NEW), Manage Plans, Logout; the red dot clears once opened.
    expect(screen.getAllByTestId('account-menu-dot')).toHaveLength(2); // desktop and mobile avatars
    await userEvent.click(screen.getByRole('button', { name: 'Account menu (new: Medium)' }));
    const menu = await screen.findByRole('menu', { name: /Account menu/ });
    expect(screen.queryByTestId('account-menu-dot')).not.toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'My profile: Asha Rao' })).toHaveAttribute(
      'href',
      '/neet/profile',
    );
    expect(within(menu).getByText('+91 98765 43210')).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Medium: English' })).toHaveAttribute('aria-haspopup', 'dialog');
    expect(within(menu).getByText('New')).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: /Manage Plans/ })).toHaveAttribute('href', '/manage-plans');
    expect(within(menu).queryByText(/Delete Account|My Plans|Free forever/)).not.toBeInTheDocument();
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Logout' }));
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/login'));
    expect(loggedOut).toBe(true);
  });

  it('opens the navigation drawer from the header; Daily Practice goes to its list and closes it', async () => {
    server.use(purchased(['neet-ug', 'NEET-UG']), account, neetPlan);
    const { container } = renderShell('neet');
    await screen.findByText('Page');
    await userEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    expect(container.querySelector('aside[data-open="true"]')).not.toBeNull();
    const link = screen.getByRole('link', { name: 'Daily Practice' });
    expect(link).toHaveAttribute('href', '/neet/daily-practice');
    await userEvent.click(link);
    expect(container.querySelector('aside[data-open="false"]')).not.toBeNull();
  });

  it('opens the mobile account panel', async () => {
    localStorage.setItem('prepzy:account-menu-seen', '1');
    server.use(purchased(['neet-ug', 'NEET-UG']), account, neetPlan);
    renderShell('neet');
    await userEvent.click(await screen.findByRole('button', { name: 'Open account menu' }));
    const panel = screen.getByRole('dialog', { name: 'Account' });
    expect(await within(panel).findByRole('link', { name: 'My profile: Asha Rao' })).toHaveAttribute(
      'href',
      '/neet/profile',
    );
    expect(within(panel).getByRole('link', { name: /Manage Plans/ })).toHaveAttribute('href', '/manage-plans');
    expect(within(panel).queryByRole('navigation', { name: 'More' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open account menu' }));
    expect(screen.queryByRole('dialog', { name: 'Account' })).not.toBeInTheDocument();
  });
});

describe('CUET phone tab bar', () => {
  const cuet = catalogExams([{ examId: 13, name: 'CUET-UG', examSlice: 'cuet-ug', category: 'competitive' }])[0]!;

  it('is for the exams that have it, by exam_slice', () => {
    expect(hasTabBar(cuet)).toBe(true);
    expect(hasTabBar(testExam('neet'))).toBe(false);
  });

  it('Home · DPPs · Socrates · Tests, and More opens the other sections', async () => {
    navigation.pathname = '/cuet-ug/daily-practice';
    renderWithProviders(<CompetitiveTabBar exam={cuet} />, { exam: cuet });
    const bar = screen.getByRole('navigation', { name: 'Main' });
    expect(within(bar).getByRole('link', { name: 'DPPs' })).toHaveAttribute('aria-current', 'page');
    expect(within(bar).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/cuet-ug/dashboard');
    expect(within(bar).getByRole('link', { name: 'Socrates' })).toHaveAttribute('href', '/cuet-ug/doubt-solver');
    expect(within(bar).getByRole('link', { name: 'Tests' })).toHaveAttribute('href', '/cuet-ug/mock-tests');

    await userEvent.click(within(bar).getByRole('button', { name: 'More' }));
    const sheet = screen.getByRole('dialog', { name: 'More' });
    expect(
      within(sheet)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual([
      '/cuet-ug/notes',
      '/cuet-ug/mock-tests?variant=subject',
      '/cuet-ug/pyq-library',
      '/cuet-ug/custom-test',
      '/cuet-ug/dashboard#performance-title',
    ]);
    await userEvent.click(within(sheet).getByRole('link', { name: /Notes/ }));
    expect(screen.queryByRole('dialog', { name: 'More' })).not.toBeInTheDocument();
  });
});

describe('account menu', () => {
  it('formats Indian phone numbers and keeps others as stored', () => {
    expect(formatPhone('+916303632127')).toBe('+91 63036 32127');
    expect(formatPhone('6303632127')).toBe('+91 63036 32127');
    expect(formatPhone('+44 20 7946 0958')).toBe('+44 20 7946 0958');
    expect(formatPhone('')).toBe('');
  });

  it('changes the medium from the desktop menu: shows the current one, switches, refetches content; no dot once opened before', async () => {
    localStorage.setItem('prepzy:account-menu-seen', '1');
    navigation.pathname = '/cbse/dashboard';
    let saved: unknown = null;
    server.use(
      purchased(['cbse', 'CBSE']),
      account,
      plans(boardPlan()),
      studyPlan(false),
      languages,
      examLanguages,
      http.put(`${API}/api/v4/student/account/language`, async ({ request }) => {
        saved = await request.json();
        return HttpResponse.json({ success: true, data: { language: { id: 2, name: 'hindi' } } });
      }),
    );
    const { queryClient } = renderShell('cbse');
    await screen.findByText('Page');
    expect(screen.queryByTestId('account-menu-dot')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    const menu = await screen.findByRole('menu', { name: 'Account menu' });
    const row = await within(menu).findByRole('menuitem', { name: 'Medium: English' });
    expect(within(row).getByText('New')).toBeInTheDocument();
    expect(within(row).getByText('English')).toBeInTheDocument();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    await userEvent.click(row);
    expect(screen.queryByRole('menu', { name: 'Account menu' })).not.toBeInTheDocument();
    const dialog = screen.getByRole('dialog', { name: 'Change course medium' });
    await userEvent.click(await within(dialog).findByRole('radio', { name: 'हिन्दी' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Switch to हिन्दी' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Change course medium' })).not.toBeInTheDocument());
    // Saved with the exam and class on screen, so the backend checks they offer it.
    expect(saved).toEqual({ language_id: 2, exam_id: 1, class_id: 12 });
    expect(invalidate).toHaveBeenCalledWith({ predicate: expect.any(Function) });
    await userEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    expect(await screen.findByRole('menuitem', { name: 'Medium: हिन्दी' })).toBeInTheDocument();
  });
});

describe('AccountFrame (/manage-plans)', () => {
  afterEach(() => {
    document.cookie = 'prepzy_exam=; path=/; max-age=0';
  });

  it('uses the remembered exam the student owns: its header and pill, no sidebar', async () => {
    document.cookie = 'prepzy_exam=neet; path=/';
    navigation.pathname = '/manage-plans';
    server.use(
      purchased(['cbse', 'CBSE'], ['neet-ug', 'NEET-UG']),
      account,
      plansByExam({ 2: [boardPlan({ plan_id: 7, class_name: 'CLASS 12', stream_name: '' })] }),
    );
    const { container } = renderWithProviders(
      <AccountFrame>
        <p>Plans page</p>
      </AccountFrame>,
    );
    expect(await screen.findByText('Plans page')).toBeInTheDocument();
    expect(container.querySelector('[data-theme="competitive"]')).not.toBeNull();
    expect((await screen.findAllByRole('button', { name: 'My goals: Class 12' })).length).toBeGreaterThan(0);
    // Competitive keeps its mobile navigation drawer, without the desktop rail.
    expect(screen.getByRole('button', { name: 'Open navigation' })).toBeInTheDocument();
    expect(container.querySelector('aside')).toHaveClass('md:hidden');
  });

  it('falls back to the first owned exam (board: no navigation), and to the bare header without exams', async () => {
    document.cookie = 'prepzy_exam=neet; path=/';
    server.use(purchased(['cbse', 'CBSE']), account, plans(boardPlan()));
    const { container, unmount } = renderWithProviders(
      <AccountFrame>
        <p>Plans page</p>
      </AccountFrame>,
    );
    expect(await screen.findByText('Plans page')).toBeInTheDocument();
    expect(container.querySelector('[data-theme="board"]')).not.toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open navigation' })).not.toBeInTheDocument();
    unmount();

    server.use(purchased());
    renderWithProviders(
      <AccountFrame>
        <p>Plans page</p>
      </AccountFrame>,
    );
    expect(await screen.findByText('Plans page')).toBeInTheDocument();
    expect(screen.getByRole('banner')).toBeInTheDocument();
  });
});

describe('daily practice resolution', () => {
  const neet = testExam('neet');
  const live = (dpp: unknown) => () => Promise.resolve(dpp as Awaited<ReturnType<typeof shellApi.liveDpp>>);

  it('opens the result of a submitted paper', async () => {
    const href = await resolveDailyPractice(
      neet,
      live({ dppId: '4', attempt: { status: 'submitted', attemptId: '90' } }),
    );
    expect(href).toBe('/neet/tests/dpp/result/90');
  });

  it("falls back to the latest month's first paper, then to the Daily Practice page", async () => {
    server.use(
      http.get(`${API}/api/v4/assessments/competitive/2/dpp/months`, () =>
        HttpResponse.json({ success: true, data: [{ first_dpp_id: 12 }] }),
      ),
    );
    expect(await resolveDailyPractice(neet, live(null))).toBe('/neet/tests/dpp/12');
    server.use(
      http.get(`${API}/api/v4/assessments/competitive/2/dpp/months`, () =>
        HttpResponse.json({ success: true, data: [] }),
      ),
    );
    expect(await resolveDailyPractice(neet, live(null))).toBe('/neet/daily-practice');
    expect(await resolveDailyPractice(neet, () => Promise.reject(new Error('offline')))).toBe('/neet/daily-practice');
  });

  it('computes how much of the plan is left', () => {
    const now = new Date('2026-11-01').getTime();
    expect(remainingPercent('2027-05-01', 12, now)).toBeCloseTo(49.6, 0);
    expect(remainingPercent('2020-01-01', 12, now)).toBe(0);
    expect(remainingPercent('2027-05-01', 0, now)).toBe(0);
  });
});

describe('shell API', () => {
  it('reads competitive search suggestions and live DPP details', async () => {
    let query = '';
    server.use(
      http.get(`${API}/api/v4/search/competitive/2/suggestions`, ({ request }) => {
        query = new URL(request.url).search;
        return HttpResponse.json({
          success: true,
          data: {
            suggestions: [
              {
                result_name: 'Cell cycle',
                result_type: 'topic',
                module_name: 'Cell Division',
                subject_name: 'NEET-BOTANY',
              },
              {
                result_name: 'Cell cycle',
                result_type: 'topic',
                module_name: 'Cell Division',
                subject_name: 'NEET-BOTANY',
                course_id: 3,
                module_id: 9,
                anchor_id: 'cell cycle',
              },
              {
                result_name: 'Cell Division',
                result_type: 'module',
                module_name: null,
                subject_name: 'NEET-BOTANY',
                course_id: 3,
                module_id: 9,
              },
              {
                result_name: 'Botany',
                result_type: 'course',
                module_name: null,
                subject_name: 'NEET-BOTANY',
                course_id: 3,
                module_id: null,
              },
            ],
          },
        });
      }),
      http.get(`${API}/api/v4/assessments/competitive/2/dpp/live`, () =>
        HttpResponse.json({
          success: true,
          data: {
            dpp: { dpp_id: 9, dpp_name: 'Daily #21' },
            question_count: '15',
            attempted_questions: 4,
            subjects: [{ subject_name: 'NEET-ZOOLOGY' }],
            attempt: { status: 'in_progress', attempt_id: 3 },
          },
        }),
      ),
    );
    const neet = testExam('neet');
    const results = await shellApi.searchSuggestions(neet, `cell${'x'.repeat(200)}`, null);
    expect(query).toBe(`?q=cell${'x'.repeat(96)}`);
    expect(results[0]).toEqual({
      key: '0-Cell cycle',
      kind: 'topic',
      title: 'Cell cycle',
      context: 'in cell division',
      subject: 'Botany',
      subjectName: 'NEET-BOTANY',
      href: null,
    });
    expect(results.map((r) => r.kind)).toEqual(['topic', 'topic', 'chapter', 'course']);
    expect(results.slice(1).map((r) => r.href)).toEqual([
      `${routes.learnModule('neet', 3, 9, 'study-notes')}#cell%20cycle`,
      routes.learnModule('neet', 3, 9, 'video-lectures'),
      routes.learnCourse('neet', 3),
    ]);
    expect(await shellApi.liveDpp(neet)).toEqual({
      dppId: '9',
      name: 'Daily #21',
      day: 21,
      questionCount: 15,
      attempted: 4,
      subjects: ['Zoology'],
      attempt: { status: 'in_progress', attemptId: '3' },
    });
    expect(subjectLabel('NEET-PHYSICS')).toBe('Physics');
  });
});

describe('placeholders', () => {
  it('explains that a section is being moved', () => {
    renderWithProviders(
      <SectionPlaceholder title="Notes" action={{ label: 'Open available tests', href: '/neet/tests' }} />,
    );
    expect(screen.getByRole('heading', { name: 'Notes' })).toBeInTheDocument();
    expect(screen.getByText('This section is being moved to the new app.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open available tests' })).toHaveAttribute('href', '/neet/tests');
  });
});

describe('LimitDialog', () => {
  it('opens with the backend message whenever a request hits a plan limit', async () => {
    server.use(
      http.get(`${API}/api/limited`, () =>
        HttpResponse.json({ message: 'Daily doubt limit reached.' }, { status: 429 }),
      ),
    );
    renderWithProviders(<LimitDialog />);
    await act(() => apiClient.get('/api/limited').catch(() => undefined));
    expect(await screen.findByRole('dialog', { name: 'Limit reached' })).toHaveTextContent(
      'Daily doubt limit reached.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('ExamFrame exam id from the backend', () => {
  function ShowExamId() {
    return <p>exam id {useExam().examId}</p>;
  }

  it('uses the exam_id from /api/v4/exams, not a hard-coded one', async () => {
    server.use(
      http.get(`${API}/api/v4/exams`, () =>
        HttpResponse.json({
          success: true,
          data: [{ exam_id: 41, exam_name: 'CBSE', exam_slice: 'cbse', category: 'board' }],
        }),
      ),
      http.get(`${API}/api/v4/student/exams/purchased`, () =>
        HttpResponse.json({ success: true, data: { exams: [{ exam_id: 41, exam_slice: 'cbse', exam_name: 'CBSE' }] } }),
      ),
    );
    renderWithProviders(
      <ExamFrame design={getExam('cbse')!}>
        <ShowExamId />
      </ExamFrame>,
    );
    expect(await screen.findByText('exam id 41')).toBeInTheDocument();
  });

  it('says so when the backend has no such active exam', async () => {
    server.use(http.get(`${API}/api/v4/exams`, () => HttpResponse.json({ success: true, data: [] })));
    renderWithProviders(
      <ExamFrame design={getExam('cbse')!}>
        <ShowExamId />
      </ExamFrame>,
    );
    expect(await screen.findByText("CBSE isn't available right now")).toBeInTheDocument();
  });
});

describe('institute feature restrictions in the shell', () => {
  beforeEach(() => {
    useFeatureRestrictedDialog.setState({ open: false, feature: null });
  });

  it('board: padlocks restricted sidebar, bottom bar and drawer items, the Ask button and search; clicks explain why', async () => {
    navigation.pathname = '/cbse/dashboard';
    server.use(
      purchased(['cbse', 'CBSE']),
      account,
      plans(boardPlan()),
      studyPlan(true),
      restrictFeatures('notes', 'summary_videos', 'study_plan', 'atlas_chat', 'doubt_solver', 'search'),
    );
    renderShell('cbse');
    await screen.findByText('Page');
    const [sidebar, bottomBar] = screen.getAllByRole('navigation', { name: 'Main' });
    await waitFor(() => expect(within(sidebar!).getAllByLabelText('Not available')).toHaveLength(2));
    expect(within(sidebar!).queryByRole('link', { name: /Notes/ })).not.toBeInTheDocument();
    expect(within(sidebar!).getByRole('link', { name: 'Learn' })).toHaveAttribute('href', '/cbse/learn');
    await userEvent.click(within(sidebar!).getByRole('button', { name: /Study Plan/ }));
    expect(useFeatureRestrictedDialog.getState()).toMatchObject({ open: true, feature: 'study_plan' });

    expect(within(bottomBar!).getAllByRole('link').map((l) => l.textContent)).toEqual(['Dashboard', 'Learn', 'Assessments']);
    await userEvent.click(within(bottomBar!).getByRole('button', { name: /Notes/ }));
    expect(useFeatureRestrictedDialog.getState().feature).toBe('notes');
    // Atlas and Socrates both off: the Ask button explains instead of opening the sheet.
    await userEvent.click(within(bottomBar!).getByRole('button', { name: 'Ask a question' }));
    expect(screen.queryByRole('dialog', { name: 'Have a Question/Problem?' })).not.toBeInTheDocument();
    expect(useFeatureRestrictedDialog.getState().feature).toBe('atlas_chat');

    // Search is off: the box is a locked button.
    const search = screen.getAllByRole('button', { name: 'Search (not available)' })[0]!;
    expect(screen.queryByRole('combobox', { name: 'Search topics' })).not.toBeInTheDocument();
    useFeatureRestrictedDialog.setState({ open: false, feature: null });
    await userEvent.click(search);
    expect(useFeatureRestrictedDialog.getState().feature).toBe('search');

    // Atlas launcher: padlocked, explains instead of opening.
    await userEvent.click(screen.getByRole('button', { name: 'Ask Atlas' }));
    expect(useFeatureRestrictedDialog.getState().feature).toBe('atlas_chat');

    // Drawer: Study Plan locked by the institute.
    await userEvent.click(screen.getByRole('button', { name: /Open account menu/ }));
    const more = within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('navigation', { name: 'More' });
    useFeatureRestrictedDialog.setState({ open: false, feature: null });
    await userEvent.click(within(more).getByRole('button', { name: /Study Plan/ }));
    expect(useFeatureRestrictedDialog.getState().feature).toBe('study_plan');
  });

  it('board: the Ask sheet padlocks the one option the institute switched off', async () => {
    navigation.pathname = '/cbse/dashboard';
    server.use(purchased(['cbse', 'CBSE']), account, plans(boardPlan()), studyPlan(true), restrictFeatures('doubt_solver'));
    renderShell('cbse');
    await screen.findByText('Page');
    const [, bottomBar] = screen.getAllByRole('navigation', { name: 'Main' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ask Atlas' })).toBeInTheDocument());
    await userEvent.click(within(bottomBar!).getByRole('button', { name: 'Ask a question' }));
    const sheet = await screen.findByRole('dialog', { name: 'Have a Question/Problem?' });
    const socrates = within(sheet).getByRole('button', { name: /Socrates/ });
    expect(socrates).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(socrates);
    expect(navigation.push).not.toHaveBeenCalledWith('/cbse/doubt-solver');
    expect(useFeatureRestrictedDialog.getState().feature).toBe('doubt_solver');
  });

  it('ignores ?atlas=1 when Atlas is switched off', async () => {
    navigation.pathname = '/cbse/dashboard';
    navigation.searchParams = new URLSearchParams('atlas=1');
    server.use(purchased(['cbse', 'CBSE']), account, plans(boardPlan()), studyPlan(true), restrictFeatures('atlas_chat'));
    try {
      renderShell('cbse');
      await screen.findByText('Page');
      await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/cbse/dashboard', { scroll: false }));
      expect(useAtlas.getState().open).toBe(false);
      expect(useFeatureRestrictedDialog.getState().open).toBe(false);
    } finally {
      navigation.searchParams = new URLSearchParams();
    }
  });

  it('closes Atlas opened from elsewhere (event, links) and explains why when it is switched off', async () => {
    navigation.pathname = '/cbse/dashboard';
    server.use(purchased(['cbse', 'CBSE']), account, plans(boardPlan()), studyPlan(true), restrictFeatures('atlas_chat'));
    renderShell('cbse');
    await screen.findByText('Page');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ask Atlas' })).toHaveAttribute('aria-disabled', 'true'));
    act(() => useAtlas.getState().openAtlas());
    await waitFor(() => expect(useAtlas.getState().open).toBe(false));
    expect(useFeatureRestrictedDialog.getState()).toMatchObject({ open: true, feature: 'atlas_chat' });
  });

  it('shows "Not available" for a restricted page opened by URL', async () => {
    navigation.pathname = '/cbse/syllabus';
    server.use(purchased(['cbse', 'CBSE']), account, plans(boardPlan()), studyPlan(true), restrictFeatures('syllabus'));
    renderShell('cbse');
    expect(await screen.findByRole('heading', { name: 'Not available' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute('href', '/cbse/dashboard');
    expect(screen.queryByText('Page')).not.toBeInTheDocument();
  });

  it('competitive: padlocks restricted rail items, which open the dialog instead of navigating', async () => {
    navigation.pathname = '/neet/dashboard';
    server.use(
      purchased(['neet-ug', 'NEET-UG']),
      account,
      plans(boardPlan({ class_id: 20, class_name: 'NEET', stream_name: '' })),
      restrictFeatures('mock_exam', 'practice_dpp'),
    );
    renderShell('neet');
    await screen.findByText('Page');
    const [rail] = screen.getAllByRole('navigation', { name: 'Main' });
    await waitFor(() => expect(within(rail!).getAllByLabelText('Not available')).toHaveLength(2));
    expect(within(rail!).queryByRole('link', { name: 'Mock Tests' })).not.toBeInTheDocument();
    expect(within(rail!).getByRole('link', { name: 'PYQ Library' })).toHaveAttribute('href', '/neet/pyq-library');
    await userEvent.click(within(rail!).getByRole('button', { name: 'Daily Practice' }));
    expect(navigation.push).not.toHaveBeenCalled();
    expect(useFeatureRestrictedDialog.getState()).toMatchObject({ open: true, feature: 'practice_dpp' });
  });

  it('locks items by the institute first', () => {
    const access = { hasPlan: false, hasStudyPlan: false, restricted: ['notes' as const] };
    expect(isNavLocked({ lock: 'plan', feature: 'notes' }, access)).toBe('institute');
    expect(isNavLocked({ lock: 'plan', feature: ['notes', 'summary_videos'] }, access)).toBe('plan');
    expect(isNavLocked({ feature: 'search' }, { ...access, hasPlan: true })).toBe(false);
  });
});
describe('Prepzy Advantage shell', () => {
  const advantage = () => ({
    ...examDesignFor({ name: 'Prepzy Advantage', examSlice: 'prepzy-advantage', category: 'prepzy-advantage' })!,
    examId: 11,
  });

  it('shows the floating Atlas on the dashboard only (no Ask sheet)', async () => {
    navigation.pathname = '/prepzy-advantage/my-books';
    server.use(account, plans());
    const { unmount } = renderWithProviders(
      <AppChrome>
        <p>Page</p>
      </AppChrome>,
      { exam: advantage() },
    );
    await screen.findByText('Page');
    expect(screen.queryByRole('button', { name: 'Ask Atlas' })).not.toBeInTheDocument();
    unmount();

    navigation.pathname = '/prepzy-advantage/dashboard';
    renderWithProviders(
      <AppChrome>
        <p>Page</p>
      </AppChrome>,
      { exam: advantage() },
    );
    expect(await screen.findByRole('button', { name: 'Ask Atlas' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ask a question' })).not.toBeInTheDocument();
  });

  it('has the icon rail (md+) and the phone tab bar', async () => {
    navigation.pathname = '/prepzy-advantage/dashboard';
    server.use(account, plans());
    renderWithProviders(
      <AppChrome>
        <p>Page</p>
      </AppChrome>,
      { exam: advantage() },
    );
    await screen.findByText('Page');
    const [rail, tabs, ...others] = screen.getAllByRole('navigation', { name: 'Main' });
    expect(others).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Ask a question' })).not.toBeInTheDocument();
    // No drawer button: phones have the tab bar.
    expect(screen.queryByRole('button', { name: 'Open navigation' })).not.toBeInTheDocument();

    // The icon rail (Figma 455:1911): every page by name, the current one marked; names show when it widens on hover.
    expect(
      within(rail!)
        .getAllByRole('link')
        .map((link) => link.getAttribute('aria-label')),
    ).toEqual(['Dashboard', 'My Books', 'Progress', 'Refer & Earn', 'Ask Socrates']);
    expect(within(rail!).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');

    // Phones (Figma Web + Responsive 650:1035): Home · Books · Socrates · Progress, the current one marked.
    const links = within(tabs!).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Home', '/prepzy-advantage/dashboard'],
      ['Books', '/prepzy-advantage/my-books'],
      ['Socrates', '/prepzy-advantage/doubt-solver'],
      ['Progress', '/prepzy-advantage/progress'],
    ]);
    expect(links[0]).toHaveAttribute('aria-current', 'page');
  });
});
