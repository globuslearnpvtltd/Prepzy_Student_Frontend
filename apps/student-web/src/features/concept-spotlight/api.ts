import { dashboardApiBase, type ExamRef } from '@/shared/config/exams';
import { apiClient } from '@/shared/lib/api-client';
import { isApiError } from '@/shared/lib/errors';
import { assertOk } from '@/shared/lib/unwrap';

/**
 * Concept spotlight: today's concept card on the Prepzy Advantage dashboard (Figma 01.2–01.6, table concept_cards),
 * three steps: Try it → Why it matters → Quick check.
 *
 * Endpoints (backend not built yet; this is the contract the frontend expects):
 * - GET  {dashboardApiBase}/concept-card                  → today's LIVE card, or `data: null` / 404 when there is none
 * - POST {dashboardApiBase}/concept-card/:cardId/attempts → { selected_key } (one attempt; concept_cards_attempts)
 *
 * GET `data` (snake_case; every step section is optional and its part of the card is left out when missing):
 * {
 *   id, title, subject_name, chapter_name,
 *   try_it:         { prompt, image_url, body: string[], remember_line },
 *   why_it_matters: { key_idea, examples_title, examples: [{ label, text }] },
 *   quick_check:    { question, options: [{ key, text, is_correct, feedback }], explanation },
 *   attempt:        { selected_key } | null
 * }
 * `feedback` may come as the table's `misconception`; `image_url` as the first of `explanation_images`.
 */

export interface SpotlightOption {
  key: string;
  text: string;
  isCorrect: boolean;
  /** Shown under the options once this option is picked. */
  feedback: string;
}

export interface SpotlightExample {
  label: string;
  text: string;
}

export interface ConceptCard {
  id: number;
  title: string;
  /** "Physics · Laws of motion"; empty when the API names neither. */
  tag: string;
  /** Text fields may hold HTML with LaTeX (rendered as rich text). */
  tryIt: { prompt: string; imageUrl: string | null; body: string[]; rememberLine: string } | null;
  /** `examplesTitle`: "Where you see it", or "Common mistakes" when the list is the card's common mistakes. */
  whyItMatters: { keyIdea: string; examplesTitle: string; examples: SpotlightExample[] } | null;
  /** `explanation`: why the right answer is right, shown once the student has answered. */
  quickCheck: { question: string; options: SpotlightOption[]; explanation: string } | null;
  /** The student's answer, when they already answered this card. */
  answeredKey: string | null;
}

type Raw = Record<string, unknown>;
type Envelope<T> = { success?: boolean; message?: string; data?: T };

const text = (value: unknown) =>
  typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';
const record = (value: unknown): Raw | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : null;
const list = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value;
  // JSON columns can arrive as strings from mysql2.
  if (typeof value === 'string' && value.trim().startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};
const flag = (value: unknown) => value === true || value === 1 || value === '1' || value === 'true';

function toTryIt(raw: Raw | null): ConceptCard['tryIt'] {
  if (!raw) return null;
  const images = list(raw.images ?? raw.explanation_images)
    .map(text)
    .filter(Boolean);
  const tryIt = {
    prompt: text(raw.prompt),
    imageUrl: text(raw.image_url) || images[0] || null,
    body: list(raw.body).map(text).filter(Boolean),
    rememberLine: text(raw.remember_line),
  };
  return tryIt.prompt || tryIt.imageUrl || tryIt.body.length || tryIt.rememberLine ? tryIt : null;
}

function toWhyItMatters(raw: Raw | null): ConceptCard['whyItMatters'] {
  if (!raw) return null;
  const examples = list(raw.examples)
    .map(record)
    .filter((example): example is Raw => !!example)
    .map((example) => ({ label: text(example.label ?? example.heading), text: text(example.text ?? example.content) }))
    .filter((example) => example.label || example.text);
  const keyIdea = text(raw.key_idea);
  return keyIdea || examples.length
    ? { keyIdea, examplesTitle: text(raw.examples_title) || 'Where you see it', examples }
    : null;
}

function toQuickCheck(raw: Raw | null): ConceptCard['quickCheck'] {
  if (!raw) return null;
  const options = list(raw.options)
    .map(record)
    .filter((option): option is Raw => !!option)
    .map((option, index) => ({
      key: text(option.key) || String.fromCharCode(65 + index),
      text: text(option.text),
      isCorrect: flag(option.is_correct),
      feedback: text(option.feedback ?? option.misconception),
    }))
    .filter((option) => option.text);
  const question = text(raw.question);
  // A check needs a question, options and exactly one way to be right.
  return question && options.length >= 2 && options.some((option) => option.isCorrect)
    ? { question, options, explanation: text(raw.explanation) }
    : null;
}

export function toConceptCard(raw: Raw | null | undefined): ConceptCard | null {
  if (!raw) return null;
  const id = Number(raw.id);
  const title = text(raw.title);
  if (!Number.isFinite(id) || id <= 0 || !title) return null;
  const card: ConceptCard = {
    id,
    title,
    tag: [text(raw.subject_name), text(raw.chapter_name)].filter(Boolean).join(' · '),
    tryIt: toTryIt(record(raw.try_it)),
    whyItMatters: toWhyItMatters(record(raw.why_it_matters)),
    quickCheck: toQuickCheck(record(raw.quick_check)),
    answeredKey: text(record(raw.attempt)?.selected_key) || null,
  };
  // Drop an answer that isn't one of the options (stale attempt after the card was edited).
  if (card.answeredKey && !card.quickCheck?.options.some((option) => option.key === card.answeredKey))
    card.answeredKey = null;
  return card.tryIt || card.whyItMatters || card.quickCheck ? card : null;
}

export const conceptSpotlightApi = {
  /** Today's card of the class picked in the class switcher (null: every plan class); null when there is none (including 404 while the backend has no route). */
  async today(exam: ExamRef, classId: number | null = null): Promise<ConceptCard | null> {
    try {
      const body = assertOk(
        await apiClient.get<Envelope<Raw | null>>(`${dashboardApiBase(exam)}/concept-card`, {
          params: { class_id: classId },
        }),
      );
      return toConceptCard(body?.data ?? null);
    } catch (error) {
      if (isApiError(error) && error.status === 404) return null;
      throw error;
    }
  },

  /** Records the student's answer (the card shows the result from its own options, so this never blocks it). */
  async answer(exam: ExamRef, cardId: number, selectedKey: string, classId: number | null = null): Promise<void> {
    assertOk(
      await apiClient.post<Envelope<unknown>>(
        `${dashboardApiBase(exam)}/concept-card/${cardId}/attempts`,
        { selected_key: selectedKey },
        { params: { class_id: classId } },
      ),
    );
  },
};
