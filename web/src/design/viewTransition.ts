import { flushSync } from "react-dom";
import { RESPONSIVE_QUERIES } from "./breakpoints";

export interface ViewTransitionOptions {
  /** Whether motion is allowed for this transition (default `true`). */
  enabled?: boolean;
  /** Optional transition type name exposed via `document.documentElement.dataset.vtType` while active. */
  type?: string;
  /**
   * Whether to commit `update()` synchronously via `flushSync` inside `startViewTransition`.
   * Defaults to `false` for `"route"` (avoiding main-thread stalls on lazy/heavy views)
   * and `true` for lightweight state switches (e.g. `"theme"` or view toggles).
   */
  sync?: boolean;
  /**
   * Optional focus destination routed after the transition settles (element, CSS selector,
   * or resolver). Pass `null` to opt out of automatic focus routing.
   */
  focusTarget?: HTMLElement | string | (() => HTMLElement | null) | null;
}

interface ViewTransitionLike {
  ready?: Promise<unknown>;
  updateCallbackDone?: Promise<unknown>;
  finished?: Promise<unknown>;
  skipTransition?: () => void;
}

let activeTransition: ViewTransitionLike | null = null;

const swallowRejection = () => {};

function matchesMedia(query: string): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return Boolean(window.matchMedia(query)?.matches);
}

function prefersReducedMotion(): boolean {
  return matchesMedia("(prefers-reduced-motion: reduce)");
}

function isCompactMobileRoute(type?: string): boolean {
  if (type !== "route" || typeof document === "undefined") {
    return false;
  }
  if (document.documentElement.dataset.shellStack === "push") {
    return true;
  }
  return matchesMedia(RESPONSIVE_QUERIES.shellCompact);
}

function isFocusLost(): boolean {
  if (typeof document === "undefined") return false;
  const active = document.activeElement;
  return (
    !active ||
    active === document.body ||
    active === document.documentElement ||
    !active.isConnected
  );
}

const ROUTE_FOCUS_SELECTORS = [
  "#xy-main h1",
  "main h1",
  '[role="main"] h1',
  "#xy-main",
  "main",
  '[role="main"]',
] as const;

function resolveFocusTarget(
  focusTarget: ViewTransitionOptions["focusTarget"],
  type?: string,
): HTMLElement | null {
  if (focusTarget === null || typeof document === "undefined") {
    return null;
  }
  if (typeof focusTarget === "function") {
    return focusTarget();
  }
  if (typeof focusTarget === "string") {
    return document.querySelector<HTMLElement>(focusTarget);
  }
  if (focusTarget) {
    return focusTarget;
  }
  if (type === "route" && isFocusLost()) {
    for (const selector of ROUTE_FOCUS_SELECTORS) {
      const candidate = document.querySelector<HTMLElement>(selector);
      if (candidate) return candidate;
    }
  }
  return null;
}

const NATIVELY_FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "iframe",
  "summary",
  '[contenteditable="true"]',
  "[tabindex]",
].join(", ");

function routeFocusAfterTransition(
  focusTarget: ViewTransitionOptions["focusTarget"],
  type?: string,
): void {
  const target = resolveFocusTarget(focusTarget, type);
  if (!target || !target.isConnected) return;
  if (!target.matches(NATIVELY_FOCUSABLE_SELECTOR)) {
    target.setAttribute("tabindex", "-1");
  }
  try {
    target.focus({ preventScroll: true });
  } catch {
    // Ignore focus errors in restricted/detached environments.
  }
}

function skipActiveTransition(): void {
  if (!activeTransition) return;
  const previous = activeTransition;
  activeTransition = null;
  try {
    previous.skipTransition?.();
  } catch {
    // Ignore errors from already-settled transitions.
  }
}

/**
 * Progressive same-document View Transitions wrapper.
 * - Cancels any in-flight transition via `skipTransition()` before starting a new one.
 * - Swallows rejections on `ready`, `updateCallbackDone`, and `finished` so aborts or
 *   Chromium DOM-update timeouts never surface as unhandled promise rejections.
 * - Bypasses root snapshots under `prefers-reduced-motion: reduce`, hidden tabs, or
 *   compact mobile route switches (where `usePageMotion` handles push/pop motion).
 * - Avoids forcing `flushSync` on heavy/lazy `"route"` transitions while keeping
 *   lightweight transitions (`"theme"`, toggles) synchronous and crisp.
 * - Routes keyboard focus cleanly to `focusTarget` (or the updated main view heading/
 *   container when focus is lost to `document.body`) once the transition settles.
 */
export function runViewTransition(
  update: () => void,
  options: ViewTransitionOptions = {},
): void {
  const { enabled = true, type, sync = type !== "route", focusTarget } = options;

  skipActiveTransition();

  if (
    !enabled ||
    typeof document === "undefined" ||
    typeof document.startViewTransition !== "function" ||
    document.visibilityState === "hidden" ||
    prefersReducedMotion() ||
    isCompactMobileRoute(type)
  ) {
    update();
    if (focusTarget !== undefined || type === "route") {
      routeFocusAfterTransition(focusTarget, type);
    }
    return;
  }

  const root = document.documentElement;
  if (type) root.dataset.vtType = type;

  let updated = false;
  try {
    const transition = document.startViewTransition(() => {
      updated = true;
      if (sync) {
        flushSync(update);
      } else {
        update();
      }
    }) as ViewTransitionLike | undefined;

    if (!transition) {
      if (type && root.dataset.vtType === type) {
        delete root.dataset.vtType;
      }
      routeFocusAfterTransition(focusTarget, type);
      return;
    }

    activeTransition = transition;
    transition.ready?.catch(swallowRejection);
    transition.updateCallbackDone?.catch(swallowRejection);

    const onSettled = () => {
      if (activeTransition === transition) {
        activeTransition = null;
      }
      if (type && root.dataset.vtType === type) {
        delete root.dataset.vtType;
      }
      routeFocusAfterTransition(focusTarget, type);
    };

    if (transition.finished) {
      void transition.finished.then(onSettled, onSettled).catch(swallowRejection);
    } else {
      onSettled();
    }
  } catch {
    activeTransition = null;
    if (type && root.dataset.vtType === type) {
      delete root.dataset.vtType;
    }
    if (!updated) {
      update();
    }
    routeFocusAfterTransition(focusTarget, type);
  }
}
