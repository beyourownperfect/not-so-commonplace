import { Fragment, type ReactNode } from 'react';

const INLINE_MARKER_RE = /(==[^=\n]+==|__[^_\n]+__)/g;

/**
 * Safely renders inline commonplace emphasis markers inside quote text:
 * - `==highlighted words==` -> soft amber highlighter wash
 * - `__underlined words__` -> delicate fountain-pen underline
 * Pure JSX (zero dangerouslySetInnerHTML).
 */
export function FormattedQuote({ text }: { text: string }) {
  const parts = text.split(INLINE_MARKER_RE);
  return (
    <>
      {parts.map((part, idx): ReactNode => {
        if (part.startsWith('==') && part.endsWith('==') && part.length > 4) {
          return (
            <mark key={idx} className="quote-mark">
              {part.slice(2, -2)}
            </mark>
          );
        }
        if (part.startsWith('__') && part.endsWith('__') && part.length > 4) {
          return (
            <span key={idx} className="quote-underline">
              {part.slice(2, -2)}
            </span>
          );
        }
        return <Fragment key={idx}>{part}</Fragment>;
      })}
    </>
  );
}

/** Check if quote contains any inline highlight or underline markers. */
export function hasInlineMarkers(text: string): boolean {
  return /==[^=\n]+==|__[^_\n]+__/.test(text);
}

/** Remove all inline highlight/underline markers from quote text. */
export function stripInlineMarkers(text: string): string {
  return text.replace(/==([^=\n]+)==/g, '$1').replace(/__([^_\n]+)__/g, '$1');
}
