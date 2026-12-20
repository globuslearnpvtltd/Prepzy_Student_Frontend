import { examSlugOf } from './exams';
import { routes } from './routes';

/**
 * Links from the website (user, 2026-12-19). A website link names the exam, and for a course the class and, for
 * competitive exams, the target year: `/get-started?exam=neet-ug&class_id=20&target_year=2027`, or any inner page
 * with `?class_id=…&target_year=…`. The link's page is kept through login and sign-up (`?next=`), so the student
 * lands where the link pointed; the exam's access gate sends a student without a plan for that exam and class to
 * the purchase page with the same exam, class and year selected.
 */

/** The class and target year a link names (`class_id`, or the purchase page's older `CLASSID`; `target_year`). */
export function linkGoal(params: URLSearchParams): { classId: number | null; targetYear: number | null } {
  const positive = (value: string | null) => {
    const n = Number(value);
    return Number.isInteger(n) && n > 0 ? n : null;
  };
  return {
    classId: positive(params.get('class_id') ?? params.get('CLASSID')),
    targetYear: positive(params.get('target_year') ?? params.get('target-year')),
  };
}

/** The query naming a link's class and year (`class_id=…&target_year=…`), '' when it names neither. */
export function goalQuery(goal: { classId: number | null; targetYear: number | null }): string {
  const query = new URLSearchParams();
  if (goal.classId) query.set('class_id', String(goal.classId));
  if (goal.targetYear) query.set('target_year', String(goal.targetYear));
  const text = query.toString();
  return text ? `?${text}` : '';
}

/** A same-site path (never `//host` or a full URL), else null. */
export function safeNext(next: string | null | undefined): string | null {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : null;
}

/**
 * Where a login / sign-up link should finally go: its `?next=`, else the dashboard of the exam it names with the
 * class and year it names (the gate takes it from there), else null.
 */
export function entryPath(params: URLSearchParams): string | null {
  const next = safeNext(params.get('next'));
  if (next) return next;
  const slug = examSlugOf(params.get('exam'));
  return slug ? `${routes.dashboard(slug)}${goalQuery(linkGoal(params))}` : null;
}

/** `path` with `?next=` (or `&next=`) for `next`, when there is one. */
export function withNext(path: string, next: string | null): string {
  return next ? `${path}${path.includes('?') ? '&' : '?'}next=${encodeURIComponent(next)}` : path;
}
