/**
 * The "What you get" table of the Topper offer (design 2026-12-07; also the sign-up welcome screen's "Basic vs Topper limits"). Display copy for the crash-course category: what
 * Basic actually allows is decided by the backend's `feature_limits` rows of the crash exam.
 */
export const TOPPER_COMPARISON: readonly { feature: string; basic: string; topper: string }[] = [
  { feature: 'Summary videos and notes', basic: '1 each a day', topper: 'All' },
  { feature: 'End of chapter questions', basic: '1 set a day', topper: 'All' },
  { feature: 'Chapter-wise PYQs', basic: '1 set a day', topper: 'All' },
  { feature: 'Mock exams', basic: '1 a week', topper: 'All' },
  { feature: 'Previous year exams', basic: 'Not included', topper: 'All' },
  { feature: 'Catch up', basic: 'Not included', topper: 'All' },
  { feature: 'Ask Socrates', basic: '1 a day', topper: '50 a day' },
];
