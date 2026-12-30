'use client';

import { cx } from '@prepzy/design-system';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo } from 'react';
import { ActivityTracker } from '@/features/activity/ui';
import { useAtlas } from '@/features/assistant';
import { AtlasHost } from '@/features/assistant/ui';
import { CrashChrome } from '@/features/crash-course/ui';
import { rememberExam, usePlanSelection, usePlans, usePurchasedExams, type ActivePlan } from '@/features/auth';
import { FeatureRouteGate } from '@/features/feature-access/ui';
import { ExamLanguageSync } from '@/features/language/ui';
import { linkGoal } from '@/shared/config/entry-link';
import { type ExamConfig, type ExamDesign } from '@/shared/config/exams';
import { competitiveChrome } from '@/shared/config/navigation';
import { routes } from '@/shared/config/routes';
import { ExamProvider, useExam } from '@/shared/hooks/use-exam';
import { useExamCatalog } from '@/shared/hooks/use-exam-catalog';
import { userMessage } from '@/shared/lib/errors';
import { AdvantageBottomBar, AdvantageSidebar } from './advantage-navigation';
import { AppHeader } from './app-header';
import { BoardBottomBar, BoardSidebar } from './board-navigation';
import { CompetitiveSidebar, CompetitiveTabBar, hasTabBar } from './competitive-navigation';
import { PageSpinner, StatusScreen } from './status-screens';
import { useAccountExam } from './use-account-exam';

/** Wraps every /[exam]/… page: exam context, the exam's theme and the access check. */
export function ExamFrame({ design: config, children }: { design: ExamDesign; children: React.ReactNode }) {
  const catalog = useExamCatalog();

  // The exam id used for API calls comes from the backend (exam_table), matched by exam_slice and category. Until
  // then (or for an exam that isn't active) only the design is used: the frame shows a spinner or a status screen.
  const fromBackend = catalog.data?.find((e) => e.examSlice === config.examSlice && e.category === config.category);
  const exam = useMemo<ExamConfig>(
    () => (fromBackend ? { ...config, examId: fromBackend.examId } : (config as ExamConfig)),
    [config, fromBackend],
  );

  let content: React.ReactNode;
  if (catalog.isPending) content = <PageSpinner />;
  else if (catalog.isError) {
    content = <StatusScreen title="We couldn't load your exams" description={userMessage(catalog.error)} />;
  } else if (!fromBackend) {
    content = (
      <StatusScreen title={`${config.label} isn't available right now`} description="Please try again later." />
    );
  } else content = <AccessGate exam={exam}>{children}</AccessGate>;

  return (
    <ExamProvider value={exam}>
      <div data-theme={exam.theme} className="bg-canvas min-h-dvh">
        {content}
      </div>
    </ExamProvider>
  );
}

/**
 * Header + navigation for regular pages, per exam category (tests run full-screen without it).
 * - board: labelled 240px sidebar, mobile bottom bar with the raised "Ask" button
 * - competitive: icon rail that expands on hover, mobile drawer from the header's menu button (CUET: a phone tab bar)
 */
export function AppChrome({ children }: { children: React.ReactNode }) {
  const exam = useExam();
  const pathname = usePathname();
  // Crash course: its own header, sidebar, phone bar and the enrolment gate (features/crash-course).
  if (exam.category === 'crash-course') return <CrashChrome>{children}</CrashChrome>;
  if (exam.category === 'competitive') {
    const chrome = competitiveChrome(pathname ?? '');
    const tabBar = hasTabBar(exam);
    return (
      <div className="bg-canvas min-h-dvh">
        <AppHeader exam={exam} category={exam.category} navigation={!tabBar} />
        <div className="flex">
          <CompetitiveSidebar exam={exam} rail={chrome.rail} />
          <main
            id="main"
            className={cx(
              'bg-canvas min-w-0 flex-1',
              chrome.padded && 'p-2.5 md:p-6 lg:p-10',
              tabBar && 'max-md:pb-[100px]',
            )}
          >
            {/* The one page width for padded competitive pages: they fill the space next to the rail (as in the
                previous app), capped and left-aligned on very wide screens. Pages don't add their own max width. */}
            {chrome.padded ? <div className="w-full max-w-[1760px]">{children}</div> : children}
          </main>
        </div>
        {tabBar && <CompetitiveTabBar exam={exam} />}
        <Suspense fallback={null}>
          <AtlasHost />
        </Suspense>
      </div>
    );
  }
  if (exam.category === 'prepzy-advantage') {
    // md+: icon rail that widens on hover (Figma 455:1911), the page after the 120px rail. Phones: the bottom tab bar
    // (Figma Web + Responsive 650:1035), the page above it. Atlas: the CBSE floating Atlas, on the dashboard only.
    // Every Advantage page: the light grey page (neutral-50) under white cards, at every size (user 2026-12-03).
    return (
      <div className="min-h-dvh bg-neutral-50">
        <AppHeader exam={exam} category={exam.category} />
        <AdvantageSidebar exam={exam} />
        <div className="mx-auto w-full max-w-[1440px] pb-[100px] md:pb-[60px]">
          <main id="main" className="m-4 max-w-[1300px] bg-red-500 md:m-5 md:ml-[140px]">
            {children}
          </main>
        </div>
        <AdvantageBottomBar exam={exam} />
        <AdvantageAtlas exam={exam} />
      </div>
    );
  }
  return (
    <div className="bg-surface min-h-dvh">
      <AppHeader exam={exam} category={exam.category} />
      <BoardSidebar exam={exam} />
      <div className="mx-auto w-full max-w-[1440px] pb-[90px] md:pb-[60px]">
        <main id="main" className="m-5 max-w-[1220px] md:ml-[240px]">
          {children}
        </main>
      </div>
      <BoardBottomBar exam={exam} />
      <Suspense fallback={null}>
        <AtlasHost />
      </Suspense>
    </div>
  );
}

