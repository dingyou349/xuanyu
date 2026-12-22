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
import "./styles/cinema.css";
import "./pages/About.css";
import "./pages/Changelog.css";
import "./pages/Download.css";
import "./pages/Docs.css";
import "./pages/Features.css";
import { createBrowserHistory, RouterProvider } from "@tanstack/react-router";
import { createRoot, hydrateRoot } from "react-dom/client";
import { createSiteRouter } from "./router";

async function mountSite() {
  const container = document.getElementById("root");
  if (!container) throw new Error("Missing #root container");

  const router = createSiteRouter(createBrowserHistory());
  if (container.hasChildNodes()) {
    // 静态预渲染水合时对齐服务端 <Matches> 结构（避免客户端额外包裹顶层 Suspense 引发 React #418）
    router.ssr = { manifest: undefined };
  }
  await router.load();

  const app = <RouterProvider router={router} />;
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
