import { entryPath, goalQuery, linkGoal, safeNext, withNext } from './entry-link';

const q = (text: string) => new URLSearchParams(text);

describe('website links', () => {
  it('reads the class (class_id or CLASSID) and target year a link names', () => {
    expect(linkGoal(q('class_id=20&target_year=2027'))).toEqual({ classId: 20, targetYear: 2027 });
    expect(linkGoal(q('CLASSID=12'))).toEqual({ classId: 12, targetYear: null });
    expect(linkGoal(q('class_id=x&target_year=-1'))).toEqual({ classId: null, targetYear: null });
    expect(goalQuery({ classId: 12, targetYear: null })).toBe('?class_id=12');
    expect(goalQuery({ classId: null, targetYear: null })).toBe('');
  });

  it("picks the link's page: ?next= first, else its exam's dashboard with the class and year", () => {
    expect(entryPath(q('next=/cbse/notes&exam=neet'))).toBe('/cbse/notes');
    expect(entryPath(q('exam=neet-ug&class_id=20&target_year=2027'))).toBe(
      '/neet/dashboard?class_id=20&target_year=2027',
    );
    expect(entryPath(q('next=//evil.example'))).toBeNull();
    expect(entryPath(q(''))).toBeNull();
    expect(safeNext('/\\evil')).toBeNull();
    expect(withNext('/login', '/neet/dashboard?class_id=20')).toBe('/login?next=%2Fneet%2Fdashboard%3Fclass_id%3D20');
    expect(withNext('/login', null)).toBe('/login');
  });
});
