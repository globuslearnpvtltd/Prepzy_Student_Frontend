// Prepzy Advantage notes (test case LRN-04): wherever the notes ask a question, the student tries it before seeing the
// answer. The content team's notes mark answers in a few fixed ways:
//   <p><strong>Question:</strong> …</p><p><strong>Answer:</strong> …</p>             (one paragraph)
//   <p><strong>Example:</strong> …</p><p><strong>Solution:</strong></p><p>…</p><ul>…</ul>  (until the next heading)
//   <h3>Practice Set</h3><ul>…</ul><h3>Answer Key</h3><ul>…</ul>                       (the whole key)
// Each answer (and each answer key) is wrapped in a hidden box, with a slot before it where the page puts the
// "Try it yourself" control. Everything else in the document is left as it is.

/** A label that starts an answer: "Answer:", "Ans.", "Solution:", "Sol:" … */
const ANSWER_LABEL = /^(answer|ans|solution|sol)\s*[:.\-–]?$/i;
/** A label that starts a new question, which ends the answer before it. */
const QUESTION_LABEL = /^(question|q|example|extract|problem|exercise)\b/i;
/** A heading that starts an answer key. */
const KEY_HEADING = /^(answer key|answer keys|answers)\s*:?$/i;

export type TryKind = 'answer' | 'solution' | 'key';

const text = (node: Node | null) => (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
const isHeading = (element: Element) => /^H[1-6]$/.test(element.tagName);
const headingLevel = (element: Element) => Number(element.tagName.slice(1));

/** The bold label an element starts with ("Answer:"), or null. */
function leadLabel(element: Element): string | null {
  const first = element.firstElementChild;
  if (!first || !/^(STRONG|B)$/.test(first.tagName)) return null;
  const label = text(first);
  if (!label || !text(element).startsWith(label)) return null;
  return label;
}

/** Wraps `from` and its next siblings up to `last` (inclusive) in a hidden box, with a slot before it. */
function wrap(doc: Document, from: Element, last: Element, index: number, kind: TryKind) {
  const slot = doc.createElement('div');
  slot.setAttribute('data-try-slot', String(index));
  slot.setAttribute('data-try-kind', kind);
  const box = doc.createElement('div');
  box.id = `try-answer-${index}`;
  box.hidden = true; // the HTML hidden attribute: shown by the page's "Show answer"
  box.setAttribute('data-try-answer', String(index));
  from.before(slot);
  slot.after(box);
  let node: ChildNode | null = slot.nextSibling?.nextSibling ?? null; // the first node after the box = `from`
  while (node) {
    const next: ChildNode | null = node.nextSibling;
    box.append(node);
    if (node === last) break;
    node = next;
  }
}

/**
 * The notes HTML with every answer, solution and answer key hidden behind a slot (`data-try-slot`, `data-try-kind`)
 * and its box (`data-try-answer`, id `try-answer-<n>`). Returns the same HTML when there is none, or outside a browser.
 */
export function withTryAnswers(html: string): { html: string; count: number } {
  if (!html || typeof DOMParser === 'undefined') return { html, count: 0 };
  const doc = new DOMParser().parseFromString(html, 'text/html');
  let count = 0;

  // Answer keys: the heading and everything after it up to the next heading of the same or a higher level.
  for (const heading of Array.from(doc.body.querySelectorAll('h1, h2, h3, h4, h5, h6'))) {
    if (!KEY_HEADING.test(text(heading)) || heading.closest('[data-try-answer]')) continue;
    let last: Element = heading;
    for (let next = heading.nextElementSibling; next; next = next.nextElementSibling) {
      if (isHeading(next) && headingLevel(next) <= headingLevel(heading)) break;
      last = next;
    }
    wrap(doc, heading, last, count, 'key');
    count += 1;
  }

  // Answers and solutions: the labelled block and what follows it, until a heading, a rule or the next question.
  for (const element of Array.from(doc.body.querySelectorAll('p, div'))) {
    if (element.closest('[data-try-answer]')) continue;
    const label = leadLabel(element);
    if (!label || !ANSWER_LABEL.test(label)) continue;
    let last: Element = element;
    for (let next = element.nextElementSibling; next; next = next.nextElementSibling) {
      if (isHeading(next) || next.tagName === 'HR' || next.hasAttribute('data-try-slot')) break;
      const nextLabel = leadLabel(next);
      if (nextLabel && (QUESTION_LABEL.test(nextLabel) || ANSWER_LABEL.test(nextLabel))) break;
      last = next;
    }
    wrap(doc, element, last, count, /^sol/i.test(label) ? 'solution' : 'answer');
    count += 1;
  }

  if (!count) return { html, count };
  // A whole document keeps its <head> (its own stylesheet); a fragment stays a fragment.
  const whole = /<html[\s>]/i.test(html);
  return { html: whole ? `<!doctype html>${doc.documentElement.outerHTML}` : doc.body.innerHTML, count };
}
