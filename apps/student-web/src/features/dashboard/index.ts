export { Dashboard, DASHBOARD_WIDGETS } from './dashboard';
export { dashboardApi, formatHours, toActivity, weeklyAverage } from './api';
/** Cards other pages reuse: right column on Learn / Notes, Continue your Assessment on Assessments. */
export { ContinueAssessment, SolverDiscovery } from './board-widgets';
export { SyllabusCards } from '@/features/syllabus/ui';
/** Prepzy Advantage: every subject's card (the "See all" page). */
export { AdvantageAllSubjects } from './advantage-widgets';
/** CUET: every subject's card (the "See all" page), and the subject helpers the Daily DPPs page shares. */
export { CuetAllSubjects, dppHref, SubjectBadge, subjectColors, subjectLabel, subjectLetter } from './cuet-widgets';
