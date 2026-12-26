import React, { useMemo } from 'react';
import katex from 'katex';

interface LatexRendererProps {
  content: string;
  className?: string;
}

/**
 * Safely renders LaTeX formulas using KaTeX.
 * Supports:
 * - Block math wrapped in $$...$$
 * - Inline math wrapped in $...$
 * - Raw LaTeX expression strings (when no $ delimiters are present and LaTeX tokens are detected)
 */
export const LatexRenderer: React.FC<LatexRendererProps> = ({ content, className = '' }) => {
  const renderedHtml = useMemo(() => {
    const trimmed = (content || '').trim();
    if (!trimmed) return '';

    const hasDelimiters = trimmed.includes('$');
    if (!hasDelimiters) {
      // Treat the whole expression as display/inline LaTeX if it looks mathematical
      const looksLikeMath = /[\\^_{}=+\-*/<>]|frac|sqrt|sum|int|alpha|beta|theta|pi|Delta/i.test(
        trimmed
      );
      if (looksLikeMath) {
        try {
          return katex.renderToString(trimmed, {
            displayMode: true,
            throwOnError: false,
            strict: false,
            trust: false,
          });
        } catch {
          // fallback to escaped plain text below
        }
      }
      return null;
    }

    // Parse $$...$$ and $...$ segments safely
    const tokens = trimmed.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);
    const htmlParts = tokens.map((token) => {
      if (token.startsWith('$$') && token.endsWith('$$') && token.length > 4) {
        const expr = token.slice(2, -2).trim();
        return katex.renderToString(expr, {
          displayMode: true,
          throwOnError: false,
          strict: false,
          trust: false,
        });
      }
      if (token.startsWith('$') && token.endsWith('$') && token.length > 2) {
        const expr = token.slice(1, -1).trim();
        return katex.renderToString(expr, {
          displayMode: false,
          throwOnError: false,
          strict: false,
          trust: false,
        });
      }
      return token
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br />');
    });

    return htmlParts.join('');
  }, [content]);

  if (renderedHtml === null) {
    return (
      <div className={`font-mono text-sm whitespace-pre-wrap break-words ${className}`}>
        {content}
      </div>
    );
  }

  return (
    <div
      className={`overflow-x-auto leading-relaxed ${className}`}
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
};
