'use client';

import { cx } from '@prepzy/design-system';
import DOMPurify from 'dompurify';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState, type ComponentType } from 'react';

/** LaTeX delimiters used by the question bank: $…$, $$…$$, \(…\), \[…\]. */
const MATH_PATTERN = /\$[^$]+\$|\\\(|\\\[/;

const MATHJAX_CONFIG = {
  loader: { load: ['[tex]/mathtools'] },
  tex: {
    packages: { '[+]': ['mathtools'] },
    macros: { cosec: '\\operatorname{cosec}' },
    inlineMath: [
      ['$', '$'],
      ['\\(', '\\)'],
    ],
    displayMath: [
      ['$$', '$$'],
      ['\\[', '\\]'],
    ],
  },
  options: { enableMenu: false },
};

interface MathProps {
  html: string;
  className?: string;
  /** Show the text while MathJax loads (the formulas in it are hidden: see `markFormulas`). */
  textFirst?: boolean;
}

// MathJax (≈1 MB) is only downloaded when a question actually contains maths.
const loadMath = () =>
  import('better-react-mathjax').then(({ MathJax, MathJaxContext }) => {
    return function MathHtmlImpl({ html, className, textFirst }: MathProps) {
      const inner = useMemo(() => ({ __html: html }), [html]);
      const [failed, setFailed] = useState(false);
      return (
        <MathJaxContext config={MATHJAX_CONFIG} onError={() => setFailed(true)}>
          <MathJax dynamic hideUntilTypeset={textFirst ? undefined : 'first'}>
            <div className={cx(className, failed && 'math-failed')} dangerouslySetInnerHTML={inner} />
          </MathJax>
        </MathJaxContext>
      );
    };
  });
const MathHtml = dynamic(loadMath, { ssr: false });

/** One formula in a piece of text, by the delimiters MathJax looks for. */
const FORMULA = /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^$]+\$|\\begin\{([^}]+)\}[\s\S]+?\\end\{\1\}/g;

/** Puts each formula in a <tex-math> element, which globals.css hides until MathJax has drawn it: no LaTeX source shows. */
function markFormulas(html: string): string {
  const body = new DOMParser().parseFromString(`<!doctype html><body>${html}</body>`, 'text/html').body;
  const walker = body.ownerDocument.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const node of texts) {
    const text = node.data;
    const parts: (string | Node)[] = [];
    let from = 0;
    for (const match of text.matchAll(FORMULA)) {
      const formula = body.ownerDocument.createElement('tex-math');
      formula.textContent = match[0];
      parts.push(text.slice(from, match.index), formula);
      from = match.index + match[0].length;
    }
    if (parts.length) node.replaceWith(...parts, text.slice(from));
  }
  return body.innerHTML;
}

/** Long texts with maths (chapter notes): readable at once, the formulas follow when MathJax is there. */
function MathTextFirst({ html, className }: MathProps) {
  const marked = useMemo(() => markFormulas(html), [html]);
  const inner = useMemo(() => ({ __html: marked }), [marked]);
  const [Renderer, setRenderer] = useState<ComponentType<MathProps> | null>(null);
  useEffect(() => {
    let mounted = true;
    loadMath().then(
      (loaded) => mounted && setRenderer(() => loaded),
      () => undefined,
    );
    return () => {
      mounted = false;
    };
  }, []);
  return Renderer ? (
    <Renderer html={marked} className={className} textFirst />
  ) : (
    <div className={className} dangerouslySetInnerHTML={inner} />
  );
}

/**
 * Renders question / answer HTML from the backend safely (sanitised), with maths when present. A text with maths is hidden
 * until its formulas are drawn; `textFirst` shows the text at once.
 */
export function RichText({
  html,
  className,
  textFirst,
}: {
  html: string | null | undefined;
  className?: string;
  textFirst?: boolean;
}) {
  const clean = useMemo(
    () => (html && typeof window !== 'undefined' ? DOMPurify.sanitize(html, { USE_PROFILES: { html: true } }) : ''),
    [html],
  );
  const inner = useMemo(() => ({ __html: clean }), [clean]);
  if (!clean) return null;
  const classes = cx('rich-text', className);
  if (MATH_PATTERN.test(clean)) {
    return textFirst ? (
      <MathTextFirst html={clean} className={classes} />
    ) : (
      <MathHtml html={clean} className={classes} />
    );
  }
  return (
    // <div className={classes} dangerouslySetInnerHTML={{ __html: clean }} />
    <div className={classes} dangerouslySetInnerHTML={inner} />
  );
}
