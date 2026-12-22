import { flushSync } from "react-dom";
import { prepareMorphBeforeTransition, type ActiveMorphHandle } from "./sharedElementMorph";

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

const RAPID_ROUTE_WINDOW_MS = 260;

let activeTransition: ViewTransitionLike | null = null;
let activeTransitionType: string | undefined = undefined;
let activeMorphHandle: ActiveMorphHandle | null = null;
let inTransitionUpdate = false;
let rapidRetargetUntil = 0;
let retargetFlagTimer: number | null = null;

export function isViewTransitionActive(): boolean {
  return inTransitionUpdate || activeTransition !== null;
}

/** 消费一次由快速路由抢断写下的重定位方向提示，供 `usePageMotion` 无缝接力。 */
export function consumeViewTransitionRetarget(): string | undefined {
  if (typeof document === "undefined") return undefined;
  const val = document.documentElement.dataset.vtRetarget;
  if (val) {
    delete document.documentElement.dataset.vtRetarget;
  }
  if (retargetFlagTimer !== null && typeof window !== "undefined") {
    window.clearTimeout(retargetFlagTimer);
    retargetFlagTimer = null;
  }
  return val;
}

function armRetargetHandoff(type: string | undefined): void {
  if (typeof document === "undefined" || !type) return;
  document.documentElement.dataset.vtRetarget = type;
  if (typeof window !== "undefined") {
    if (retargetFlagTimer !== null) window.clearTimeout(retargetFlagTimer);
    retargetFlagTimer = window.setTimeout(() => {
      delete document.documentElement.dataset.vtRetarget;
      retargetFlagTimer = null;
    }, 320);
  }
}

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

