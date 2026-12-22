import { Suspense, lazy } from "react";

const LazyQueryDevtools =
  import.meta.env.DEV && !import.meta.env.VITEST
    ? lazy(() =>
        import("@tanstack/react-query-devtools").then((mod) => ({
          default: mod.ReactQueryDevtools,
        })),
      )
    : null;

const LazyRouterDevtools =
  import.meta.env.DEV && !import.meta.env.VITEST
    ? lazy(() =>
        import("@tanstack/react-router-devtools").then((mod) => ({
          default: mod.TanStackRouterDevtools,
        })),
      )
    : null;

function isDevtoolsEnabled(): boolean {
  if (!import.meta.env.DEV || import.meta.env.VITEST) return false;
  try {
    return window.localStorage.getItem("xuanyu.devtools") === "1";
  } catch {
    return false;
  }
}

export function DevToolsHost({ withRouter = false }: { withRouter?: boolean }) {
  if (!isDevtoolsEnabled() || !LazyQueryDevtools) return null;
  return (
    <Suspense fallback={null}>
      <LazyQueryDevtools buttonPosition="bottom-left" />
      {withRouter && LazyRouterDevtools ? <LazyRouterDevtools position="bottom-right" /> : null}
    </Suspense>
  );
}
