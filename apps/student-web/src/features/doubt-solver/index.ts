/** Ask Socrates logic (cheap to import). Screens live in ./ui. */
export { buildSolvePayload, formatSubject, htmlToText, shortSubject, solverApi, stripDiagrams } from './api';
export type { BankQuestion, ConceptCard, DoubtHistoryItem, SolvePayload, SolverBook, SolverSubject } from './api';
export { solverKeys, useAskDoubt, useBooks, useDoubtHistory, useSolveQuestion, useSolverChat } from './hooks';
export { useSolver } from './store';