function supportsViewTransitionTypes(): boolean {
  return typeof window !== "undefined" && "ViewTransitionTypeSet" in window;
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
  if (isRouteType(type) && isFocusLost()) {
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
  if (activeMorphHandle) {
    activeMorphHandle.cleanup();
    activeMorphHandle = null;
  }
  if (!activeTransition) return;
  const previous = activeTransition;
  activeTransition = null;
  activeTransitionType = undefined;
  if (typeof document !== "undefined") {
    delete document.documentElement.dataset.vtActive;
    delete document.documentElement.dataset.vtType;
  }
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
 * - Bypasses root snapshots under `prefers-reduced-motion: reduce` or hidden tabs.
 * - Avoids forcing `flushSync` on heavy/lazy `"route"` transitions while keeping
 *   lightweight transitions (`"theme"`, toggles) synchronous and crisp.
 * - Routes keyboard focus cleanly to `focusTarget` (or the updated main view heading/
 *   container when focus is lost to `document.body`) once the transition settles.
 */
const SPACE_ORDER = ["home", "chart", "lidian", "dianji", "xuanshi", "community", "profile"] as const;
const DETAIL_PAGES = new Set(["chart", "astrodata", "verify", "member", "payment-return"]);
const LIDIAN_DRILL_SUBTABS = new Set(["astrodata", "verify"]);

export interface RouteTransitionSnapshot {
  page: string;
  step?: string;
  subtab?: string;
  menu?: string;
  mode?: string;
}

function isPlanetariumSnapshot(route: RouteTransitionSnapshot): boolean {
  return route.page === "planetarium" || (route.page === "lidian" && route.subtab === "planetarium");
}

function isDrillSnapshot(route: RouteTransitionSnapshot): boolean {
  if (DETAIL_PAGES.has(route.page)) return true;
  if (route.page === "lidian" && Boolean(route.subtab && LIDIAN_DRILL_SUBTABS.has(route.subtab))) return true;
  return false;
}

/**
 * Resolves the directional View Transition type between two canonical routes:
 * - Strictly separates parent→child drill-downs (`push` / `pop` with iOS Z-depth) from peer space switches (`tab-forward` / `tab-backward`).
 * - Skips WebGL planetarium snapshots to avoid framebuffer flicker.
 */
export function resolveRouteTransitionForRoutes(
  prev: RouteTransitionSnapshot,
  next: RouteTransitionSnapshot,
  prevMode: string,
  nextMode: string,
): string | undefined {
  if (isPlanetariumSnapshot(prev) || isPlanetariumSnapshot(next)) return undefined;

  if (prev.page === "chart" && next.page === "chart") {
    if (prev.menu !== next.menu || prev.subtab !== next.subtab || prev.mode !== next.mode) {
      return "technique-swap";
    }
    if (prev.step === "input" && next.step === "result") return "push";
    if (prev.step === "result" && next.step === "input") return "pop";
    return undefined;
  }

  const prevIsDrill = isDrillSnapshot(prev);
  const nextIsDrill = isDrillSnapshot(next);
  if (!prevIsDrill && nextIsDrill) return "push";
  if (prevIsDrill && !nextIsDrill) return "pop";

  if (prevMode !== nextMode) {
    const prevIdx = SPACE_ORDER.indexOf(prevMode as (typeof SPACE_ORDER)[number]);
    const nextIdx = SPACE_ORDER.indexOf(nextMode as (typeof SPACE_ORDER)[number]);
    if (prevIdx >= 0 && nextIdx >= 0) {
      return nextIdx > prevIdx ? "tab-forward" : "tab-backward";
    }
    return "route";
  }

  if (prev.page === next.page && prev.subtab === next.subtab && prev.step === next.step) {
    return undefined;
  }
  return "route";
}

export function resolveRouteTransitionType(
  prevPage: string,
  nextPage: string,
  prevMode: string,
  nextMode: string,
): string | undefined {
  return resolveRouteTransitionForRoutes({ page: prevPage }, { page: nextPage }, prevMode, nextMode);
}

function isRouteType(type?: string): boolean {
  return (
    type === "route" ||
    type === "push" ||
    type === "pop" ||
    type === "tab" ||
    type === "tab-forward" ||
    type === "tab-backward" ||
    type === "technique-swap"
  );
}

export function runViewTransition(
  update: () => void,
  options: ViewTransitionOptions = {},
): void {
  const { enabled = true, type, sync = !isRouteType(type), focusTarget } = options;
  const routeKind = isRouteType(type);
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  const interruptingRoute =
    routeKind &&
    ((activeTransition !== null && isRouteType(activeTransitionType)) || now < rapidRetargetUntil);

  skipActiveTransition();

  if (
    !enabled ||
    typeof document === "undefined" ||
    typeof document.startViewTransition !== "function" ||
    document.visibilityState === "hidden" ||
    prefersReducedMotion()
  ) {
    update();
    if (focusTarget !== undefined || routeKind) {
      routeFocusAfterTransition(focusTarget, type);
    }
    return;
  }

  // 智能路由抢断：连点切路由时直接跳过阻塞型全屏位图快照，交由 usePageMotion 连续弹簧重定位
  if (interruptingRoute) {
    rapidRetargetUntil = now + RAPID_ROUTE_WINDOW_MS;
    armRetargetHandoff(type);
    update();
    if (focusTarget !== undefined || routeKind) {
      routeFocusAfterTransition(focusTarget, type);
    }
    return;
  }

  const root = document.documentElement;
  root.dataset.vtActive = "true";
  if (type) root.dataset.vtType = type;

  const morphHandle = routeKind ? prepareMorphBeforeTransition() : null;
  activeMorphHandle = morphHandle;

  const clearFlags = () => {
    if (activeMorphHandle === morphHandle) {
      morphHandle?.cleanup();
      activeMorphHandle = null;
    }
    delete root.dataset.vtActive;
    if (type && root.dataset.vtType === type) {
      delete root.dataset.vtType;
    }
  };

  let updated = false;
  const runUpdate = () => {
    updated = true;
    inTransitionUpdate = true;
    try {
      if (sync || morphHandle) {
        flushSync(update);
      } else {
        update();
      }
      morphHandle?.activateDestination();
    } finally {
      inTransitionUpdate = false;
    }
  };

  try {
    const startFn = document.startViewTransition.bind(document) as unknown as (
      arg: (() => void) | { update: () => void; types?: string[] },
    ) => ViewTransitionLike | undefined;

    let transition: ViewTransitionLike | undefined;
    if (type && supportsViewTransitionTypes()) {
      try {
        transition = startFn({ update: runUpdate, types: [type] });
      } catch {
        if (!updated) transition = startFn(runUpdate);
      }
    } else {
      transition = startFn(runUpdate);
    }

    if (!transition) {
      clearFlags();
      routeFocusAfterTransition(focusTarget, type);
      return;
    }

    activeTransition = transition;
    activeTransitionType = type;
    transition.ready?.catch(swallowRejection);
    transition.updateCallbackDone?.catch(swallowRejection);

    const onSettled = () => {
      if (activeTransition !== transition) {
        return;
      }
      activeTransition = null;
      activeTransitionType = undefined;
      clearFlags();
      routeFocusAfterTransition(focusTarget, type);
    };

    if (transition.finished) {
      void transition.finished.then(onSettled, onSettled).catch(swallowRejection);
    } else {
      onSettled();
    }
  } catch {
    activeTransition = null;
    activeTransitionType = undefined;
    clearFlags();
    if (!updated) {
      update();
    }
    routeFocusAfterTransition(focusTarget, type);
  }
}