/**
 * Prepzy Advantage: the CBSE dashboard Atlas (floating launcher, chat panel, live talk) on the dashboard only (user
 * 2026-12-05). Leaving the dashboard unmounts it, which hangs up (and saves) a live talk; an open panel is closed so it
 * doesn't pop up again on the next visit.
 */
function AdvantageAtlas({ exam }: { exam: ExamConfig }) {
  const onDashboard = usePathname() === routes.dashboard(exam.slug);
  useEffect(() => {
    if (!onDashboard) useAtlas.getState().close();
  }, [onDashboard]);
  if (!onDashboard) return null;
  return (
    <Suspense fallback={null}>
      <AtlasHost />
    </Suspense>
  );
}

/**
 * Account pages outside any exam (/manage-plans): the header of the student's current exam (the remembered one if the
 * student owns it, else their first exam) and no section navigation, as in the previous app. Competitive mobile keeps
 * its navigation drawer (the header's menu button). Without any owned exam: the header alone.
 */
export function AccountFrame({ children }: { children: React.ReactNode }) {
  const { exam, isPending, isError, error } = useAccountExam();

  if (isPending) return <PageSpinner />;
  if (isError) {
    return <StatusScreen title="We couldn't load your account" description={userMessage(error)} />;
  }
  if (!exam) {
    return (
      <div className="bg-canvas min-h-dvh">
        <AppHeader exam={null} category={null} />
        <main id="main">{children}</main>
      </div>
    );
  }
  return (
    <ExamProvider value={exam}>
      <div data-theme={exam.theme} className="bg-canvas min-h-dvh">
        <AppHeader exam={exam} category={exam.category} navigation={exam.category === 'competitive'} />
        {exam.category === 'competitive' && <CompetitiveSidebar exam={exam} rail={false} />}
        <main id="main" className="mx-auto w-full max-w-[1440px]">
          {children}
        </main>
      </div>
    </ExamProvider>
  );
}

type Goal = ReturnType<typeof linkGoal>;

/** The student's active plan that covers a link's class and target year (a plan without a year counts), else null. */
export function planForGoal(plans: ActivePlan[], goal: Goal): ActivePlan | null {
  return (
    plans.find(
      (plan) =>
        plan.status === 'active' &&
        (!goal.classId || plan.classId === goal.classId) &&
        (!goal.targetYear || plan.year === null || plan.year === goal.targetYear),
    ) ?? null
  );
}

/** The purchase page for an exam with a link's class and target year selected. */
export function purchaseFor(exam: Pick<ExamConfig, 'slug'>, goal: Goal): string {
  const query: Record<string, number> = {};
  if (goal.classId) query.CLASSID = goal.classId;
  if (goal.targetYear) query.target_year = goal.targetYear;
  return routes.plansPurchase(exam.slug, query);
}

/**
 * Who may see an exam's pages (user, 2026-12-19). No plan for the exam (a website link, an old bookmark, the default
 * route after login) → straight to the purchase page for that exam, every category, crash course included (it used
 * to show a "No plan purchased" modal). A link naming a class / target year (`?class_id=…&target_year=…`, see
 * shared/config/entry-link.ts) needs an active plan for that class: the goal switcher moves to it and the query is
 * dropped, else the purchase page opens with that class and year selected.
 */
function AccessGate({ exam, children }: { exam: ExamConfig; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const goal = useMemo(() => linkGoal(new URLSearchParams(params.toString())), [params]);
  const linked = goal.classId !== null || goal.targetYear !== null;
  const purchased = usePurchasedExams();
  const owned = purchased.data?.some((p) => p.examSlice === exam.examSlice);
  const plans = usePlans(exam);
  const selectPlan = usePlanSelection((state) => state.select);
  const match = linked && plans.data ? planForGoal(plans.data, goal) : null;
  const deciding = linked && owned === true && plans.isPending;
  const toPurchase = owned === false || (linked && owned === true && !!plans.data && !match);

  useEffect(() => {
    if (toPurchase) router.replace(purchaseFor(exam, goal));
  }, [toPurchase, router, exam, goal]);

  // The link's class is the student's: show it in the goal switcher and drop the link's query from the address.
  useEffect(() => {
    if (!match) return;
    selectPlan(match.planId);
    const rest = new URLSearchParams(params.toString());
    for (const key of ['class_id', 'CLASSID', 'target_year', 'target-year']) rest.delete(key);
    const query = rest.toString();
    router.replace(`${pathname}${query ? `?${query}` : ''}`, { scroll: false });
  }, [match, selectPlan, params, pathname, router]);

  if (purchased.isPending || deciding || toPurchase) return <PageSpinner />;
  if (purchased.isError) {
    return <StatusScreen title="We couldn't load your account" description={userMessage(purchased.error)} />;
  }
  return (
    <>
      <RememberExam slug={exam.slug} />
      <ExamLanguageSync exam={exam} />
      {/* A page the student's institute switched off shows "Not available" instead. */}
      <ActivityTracker />
      <FeatureRouteGate>{children}</FeatureRouteGate>
    </>
  );
}

/**
 * Remembers the exam on screen as the student's current one (the `prepzy_exam` cookie behind / and /login redirects),
 * only once the student owns it: browsing an exam they have no plan for (e.g. from a website link) keeps their goal.
 */
function RememberExam({ slug }: { slug: string }) {
  useEffect(() => rememberExam(slug), [slug]);
  return null;
}
