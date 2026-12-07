import type { Node as PmNode } from '@tiptap/pm/model';
import { Plugin } from '@tiptap/pm/state';
import { Extension, Mark } from '@tiptap/react';

// TipTap pieces of the workbook's written answer box (Figma 16.1 / 16.2): underline, superscript and subscript marks
// (StarterKit v2 has none of them) and a word limit that stops the answer growing past it.

const simpleMark = (name: string, tag: string, excludes?: string) =>
  Mark.create({
    name,
    excludes,
    parseHTML: () => [{ tag }],
    renderHTML: () => [tag, 0],
  });

export const Underline = simpleMark('underline', 'u').extend({
  addKeyboardShortcuts() {
    return { 'Mod-u': () => this.editor.commands.toggleMark(this.name) };
  },
});
/** x² and x₂ never apply to the same text. */
export const Superscript = simpleMark('superscript', 'sup', 'subscript');
export const Subscript = simpleMark('subscript', 'sub', 'superscript');

/** Words in a piece of text (anything between spaces). */
export const countWords = (text: string): number => (text.match(/\S+/g) ?? []).length;

const docWords = (doc: PmNode) => countWords(doc.textBetween(0, doc.content.size, ' ', ' '));

/**
 * Refuses any change that takes the answer past `limit` words (typing, pasting, voice); shortening is always allowed,
 * even while over. `onBlocked` runs when a change was refused.
 */
export const WordLimit = Extension.create<{ limit: number; onBlocked: () => void }>({
  name: 'wordLimit',
  addOptions: () => ({ limit: 300, onBlocked: () => {} }),
  addProseMirrorPlugins() {
    const { limit, onBlocked } = this.options;
    return [
      new Plugin({
        filterTransaction: (tr, state) => {
          if (!tr.docChanged) return true;
          const after = docWords(tr.doc);
          if (after <= limit || after <= docWords(state.doc)) return true;
          onBlocked();
          return false;
        },
      }),
    ];
  },
});
