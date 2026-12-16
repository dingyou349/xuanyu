import type { ReactNode } from "react";
import type { SiteCopy } from "./content/types";
import type { ResolvedRoute } from "./routes";
import { ThemeProvider } from "./theme";
import { SiteFooter } from "./components/SiteFooter";
import { SiteHeader } from "./components/SiteHeader";

interface SiteShellProps {
  pathname: string;
  route: ResolvedRoute;
  copy: SiteCopy;
  page: ReactNode;
}

/**
 * 官网统一页面外壳，供 SSR 预渲染（App.tsx）与客户端按路由水合（main.tsx）共用，
 * 保证服务端与客户端产出 100% 一致的 DOM 结构。
 */
export function SiteShell({ pathname, route, copy, page }: SiteShellProps) {
  const isHome = route.page === "home";
  return (
    <ThemeProvider>
      <div id="top" className={`site flex min-h-screen flex-col site--${route.locale} site--page-${route.page}`}>
        <a className="skip-link" href="#main-content">
          {copy.nav.skipToContent}
        </a>
        <SiteHeader pathname={pathname} locale={route.locale} copy={copy} />
        <main id="main-content" className="min-w-0 flex-[1_0_auto]" tabIndex={-1}>
          {page}
        </main>
        <SiteFooter pathname={pathname} locale={route.locale} copy={copy} isHome={isHome} />
      </div>
    </ThemeProvider>
  );
}
