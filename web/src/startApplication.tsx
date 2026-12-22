import { QueryClientProvider } from "@tanstack/react-query";
import { domMax, LazyMotion, MotionConfig } from "motion/react";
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
import { warmChartPersistentCache } from "./platform/chartPersistentCache";
import { scheduleAfterLoadIdle } from "./platform/idleSchedule";
import { isBundledMobileClient, usesDeviceBrowserCalculation } from "./platform/apiTransport";
import { warmBrowserCalculationEngine } from "./platform/browserCalculation";
import { scheduleDianjiBackgroundSync } from "./dianji/dianjiOfflineManager";
import { scheduleCloudDianjiBackgroundSync } from "./dianji/cloudDianjiOfflineManager";
import { getSession } from "./api/sessionState";
import { canBackgroundDownloadCoreEngine } from "./techniquePrewarm";
import { scheduleIdleRoutePrefetch } from "./routes/routePrefetch";
import { initSecurityShield } from "./security/securityShield";
import { initAccessibleFormValidation } from "./platform/accessibleFormValidation";
import { appQueryClient } from "./platform/queryClient";
import { bootScriptMode, prebootScriptMode } from "./locale/scriptMode.js";
import { applyReadingScale, readReadingScale } from "./shell/readingScale";
import { applyAccentColor, readAccentColor } from "./design/accentThemes";
import {
  consumeOpenRouterOAuthCallback,
  exchangeOpenRouterAuthCode,
  upsertOpenRouterProfileFromKey,
} from "./ai/openRouterAuth";

initSecurityShield();
initAccessibleFormValidation();
applyReadingScale(readReadingScale());
applyAccentColor(readAccentColor());
prebootScriptMode();
bootScriptMode();

// Immediately consume & strip any OpenRouter PKCE ?code= callback before React mounts
// so the one-time authorization code never lingers in URL history (F-M8).
const pendingOpenRouterCallback = consumeOpenRouterOAuthCallback();
if (pendingOpenRouterCallback) {
  void exchangeOpenRouterAuthCode(pendingOpenRouterCallback.code, pendingOpenRouterCallback.verifier)
    .then(({ key }) => {
      upsertOpenRouterProfileFromKey(key, pendingOpenRouterCallback.profileId);
    })
    .catch(() => {
      /* One-time PKCE verifier already cleared; user can re-initiate OAuth in AI settings. */
    });
}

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
    <LazyMotion features={domMax}>
      <MotionConfig reducedMotion="user">
        <RootApplication />
      </MotionConfig>
    </LazyMotion>
  </QueryClientProvider>,
);

dismissBootSplash();
void warmChartPersistentCache();

// 首帧渲染后立即异步加载霞鹜文楷、Noto Sans SC 与 JetBrains Mono，避免阻塞 FCP。
if (typeof window.requestAnimationFrame === "function") {
  window.requestAnimationFrame(() => {
    void import("./styles/asyncFonts");
  });
} else {
  void import("./styles/asyncFonts");
}

// 离线壳注册、本地 WASM 轻量预热与高频路由预取延后至页面 load + 空闲，避免首屏带宽争抢。
scheduleAfterLoadIdle(() => {
  void registerOfflineShell();
}, 1500);
scheduleAfterLoadIdle(() => {
  scheduleIdleRoutePrefetch();
  const queueDianjiIdleSync = () => {
    scheduleDianjiBackgroundSync({ priority: "background" });
    const uid = getSession()?.user.id;
    if (uid) {
      scheduleCloudDianjiBackgroundSync({ userId: uid, priority: "background" });
    }
  };
  if (usesDeviceBrowserCalculation()) {
    // 已安装客户端（Android 等）内置全量引擎资源，断网也可直接预热进内存；
    // 纯网页端优先静默预热排盘核心引擎，空闲收尾后再排队缓存典籍全库与云典文字书。
    const bundledMobile = isBundledMobileClient();
    void warmBrowserCalculationEngine({
      allowDownload: bundledMobile || canBackgroundDownloadCoreEngine(),
      bundledAssets: bundledMobile,
    })
      .catch(() => false)
      .finally(() => {
        scheduleAfterLoadIdle(queueDianjiIdleSync, 1500);
      });
  } else {
    scheduleAfterLoadIdle(queueDianjiIdleSync, 2000);
  }
}, 1200);
