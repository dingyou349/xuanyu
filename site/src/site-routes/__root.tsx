import { createRootRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { resolveRoute } from "../routes";
import { PAGE_SEO } from "../seo";
import { SiteShell } from "../SiteShell";
import { loadLocaleCopy } from "./-copyLoader";

export const Route = createRootRoute({
  beforeLoad: async ({ location }) => {
    const resolved = resolveRoute(location.pathname);
    const copy = await loadLocaleCopy(resolved.locale);
    return {
      pathname: location.pathname,
      resolved,
      copy,
    };
  },
  component: RootLayout,
});

function RootLayout() {
  const { pathname, resolved, copy } = Route.useRouteContext();
  const hash = useRouterState({ select: (state) => state.location.hash });
  const initialMountRef = useRef(true);

  useEffect(() => {
    const seo = PAGE_SEO[resolved.page][resolved.locale];
    document.title = seo.title;
    document.documentElement.lang = resolved.locale === "zh" ? "zh-CN" : "en";
  }, [resolved.page, resolved.locale]);

  useEffect(() => {
    if (initialMountRef.current) {
      initialMountRef.current = false;
      return;
    }
    if (hash) {
      const target = document.getElementById(hash);
      if (target) {
        target.scrollIntoView({ behavior: "auto" });
        return;
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [pathname, hash]);

  return <SiteShell pathname={pathname} route={resolved} copy={copy} page={<Outlet />} />;
}
