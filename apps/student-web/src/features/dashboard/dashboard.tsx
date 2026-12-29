'use client';

import { cx } from '@prepzy/design-system';
import type { ComponentType } from 'react';
import type { ExamCategory } from '@/shared/config/exams';
import { ConceptSpotlight } from '@/features/concept-spotlight';
import { ContinueLearningRow } from '@/features/my-books';
import { AdvantageOfferPopup } from './advantage-offer';
import { AdvantageSubjects, AdvantageWelcome } from './advantage-widgets';
import { TodayScreen } from '@/features/crash-course/ui';
import { ContinueLearning, SubjectListing as MySubjects } from '@/features/learn/ui';
import { SyllabusCards } from '@/features/syllabus/ui';
import { useExam } from '@/shared/hooks/use-exam';
import { ContinueAssessment, LinkParentCard, ReferEarnTeaser, SolverDiscovery } from './board-widgets';
import { ChooseYourPlan, GetReadyExam } from './free-widgets';
import { CompetitiveHeroRow } from './competitive-hero-row';
import { DashboardHeroRow } from './hero-row';
import { Divider, NeetWelcome, PracticeRow, SubjectProgressCards } from './competitive-widgets';
import { CuetAskSocrates, CuetDpps, CuetPhoneDpps, CuetSubjects, CuetWelcome } from './cuet-widgets';
import { HowYouFare, PerformanceOverview } from './performance-widgets';

export interface DashboardLayout {
  className: string;
  columns: { className: string; widgets: ComponentType[] }[];
}

/**
 * Dashboard layout per exam category (the previous app's compositions). Reorder or add widgets here;
 * no page code changes.
 */
export const DASHBOARD_WIDGETS: Record<ExamCategory, DashboardLayout> = {
  board: {
    className: 'flex w-full flex-col gap-5 md:flex-row',
    columns: [
      {
        className: 'flex w-full min-w-0 flex-col gap-[30px] md:w-[70%] md:gap-10',
        // GetReadyExam and ChooseYourPlan render only for a student without an active plan;
        // MySubjects then shows "My Free Courses".
        widgets: [
          DashboardHeroRow,
          ContinueLearning,
          ContinueAssessment,
          MySubjects,
          GetReadyExam,
          HowYouFare,
          ChooseYourPlan,
        ],
      },
      {
        className: 'flex w-full min-w-0 flex-col gap-5 md:w-[30%]',
        // AdvantageOfferPopup: the "New on Prepzy" Prepzy Advantage popup (a dialog, at most once a day).
        widgets: [SolverDiscovery, LinkParentCard, ReferEarnTeaser, SyllabusCards, AdvantageOfferPopup],
      },
    ],
  },
  competitive: {
    className: 'flex w-full flex-col items-start gap-2 md:flex-row',
    columns: [
      { className: 'w-full md:w-auto', widgets: [NeetWelcome] },
      {
        className: 'flex w-full min-w-0 flex-col items-start gap-6',
        // CompetitiveHeroRow: plan + diagnostic / study plan cards, above the subjects (previous NEET dashboard).
        widgets: [CompetitiveHeroRow, SubjectProgressCards, Divider, PracticeRow, Divider, PerformanceOverview],
      },
    ],
  },
  // Prepzy Advantage (Figma 01.1 first-time user, 02.x returning): welcome banner, Continue learning (only once a
  // chapter was opened), Your subjects, and the 479px Concept spotlight column (under them on phones).
  'prepzy-advantage': {
    className: 'flex w-full flex-col gap-6 lg:flex-row lg:items-start',
    columns: [
      {
        className: 'flex w-full min-w-0 flex-1 flex-col gap-5',
        widgets: [AdvantageWelcome, ContinueLearningRow, AdvantageSubjects],
      },
      { className: 'flex w-full min-w-0 flex-col lg:w-[479px] lg:shrink-0', widgets: [ConceptSpotlight] },
    ],
  },
  // Crash course: Today (plan header, week, today's sessions, catch up, marks, tests, plan card) is one screen.
  'crash-course': { className: 'w-full', columns: [{ className: 'w-full min-w-0', widgets: [TodayScreen] }] },
};

/** Exams whose dashboard differs from their category's, by exam_slice. */
export const EXAM_DASHBOARDS: Record<string, DashboardLayout> = {
  // NEET's plan cards and progress with CUET's welcome, subjects, DPPs and Socrates (phones: DPPs first).
  'cuet-ug': {
    className: 'flex w-full flex-col items-start gap-2 lg:flex-row lg:gap-6',
    columns: [
      { className: 'w-full lg:w-[300px] lg:shrink-0 min-[1440px]:w-[408px]', widgets: [CuetWelcome] },
      {
        className: 'flex w-full min-w-0 flex-col gap-6 md:gap-10',
        widgets: [CompetitiveHeroRow, CuetPhoneDpps, CuetSubjects, CuetDpps, CuetAskSocrates, PerformanceOverview],
      },
    ],
  },
};

export function Dashboard() {
  const exam = useExam();
  const layout = EXAM_DASHBOARDS[exam.examSlice.toLowerCase()] ?? DASHBOARD_WIDGETS[exam.category];
  return (
    <div className={cx(layout.className)}>
      {layout.columns.map((column, index) => (
        // Columns and widgets are static per category, so their positions are stable keys.
        <div key={index} className={column.className}>
          {column.widgets.map((Widget, position) => (
            <Widget key={position} />
          ))}
        </div>
      ))}
    </div>
  );
}
