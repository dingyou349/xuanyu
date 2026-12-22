// Auto-attach a transient `title` attribute to ellipsis-clipped elements on hover or keyboard focus,
// restoring cleanly on pointer leave / click without overwriting existing titles.

const MARK = "data-full-text";
const MAX_TITLE_CHARS = 600;

function isClipped(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  if (style.textOverflow === "ellipsis" && style.overflowX !== "visible" && el.scrollWidth > el.clientWidth + 1) {
    return true;
  }
  const clamp = style.getPropertyValue("-webkit-line-clamp");
  return Boolean(clamp && clamp !== "none" && el.scrollHeight > el.clientHeight + 1);
}

function fieldText(el: HTMLElement): string {
  if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") return "";
  return (el.textContent ?? "").replace(/\s+/g, " ").trim();
}

export function findClipped(from: EventTarget | null): HTMLElement | null {
  let el: HTMLElement | null = from instanceof HTMLElement ? from : null;
  for (let depth = 0; el && depth < 6 && el !== document.body; depth += 1, el = el.parentElement) {
    if (el.hasAttribute("title") && !el.hasAttribute(MARK)) return null;
    if (el.hasAttribute("aria-describedby")) return null;
    if (isClipped(el)) return el;
  }
  return null;
}

let shownEl: HTMLElement | null = null;
let installed = false;

function clearShown(): void {
  if (!shownEl) return;
  shownEl.removeAttribute(MARK);
  shownEl.removeAttribute("title");
  shownEl = null;
}

function handleEnter(event: Event): void {
  const target = event.target;
  if (shownEl && target instanceof Node && shownEl.contains(target)) return;
  clearShown();
  let el = findClipped(target);
  if (!el && event.type === "focusin" && target instanceof HTMLElement) {
    const children = Array.from(target.querySelectorAll<HTMLElement>("*")).slice(0, 30);
    el = children.find((child) => !child.hasAttribute("title") && isClipped(child)) ?? null;
  }
  const text = el ? fieldText(el) : "";
  if (!el || !text) return;
  el.setAttribute(MARK, "1");
  el.setAttribute("title", text.length > MAX_TITLE_CHARS ? `${text.slice(0, MAX_TITLE_CHARS)}…` : text);
  shownEl = el;
}

export function installTruncatedTextTitle(): () => void {
  if (installed || typeof document === "undefined") return () => {};
  installed = true;
  document.addEventListener("mouseover", handleEnter, { passive: true });
  document.addEventListener("focusin", handleEnter);
  document.addEventListener("mousedown", clearShown, { passive: true });
  return () => {
    clearShown();
    if (!installed) return;
    document.removeEventListener("mouseover", handleEnter);
    document.removeEventListener("focusin", handleEnter);
    document.removeEventListener("mousedown", clearShown);
    installed = false;
  };
}

export function __resetTruncatedTextTitleForTests(): void {
  clearShown();
  if (installed && typeof document !== "undefined") {
    document.removeEventListener("mouseover", handleEnter);
    document.removeEventListener("focusin", handleEnter);
    document.removeEventListener("mousedown", clearShown);
  }
  installed = false;
}
