import { getExam, type ExamConfig } from '@/shared/config/exams';
import { API, EXAM_CATALOG } from './server';

/**
 * The exam a page would get in the app: its design from the registry plus the exam_id from the
 * (mock) backend catalog, GET /api/v4/exams. Tests use this instead of hard-coded ids.
 */
export function testExam(slug: 'cbse' | 'neet'): ExamConfig {
  const design = getExam(slug);
  const fromBackend = EXAM_CATALOG.find((e) => e.exam_slice === design?.examSlice);
  if (!design || !fromBackend) throw new Error(`No test exam '${slug}'`);
  return { ...design, examId: fromBackend.exam_id };
}

/** The start of an exam's v4 URLs of a feature, e.g. examApi('study-plan', 'cbse') → …/api/v4/study-plan/board/1 */
export function examApi(feature: 'learn' | 'study-plan', slug: 'cbse' | 'neet'): string {
  const { category, examId } = testExam(slug);
  return `${API}/api/v4/${feature}/${category}/${examId}`;
}
