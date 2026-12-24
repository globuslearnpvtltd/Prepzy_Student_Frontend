import { learnKeys } from '@/features/learn';
import { testExam } from '@/test/exams';
import { studyPlanKeys } from './hooks';

// CBSE and a state board can share a class and its books: neither may show the other's cached plan or progress.
describe('cache keys of a class two exams share', () => {
  const cbse = testExam('cbse');
  const other = { ...cbse, slug: 'jac', examId: cbse.examId + 100 };

  it.each(['plan', 'status', 'journey'] as const)('study plan %s: one entry per exam', (key) => {
    expect(studyPlanKeys[key](cbse, 2)).not.toEqual(studyPlanKeys[key](other, 2));
  });

  it('chapters and continue learning: one entry per exam', () => {
    expect(learnKeys.module('cbse', '6', '2')).not.toEqual(learnKeys.module('jac', '6', '2'));
    expect(learnKeys.continue('cbse', 2)).not.toEqual(learnKeys.continue('jac', 2));
    expect(learnKeys.subjects('cbse', 2)).not.toEqual(learnKeys.subjects('jac', 2));
  });
});
