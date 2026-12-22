import * as React from "react";

/**
 * Global iOS Stacked Sheet / Dialog depth registry.
 *
 * Watches mounted Base UI Dialog/Drawer popups (`data-open` / `data-ending-style`)
 * and stamps `data-stack-depth="1" | "2"` onto underlying overlays so they smoothly
 * recede behind newly presented nested modals/sheets.
 */

const activeStack: HTMLElement[] = [];

function isPopupOpen(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  if (!el.hasAttribute("data-open")) return false;
  if (el.hasAttribute("data-ending-style")) return false;
  if (el.getAttribute("aria-hidden") === "true") return false;
  if (el.classList.contains("xy-workbench-map-sheet")) return false;
  return true;
}

function syncStackAttributes(): void {
  for (let i = activeStack.length - 1; i >= 0; i--) {
    const el = activeStack[i];
    if (!el || !isPopupOpen(el)) {
      el?.removeAttribute("data-stack-depth");
      activeStack.splice(i, 1);
    }
  }
  const len = activeStack.length;
  for (let i = 0; i < len; i++) {
    const el = activeStack[i];
    if (!el) continue;
    const depth = len - 1 - i;
    if (depth === 0) el.removeAttribute("data-stack-depth");
    else el.setAttribute("data-stack-depth", String(Math.min(depth, 2)));
  }
  if (typeof document !== "undefined") {
    if (len > 0) document.documentElement.dataset.overlayStackCount = String(len);
    else delete document.documentElement.dataset.overlayStackCount;
  }
}

function updateElementInStack(el: HTMLElement): void {
  const open = isPopupOpen(el);
  const idx = activeStack.indexOf(el);
  if (open) {
    if (idx === -1) activeStack.push(el);
  } else if (idx !== -1) {
    activeStack.splice(idx, 1);
    el.removeAttribute("data-stack-depth");
  }
  syncStackAttributes();
}

function removeElementFromStack(el: HTMLElement): void {
  const idx = activeStack.indexOf(el);
  if (idx !== -1) activeStack.splice(idx, 1);
  el.removeAttribute("data-stack-depth");
  syncStackAttributes();
}

export function useOverlayStackRef<T extends HTMLElement>(
  externalRef?: React.Ref<T>,
): React.RefCallback<T> {
  const observerRef = React.useRef<MutationObserver | null>(null);
  const nodeRef = React.useRef<T | null>(null);
  const externalRefLatest = React.useRef(externalRef);
  externalRefLatest.current = externalRef;

  React.useEffect(() => {
    return () => {
      observerRef.current?.disconnect();
      observerRef.current = null;
      if (nodeRef.current) {
        removeElementFromStack(nodeRef.current);
        nodeRef.current = null;
      }
    };
  }, []);

  return React.useCallback((node: T | null) => {
    if (nodeRef.current && nodeRef.current !== node) {
      observerRef.current?.disconnect();
      observerRef.current = null;
      removeElementFromStack(nodeRef.current);
    }
    nodeRef.current = node;

    const ext = externalRefLatest.current;
    if (typeof ext === "function") ext(node);
    else if (ext && typeof ext === "object") (ext as React.MutableRefObject<T | null>).current = node;

    if (!node || typeof MutationObserver === "undefined") return;
    updateElementInStack(node);
    const observer = new MutationObserver(() => updateElementInStack(node));
    observer.observe(node, {
      attributes: true,
      attributeFilter: ["data-open", "data-ending-style", "aria-hidden"],
    });
    observerRef.current = observer;
  }, []);
}
