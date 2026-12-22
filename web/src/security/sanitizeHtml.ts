/**
 * Modern Web Guidance (`sanitize-untrusted-html`):
 * Defense-in-depth HTML sanitizer that prefers the native Sanitizer API
 * (`Element.prototype.setHTML` when supported) and falls back to an inert
 * `DOMParser` allowlist sanitizer + `replaceChildren()` (never assigning
 * unsanitized strings to `.innerHTML`).
 */

export interface SanitizeHtmlOptions {
  /** Allow safe presentation-only SVG elements/attributes (e.g. chart wheels). */
  allowSvg?: boolean;
}

const HTML_ALLOWED_TAGS = new Set([
  "a", "abbr", "b", "bdi", "bdo", "blockquote", "br", "button", "caption", "cite",
  "code", "col", "colgroup", "dd", "del", "details", "dfn", "div", "dl", "dt",
  "em", "figcaption", "figure", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "i",
  "img", "ins", "kbd", "li", "mark", "ol", "p", "pre", "q", "rp", "rt", "ruby",
  "s", "samp", "section", "article", "aside", "header", "footer", "main", "nav",
  "small", "span", "strong", "sub", "summary", "sup", "table", "tbody", "td",
  "tfoot", "th", "thead", "time", "tr", "u", "ul", "var", "wbr",
]);

const SVG_ALLOWED_TAGS = new Set([
  "svg", "g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon",
  "text", "tspan", "title", "desc", "defs", "clippath", "lineargradient",
  "radialgradient", "stop", "mask", "symbol", "use",
]);

const DROP_SUBTREE_TAGS = new Set([
  "script", "style", "iframe", "frame", "frameset", "object", "embed", "applet",
  "base", "meta", "link", "form", "input", "select", "textarea", "template",
  "foreignobject", "noscript", "math", "audio", "video", "source", "track",
]);

const HTML_ALLOWED_ATTRS = new Set([
  "id", "class", "title", "lang", "dir", "role", "tabindex", "hidden",
  "href", "target", "rel", "download",
  "src", "alt", "width", "height", "loading", "decoding",
  "colspan", "rowspan", "scope", "headers", "align", "span",
  "open", "datetime", "cite", "start", "reversed", "type", "disabled", "value",
]);

const SVG_ALLOWED_ATTRS = new Set([
  "viewbox", "xmlns", "width", "height", "preserveaspectratio",
  "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry",
  "dx", "dy", "d", "points", "pathlength", "transform",
  "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width",
  "stroke-opacity", "stroke-linecap", "stroke-linejoin", "stroke-dasharray",
  "stroke-dashoffset", "opacity", "color", "font-family", "font-size",
  "font-weight", "font-style", "letter-spacing", "text-anchor",
  "dominant-baseline", "alignment-baseline", "clip-path", "mask",
  "offset", "stop-color", "stop-opacity", "gradientunits", "gradienttransform",
  "spreadmethod", "fx", "fy", "href", "xlink:href", "vector-effect",
]);

