import { QueryClientProvider } from "@tanstack/react-query";
import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { parseOAuthReturnHash } from "./auth/oauthReturnChannel";

const OAuthReturnGate = lazy(() =>
  import("./auth/OAuthReturnGate").then((m) => ({ default: m.OAuthReturnGate })),
);
// 逐文件引入样式（而非 CSS 的 @import 链）：后者不会被登记进 Vite 模块图，改样式不热更新。
import "./styles/entry";
import { registerOfflineShell } from "./offline";
import { scheduleAfterLoadIdle } from "./platform/idleSchedule";
import { scheduleIdleRoutePrefetch } from "./routes/routePrefetch";
import { initSecurityShield } from "./security/securityShield";
import { initAccessibleFormValidation } from "./platform/accessibleFormValidation";
import { appQueryClient } from "./platform/queryClient";
import { bootScriptMode, prebootScriptMode } from "./locale/scriptMode.js";
import { applyReadingScale, readReadingScale } from "./shell/readingScale";

initSecurityShield();
initAccessibleFormValidation();
applyReadingScale(readReadingScale());
prebootScriptMode();
bootScriptMode();

// Safari on iOS 只在页面监听触摸时才对触摸应用 :active。一个空的 passive
// touchstart 监听即可启用全局按压反馈（参见 styles/v2/base.css 的 :active 规则）。
document.addEventListener("touchstart", () => {}, { passive: true });

function dismissBootSplash(): void {
  const splash = document.getElementById("xy-boot-splash");
  if (!splash) return;
  const finish = () => {
    splash.classList.add("is-ready");
    let removed = false;
    const remove = () => {
      if (removed) return;
      removed = true;
      splash.remove();
    };
    splash.addEventListener("transitionend", remove, { once: true });
    window.setTimeout(remove, 420);
  };
  if (typeof window.requestAnimationFrame === "function") {
    window.requestAnimationFrame(() => window.requestAnimationFrame(finish));
  } else {
    finish();
  }
}

function RootApplication() {
  const [oauthReturn, setOauthReturn] = useState(() => parseOAuthReturnHash(window.location.hash));
  useEffect(() => {
    const onHashChange = () => {
      const next = parseOAuthReturnHash(window.location.hash);
      if (next) setOauthReturn(next);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
  if (oauthReturn) {
    return (
      <Suspense fallback={null}>
        <OAuthReturnGate key={oauthReturn.attemptId} payload={oauthReturn} onDone={() => setOauthReturn(null)} />
      </Suspense>
    );
  }
  return <App />;
}

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={appQueryClient}>
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion="user">
        <RootApplication />
      </MotionConfig>
    </LazyMotion>
  </QueryClientProvider>,
);

dismissBootSplash();

// 首帧渲染后立即异步加载霞鹜文楷、Noto Sans SC 与 JetBrains Mono，避免阻塞 FCP。
if (typeof window.requestAnimationFrame === "function") {
  window.requestAnimationFrame(() => {
    void import("./styles/asyncFonts");
  });
} else {
  void import("./styles/asyncFonts");
}

// 离线壳注册与高频路由预热延后至页面 load + 空闲，避免首屏带宽争抢。
scheduleAfterLoadIdle(() => {
  void registerOfflineShell();
}, 1500);
scheduleAfterLoadIdle(() => {
  scheduleIdleRoutePrefetch();
}, 2200);
