import { useLayoutEffect, useRef, type HTMLAttributes } from "react";
import { applySafeHtml } from "../../security/sanitizeHtml";

type SafeHtmlTag = "div" | "span";

export interface SafeHtmlProps extends HTMLAttributes<HTMLElement> {
  /** HTML string to sanitize and render. */
  html: string;
  /** Container element type (`div` by default). */
  as?: SafeHtmlTag;
  /** Allow safe presentation-only SVG elements (e.g. rendered chart wheels). */
  allowSvg?: boolean;
}

/**
 * Declarative replacement for `dangerouslySetInnerHTML`.
 * Sanitizes HTML via native Sanitizer API (`setHTML`) when available and
 * falls back to inert `DOMParser` allowlist node transfer (`replaceChildren`).
 */
export function SafeHtml({
  html,
  as = "div",
  allowSvg = false,
  ...rest
}: SafeHtmlProps) {
  const ref = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    applySafeHtml(node, html, { allowSvg });
  }, [html, allowSvg]);

  if (as === "span") {
    return <span ref={ref as React.RefObject<HTMLSpanElement | null>} {...rest} />;
  }
  return <div ref={ref as React.RefObject<HTMLDivElement | null>} {...rest} />;
}