const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i;
const SAFE_HTTP_OR_RELATIVE_RE = /^(?:https?:\/\/|mailto:|#|\/(?![/\\])|\.\/|\.\.\/)/i;

function normalizeUrlForCheck(raw: string): string {
  // Strip ASCII control characters and whitespace that parsers ignore inside schemes.
  return raw.replace(/[\u0000-\u0020\u007f]+/g, "");
}

function isSafeUrl(raw: string, tag: string, attr: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const compact = normalizeUrlForCheck(trimmed);
  if (tag === "use" && (attr === "href" || attr === "xlink:href")) {
    return compact.startsWith("#");
  }
  if (tag === "img" && attr === "src" && SAFE_DATA_IMAGE_RE.test(trimmed)) {
    return true;
  }
  if (SAFE_HTTP_OR_RELATIVE_RE.test(compact)) {
    return true;
  }
  // Allow bare relative paths with no scheme prefix (no colon before first slash/query/hash)
  // and reject protocol-relative or backslash-prefixed network-path references (`//`, `\\`, `/\`).
  if (
    !/^[a-z][a-z0-9+.-]*:/i.test(compact) &&
    !compact.startsWith("//") &&
    !compact.startsWith("\\") &&
    !compact.startsWith("/\\")
  ) {
    return true;
  }
  return false;
}

function isAllowedAttribute(tag: string, attrName: string, isSvg: boolean): boolean {
  const lower = attrName.toLowerCase();
  if (lower.startsWith("on")) return false;
  if (lower === "style" || lower === "srcdoc" || lower === "formaction") return false;
  if (lower.startsWith("data-") || lower.startsWith("aria-")) return true;
  if (HTML_ALLOWED_ATTRS.has(lower)) return true;
  if (isSvg && SVG_ALLOWED_ATTRS.has(lower)) return true;
  return false;
}

function sanitizeNodeTree(container: ParentNode, doc: Document, allowSvg: boolean): void {
  const children = Array.from(container.childNodes);
  for (const node of children) {
    if (node.nodeType === 8 /* COMMENT_NODE */) {
      node.remove();
      continue;
    }
    if (node.nodeType !== 1 /* ELEMENT_NODE */) {
      continue;
    }
    const el = node as Element;
    const tag = el.tagName.toLowerCase();

    if (DROP_SUBTREE_TAGS.has(tag)) {
      el.remove();
      continue;
    }

    const isSvgNamespace = el.namespaceURI === "http://www.w3.org/2000/svg";
    const isSvgTag = allowSvg && isSvgNamespace && SVG_ALLOWED_TAGS.has(tag);
    if (!HTML_ALLOWED_TAGS.has(tag) && !isSvgTag) {
      // Unwrap disallowed non-dangerous containers while sanitizing their descendants.
      sanitizeNodeTree(el, doc, allowSvg);
      const frag = doc.createDocumentFragment();
      while (el.firstChild) frag.append(el.firstChild);
      el.replaceWith(frag);
      continue;
    }

    // Filter attributes strictly.
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (!isAllowedAttribute(tag, name, isSvgTag)) {
        el.removeAttribute(attr.name);
        continue;
      }
      if (name === "href" || name === "src" || name === "xlink:href") {
        if (!isSafeUrl(attr.value, tag, name)) {
          el.removeAttribute(attr.name);
        }
      }
    }

    if (tag === "button") {
      el.setAttribute("type", "button");
    }

    if (tag === "a" && el.hasAttribute("target")) {
      const normalizedTarget = (el.getAttribute("target") || "").trim().toLowerCase();
      if (normalizedTarget === "_blank") {
        el.setAttribute("target", "_blank");
        const rel = new Set(
          (el.getAttribute("rel") || "")
            .split(/\s+/)
            .map((token) => token.trim().toLowerCase())
            .filter(Boolean),
        );
        rel.add("noopener");
        rel.add("noreferrer");
        el.setAttribute("rel", Array.from(rel).join(" "));
      } else {
        el.removeAttribute("target");
      }
    }

    sanitizeNodeTree(el, doc, allowSvg);
  }
}

function parseSanitizedDocument(raw: string, allowSvg: boolean): Document {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(raw, "text/html");
  sanitizeNodeTree(parsed.body, parsed, allowSvg);
  return parsed;
}

/**
 * Sanitizes untrusted or semi-trusted HTML strings via an inert `DOMParser`
 * allowlist, removing scripts, event handlers, dangerous protocols, and unsafe tags.
 */
export function sanitizeHtml(raw: string, options: SanitizeHtmlOptions = {}): string {
  if (!raw) return "";
  if (typeof DOMParser === "undefined") {
    return raw.replace(/[<>&"']/g, (ch) =>
      ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[ch] || ch),
    );
  }
  const parsed = parseSanitizedDocument(raw, Boolean(options.allowSvg));
  return parsed.body.innerHTML;
}

type ElementWithSetHTML = HTMLElement & {
  setHTML?: (input: string, options?: Record<string, unknown>) => void;
};

function requiresFragmentPreservation(root: ParentNode): boolean {
  const elements = (root as Element).querySelectorAll ? root.querySelectorAll("*") : [];
  for (const el of Array.from(elements)) {
    const tag = el.tagName.toLowerCase();
    if (tag === "button" || tag === "details" || tag === "summary" || tag === "mark") {
      return true;
    }
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (
        name.startsWith("data-") ||
        name.startsWith("aria-") ||
        name === "role" ||
        name === "tabindex" ||
        name === "target" ||
        name === "id"
      ) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Safely renders HTML into a live DOM container:
 * - Uses native `Element.prototype.setHTML()` when available for plain HTML content
 *   without custom interactive/data-annotated elements (Chrome 146+, Edge 146+,
 *   Firefox 148+), since default `setHTML()` policies strip `<button>` and `data-*`.
 * - Transfers sanitized `DOMParser` nodes directly via `replaceChildren()` for SVG,
 *   interactive buttons (`.xy-celestial-chip`), and `data-*`/`aria-*` attributes,
 *   never writing unsanitized HTML to `.innerHTML`.
 */
export function applySafeHtml(
  element: HTMLElement,
  raw: string,
  options: SanitizeHtmlOptions = {},
): void {
  if (!raw) {
    element.replaceChildren();
    return;
  }

  const allowSvg = Boolean(options.allowSvg);
  const parsed = parseSanitizedDocument(raw, allowSvg);
  const nativeTarget = element as ElementWithSetHTML;

  if (!allowSvg && !requiresFragmentPreservation(parsed.body) && typeof nativeTarget.setHTML === "function") {
    try {
      nativeTarget.setHTML(parsed.body.innerHTML);
      return;
    } catch {
      // Fall through to sanitized DOM node transfer.
    }
  }

  const doc = element.ownerDocument || document;
  const fragment = doc.createDocumentFragment();
  for (const child of Array.from(parsed.body.childNodes)) {
    fragment.append(doc.importNode(child, true));
  }
  element.replaceChildren(fragment);
}
