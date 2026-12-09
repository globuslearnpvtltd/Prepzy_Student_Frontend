import type { CrashState, Item, ItemType, SessionCard, Step } from './api';

/**
 * Words and dates of the crash course screens. Plan dates are IST calendar days ("2026-12-20") from the server; they
 * are read and printed as plain calendar days (UTC in, UTC out), so a browser in any time zone shows the same day.
 */

const DAY_MS = 86_400_000;

/** A plan date as a Date at UTC midnight; null when it isn't a YYYY-MM-DD date. */
export function planDay(iso: string | null | undefined): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options });
const LONG = fmt({ weekday: 'long', day: 'numeric', month: 'short' });
const SHORT = fmt({ day: 'numeric', month: 'short' });
const LONG_MONTH = fmt({ day: 'numeric', month: 'short', year: 'numeric' });
const WEEKDAY = fmt({ weekday: 'short' });
const MONTH = fmt({ month: 'long' });

/** "Sunday, 20 Dec" */
export const longDate = (iso: string) => {
  const date = planDay(iso);
  return date ? LONG.format(date).replace(/^(\w+) /, '$1, ') : '';
};
/** "20 Dec" */
export const shortDate = (iso: string) => {
  const date = planDay(iso);
  return date ? SHORT.format(date) : '';
};
/** "30 Apr 2027" */
export const fullDate = (iso: string) => {
  const date = planDay(iso);
  return date ? LONG_MONTH.format(date) : '';
};
/** "Sun" */
export const weekday = (iso: string) => {
  const date = planDay(iso);
  return date ? WEEKDAY.format(date) : '';
};
/** "Tue 22 Dec" */
export const dayAndDate = (iso: string) => `${weekday(iso)} ${shortDate(iso)}`.trim();
/** "December" */
export const monthName = (iso: string) => {
  const date = planDay(iso);
  return date ? MONTH.format(date) : '';
};
/** Day of the month: 20 */
export const dayOfMonth = (iso: string) => planDay(iso)?.getUTCDate() ?? 0;
/** 0 = Monday … 6 = Sunday (the plan's weeks start on Monday). */
export const mondayIndex = (iso: string) => ((planDay(iso)?.getUTCDay() ?? 1) + 6) % 7;
/** Whole days from `from` to `to` (both plan dates). */
export const daysBetween = (from: string, to: string) => {
  const a = planDay(from);
  const b = planDay(to);
  return a && b ? Math.round((b.getTime() - a.getTime()) / DAY_MS) : 0;
};

/** "14 to 20 Dec"; across months "28 Dec to 3 Jan". */
export function dateRange(start: string, end: string): string {
  const a = planDay(start);
  const b = planDay(end);
  if (!a || !b) return '';
  return a.getUTCMonth() === b.getUTCMonth()
    ? `${a.getUTCDate()} to ${SHORT.format(b)}`
    : `${SHORT.format(a)} to ${SHORT.format(b)}`;
}

/** 118 → "1 hr 58 min"; 45 → "45 min"; 120 → "2 hr". */
export function duration(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) return '';
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  if (!hours) return `${rest} min`;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
}

