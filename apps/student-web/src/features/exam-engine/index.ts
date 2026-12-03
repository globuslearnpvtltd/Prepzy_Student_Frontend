/** Logic, hooks and small shared pieces. Full screens live in ./ui so other pages don't load them. */
export { availableTestTypes, getTestAdapter, listableTestTypes } from './adapters';
export { SetCard } from './components/set-card';
export { usePickedClass, useTestContext, useTestSets } from './hooks';
export { isTestTypeKey, TEST_TYPES } from './test-types';
export { resolveTestType } from './route-params';
export type { ExamResult, Outcome, TestSetSummary } from './model';
export { transcribeAudio, useVoiceAnswer, type RecorderState } from './transcribe';
export { MAX_ANSWER_IMAGES, TOO_MANY_IMAGES, uploadAnswerImage } from './upload';
