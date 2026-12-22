import type { QueryClient } from "@tanstack/react-query";
import {
  createBrowserHistory,
  createMemoryHistory,
  createRouter,
  type RouterHistory,
} from "@tanstack/react-router";
import { resolveRouterBasepath } from "../platform/appBaseUrl";
import { appQueryClient } from "../platform/queryClient";
import { routeTree } from "../routeTree.gen";
import { withAppBasepath, type Route } from "./appRoute";
import type { OriginRootPage } from "./workbenchNavigationHistory";

declare module "@tanstack/react-router" {
  interface HistoryState {
    xuanyu?: Route;
    xuanyuCanBack?: boolean;
    xuanyuOriginPage?: OriginRootPage;
    xuanyuChartDepth?: number;
    aiUsesDirectionSource?: boolean;
  }
}

export interface CreateAppRouterOptions {
  history?: RouterHistory;
  queryClient?: QueryClient;
  basepath?: string;
}

let activeAppRouter: AppRouter | null = null;

export function setActiveAppRouter(router: AppRouter | null): void {
  activeAppRouter = router;
}

/**
 * Navigates to a clean Xuanyu app route (e.g. `"/home"`, `"/dianji"`, `"/xuanshi"`, `"/lidian/verify"`,
 * `"/profile?tab=charts"`, `"/member"`) via the active TanStack Router instance.
 */
export function navigateAppPath(
  to: string,
  options?: { replace?: boolean; state?: Record<string, unknown> },
): void {
  const target = to.startsWith("/") ? to : `/${to}`;
  if (activeAppRouter) {
    const historyHref =
      activeAppRouter.basepath && activeAppRouter.basepath !== "/"
        ? withAppBasepath(target)
        : target;
    if (options?.replace) {
      activeAppRouter.history.replace(historyHref, options.state);
    } else {
      activeAppRouter.history.push(historyHref, options?.state);
    }
    activeAppRouter.history.flush();
    return;
  }
  if (typeof window !== "undefined") {
    const full = withAppBasepath(target);
    if (options?.replace) {
      window.history.replaceState(options.state ?? window.history.state, "", full);
    } else {
      window.history.pushState(options?.state ?? null, "", full);
    }
    window.dispatchEvent(new PopStateEvent("popstate", { state: options?.state ?? window.history.state }));
  }
}

/**
 * Creates the canonical Browser History TanStack Router for Xuanyu (no hash shims, no legacy aliases).
 */
export function createAppRouter(options: CreateAppRouterOptions = {}) {
  const isBrowser = typeof window !== "undefined";
  const basepath =
    options.basepath ??
    (isBrowser ? resolveRouterBasepath(window.location.pathname) : "/");

  if (!options.history && isBrowser) {
    // Preserve any existing history.state.xuanyu before createBrowserHistory initializes __TSR_key.
    try {
      const existing = window.history.state as Record<string, unknown> | null | undefined;
      if (existing && typeof existing === "object" && !existing.__TSR_key && !existing.key) {
        const key = Math.random().toString(36).slice(2, 10);
        window.history.replaceState({ ...existing, __TSR_index: 0, key, __TSR_key: key }, "");
      }
    } catch {
      /* ignore restricted history environments */
    }
  }

  const history =
    options.history ??
    (isBrowser
      ? createBrowserHistory()
      : createMemoryHistory({ initialEntries: ["/home"] }));
  const queryClient = options.queryClient ?? appQueryClient;

  return createRouter({
    routeTree,
    history,
    basepath,
    context: {
      queryClient,
    },
    // Scroll position is managed by useAppCoreState (per-page scroll memory) and MobileStackDrillDown;
    // disable TanStack Router's default scroll-to-top so same-URL history stack entries never reset window.scrollY.
    scrollRestoration: () => false,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module "@tanstack/react-router" {
  interface Register {
    router: AppRouter;
  }
}
