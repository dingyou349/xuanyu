import "./styles/tailwind.css";
import "./styles/theme-colors.css";
import "../../shared/design/motion-tokens.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/chrome.css";
import "./styles/primitives.css";
import "./styles/luxury.css";
import "./styles/motion.css";
// 官网全部页面样式体量很小，保留在首屏 CSS 中避免静态预渲染页面发生 FOUC；
// 4 套字体包的 460+ 条 @font-face 则拆入 asyncFonts.ts 在水合后异步加载。
import "./components/landing/LandingHero.css";
import "./components/landing/LandingShowcase.css";
import "./components/landing/LandingClosing.css";
import "./styles/taste-system.css";
import "./pages/About.css";
import "./pages/Changelog.css";
import "./pages/Download.css";
import "./pages/Docs.css";
import "./pages/Features.css";
import type { ReactNode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import type { Locale, PageId, SiteCopy } from "./content/types";
import { resolveRoute } from "./routes";
import { SiteShell } from "./SiteShell";

async function loadLocaleCopy(locale: Locale): Promise<SiteCopy> {
  if (locale === "en") {
    const mod = await import("./content/en");
    return mod.en;
  }
  const mod = await import("./content/zh");
  return mod.zh;
}

type PageRenderer = (locale: Locale, copy: SiteCopy, pathname: string) => ReactNode;

async function loadPageRenderer(page: PageId): Promise<PageRenderer> {
  switch (page) {
    case "home": {
      const { Home } = await import("./pages/Home");
      return (locale, copy, pathname) => <Home locale={locale} copy={copy} pathname={pathname} />;
    }
    case "features": {
      const { Features } = await import("./pages/Features");
      return (locale, copy) => <Features locale={locale} copy={copy} />;
    }
    case "guide": {
      const { Guide } = await import("./pages/Guide");
      return (locale, copy) => <Guide locale={locale} copy={copy} />;
    }
    case "download": {
      const { Download } = await import("./pages/Download");
      return (locale, copy) => <Download locale={locale} copy={copy} />;
    }
    case "changelog": {
      const { Changelog } = await import("./pages/Changelog");
      return (locale, copy) => <Changelog locale={locale} copy={copy} />;
    }
    case "about": {
      const { About } = await import("./pages/About");
      return (locale, copy) => <About locale={locale} copy={copy} />;
    }
    case "legal": {
      const { Legal } = await import("./pages/Legal");
      return (locale, copy) => <Legal locale={locale} copy={copy} />;
    }
    default: {
      const { NotFound } = await import("./pages/NotFound");
      return (locale, copy) => <NotFound locale={locale} copy={copy} />;
    }
  }
}

async function mountSite() {
  const container = document.getElementById("root");
  if (!container) throw new Error("Missing #root container");

  const pathname = window.location.pathname;
  const route = resolveRoute(pathname);
  const [copy, renderPage] = await Promise.all([
    loadLocaleCopy(route.locale),
    loadPageRenderer(route.page),
  ]);
  const page = renderPage(route.locale, copy, pathname);

  const app = <SiteShell pathname={pathname} route={route} copy={copy} page={page} />;
  if (container.hasChildNodes()) {
    hydrateRoot(container, app);
  } else {
    createRoot(container).render(app);
  }

  // 首屏水合后异步加载 4 套品牌字体，避免阻塞首帧绘制。
  if (typeof window.requestAnimationFrame === "function") {
    window.requestAnimationFrame(() => {
      void import("./styles/asyncFonts");
    });
  } else {
    void import("./styles/asyncFonts");
  }
}

void mountSite();