/** The Today card's "About 2 hours": rounded to half hours above an hour. */
export function aboutTime(minutes: number): string {
  if (minutes <= 0) return '';
  if (minutes < 60) return `About ${Math.round(minutes / 5) * 5 || minutes} min`;
  const hours = Math.round(minutes / 30) / 2;
  return `About ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
}

/** "₹999" */
export const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

const STEP_LABELS: Record<Step, string> = {
  learn: 'Learn',
  practise: 'Practise',
  board_questions: 'Board questions',
  revise: 'Revise',
  paper: 'Paper',
  subject_revise: 'Revision',
};
export const stepLabel = (step: Step) => STEP_LABELS[step];

const COUNT_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];
/** "Three subjects today" */
export const subjectsToday = (count: number) =>
  `${COUNT_WORDS[count] ?? count} ${count === 1 ? 'subject' : 'subjects'} today`;

/** "Maths · Board questions" */
export const sessionKicker = (session: Pick<SessionCard, 'subject' | 'step'>) =>
  `${session.subject.name} · ${stepLabel(session.step)}`;

/** "38 previous-year questions · about 40 min" */
export const sessionDetail = (session: Pick<SessionCard, 'summary' | 'durationMinutes'>) =>
  [session.summary, session.durationMinutes ? `about ${duration(session.durationMinutes)}` : '']
    .filter(Boolean)
    .join(' · ');

export const isDone = (state: CrashState) => state === 'done';
export const isPast = (state: CrashState) => state === 'catch_up' || state === 'missed';

/** Item types that open the question screen (NCERT Got it / Not yet, previous-year questions). */
export const QUESTION_ITEMS: readonly ItemType[] = [
  'ncert_questions',
  'ncert_not_yet',
  'chapter_pyq',
  'pyq_wrong',
  'pyq_mixed_timed',
];
export const isQuestionItem = (type: ItemType) => QUESTION_ITEMS.includes(type);
/** NCERT sets are solved study aids: the student marks each question Got it / Not yet. */
export const isNcertItem = (type: ItemType) => type === 'ncert_questions' || type === 'ncert_not_yet';
export const isVideoItem = (type: ItemType) => type === 'lecture_video' || type === 'summary_video';
export const isNotesItem = (type: ItemType) => type === 'chapter_notes' || type === 'notes_recap';
/** Tests and papers open in the board test player. */
export const isTestItem = (type: ItemType) => type === 'chapter_test' || type === 'mock_paper' || type === 'pyq_paper';

/** The player route of a test / paper item: test type and the id the player is keyed by. */
export function testTarget(
  item: Pick<Item, 'itemType' | 'content'>,
): { type: 'quiz' | 'mock' | 'pyq'; id: number } | null {
  if (item.itemType === 'chapter_test' && item.content.assessmentId)
    return { type: 'quiz', id: item.content.assessmentId };
  if (item.itemType === 'mock_paper' && item.content.mockSetId) return { type: 'mock', id: item.content.mockSetId };
  if (item.itemType === 'pyq_paper' && item.content.pyqPaperId) return { type: 'pyq', id: item.content.pyqPaperId };
  return null;
}

/** "Video 3" for the n-th lecture video of a session (1-based among its lecture videos; a summary video isn't counted). */
export function videoNumber(items: Pick<Item, 'itemId' | 'itemType'>[], itemId: number): number {
  const videos = items.filter((item) => item.itemType === 'lecture_video');
  return videos.findIndex((item) => item.itemId === itemId) + 1;
}

/** "Video 2" when the session has several lecture videos, else just "Video" (a lone video has no number). */
export function videoName(items: Pick<Item, 'itemId' | 'itemType'>[], itemId: number): string {
  const many = items.filter((item) => item.itemType === 'lecture_video').length > 1;
  const n = videoNumber(items, itemId);
  return many && n > 0 ? `Video ${n}` : 'Video';
}

/** The button's words for an item: "Play summary video", "Play video 3" (several videos) / "Play video", "Read the notes", … */
export function itemAction(
  item: Pick<Item, 'itemType' | 'itemId'>,
  items: Pick<Item, 'itemId' | 'itemType'>[],
): string {
  if (item.itemType === 'summary_video') return 'Play summary video';
  if (item.itemType === 'lecture_video') return `Play ${videoName(items, item.itemId).toLowerCase()}`;
  if (isNotesItem(item.itemType)) return 'Read the notes';
  if (item.itemType === 'chapter_test') return 'Start test';
  if (item.itemType === 'mock_paper' || item.itemType === 'pyq_paper') return 'Start the paper';
  return 'Start questions';
}

/** "30 Apr 2027" (a plan date). */
export const longDateYear = (iso: string) => {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? iso
    : new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(
        date,
      );
};
