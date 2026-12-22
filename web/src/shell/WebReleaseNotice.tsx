import { useEffect, useRef, useState } from "react";
import { RefreshCw, Sparkles, X } from "lucide-react";
import { Button } from "../components/ui/button";
import { resolveAppRootUrl } from "../platform/appBaseUrl";
import { browserCalculationAssets, type BrowserCalculationAssets } from "../platform/browserCalculationAssets";
import {
  checkWebReleaseInfo,
  prepareWebReleaseRefresh,
  readWebRelease,
  type WebReleaseCheckResult,
} from "../platform/webRelease";

const CHECK_INTERVAL_MS = 5 * 60_000;
const REQUEST_TIMEOUT_MS = 15_000;
export const WEB_RELEASE_AUTO_ATTEMPT_KEY = "xuanyu.webRelease.autoAttempt";
const navigateToRelease = (href: string) => window.location.replace(href);
const requestSignal = (signal: AbortSignal) =>
  typeof AbortSignal.any === "function" && typeof AbortSignal.timeout === "function"
    ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])
    : signal;

type UpdateStatus =
  | { version: string; phase: "ready" }
  | { version: string; phase: "updating" }
  | { version: string; phase: "retry"; reason: "unavailable" | "loop-blocked" };

function readAutoAttempt(): string | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage.getItem(WEB_RELEASE_AUTO_ATTEMPT_KEY) : null;
  } catch {
    return null;
  }
}

function writeAutoAttempt(token: string) {
  try {
    if (typeof window !== "undefined") window.sessionStorage.setItem(WEB_RELEASE_AUTO_ATTEMPT_KEY, token);
  } catch {
    // Storage may be unavailable in restricted contexts.
  }
}

function clearAutoAttempt() {
  try {
    if (typeof window !== "undefined") window.sessionStorage.removeItem(WEB_RELEASE_AUTO_ATTEMPT_KEY);
  } catch {
    // Storage may be unavailable in restricted contexts.
  }
}

function sameEngineAssets(local: BrowserCalculationAssets | null, remote?: BrowserCalculationAssets): boolean {
  if (!local || !remote) return false;
  if (local.wasm.sha256 !== remote.wasm.sha256) return false;
  if (local.catalogVersion && remote.catalogVersion && local.catalogVersion !== remote.catalogVersion) return false;
  if (local.ephemeris.length !== remote.ephemeris.length) return false;
  const map = new Map(local.ephemeris.map((item) => [item.name, item.sha256]));
  if (!remote.ephemeris.every((item) => map.get(item.name) === item.sha256)) return false;
  const localPacks = local.dataPacks ?? [];
  const remotePacks = remote.dataPacks ?? [];
  if (localPacks.length !== remotePacks.length) return false;
  const packMap = new Map(localPacks.map((item) => [item.id, item.sha256]));
  return remotePacks.every((item) => packMap.get(item.id) === item.sha256);
}

export function WebReleaseNotice({ navigate = navigateToRelease }: { navigate?: (href: string) => void }) {
  if (typeof document === "undefined") return null;
  const local = readWebRelease(document);
  return local ? <WebReleaseCheck local={local} navigate={navigate} /> : null;
}

function WebReleaseCheck({ local, navigate }: { local: string; navigate: (href: string) => void }) {
  const [published, setPublished] = useState<WebReleaseCheckResult | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const applyRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const previousAttempt = readAutoAttempt();
    if (previousAttempt && !previousAttempt.startsWith(`${local}->`)) {
      clearAutoAttempt();
    }

    const root = new URL(resolveAppRootUrl());
    if (root.origin !== window.location.origin) return;
    const lifetime = new AbortController();
    let pending = false;

    async function check() {
      if (pending || document.visibilityState === "hidden" || navigator.onLine === false) return;
      pending = true;
      try {
        const signal = requestSignal(lifetime.signal);
        const info = await checkWebReleaseInfo(root, signal);
        if (info && !signal.aborted) {
          setPublished((prev) => {
            if (info.version === local) return null;
            return prev?.version === info.version ? prev : info;
          });
        }
      } catch {
        // Temporary network failures do not alter the current installed version.
      } finally {
        pending = false;
      }
    }

    const activate = () => { void check(); };
    activate();
    const timer = window.setInterval(activate, CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", activate);
    window.addEventListener("focus", activate);
    window.addEventListener("online", activate);
    return () => {
      lifetime.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", activate);
      window.removeEventListener("focus", activate);
      window.removeEventListener("online", activate);
    };
  }, [local]);

  useEffect(() => {
    if (!published) {
      applyRef.current = null;
      return;
    }
    const publishedVersion = published.version;
    const attemptToken = `${local}->${publishedVersion}`;
    const lifetime = new AbortController();
    let refreshing = false;

    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      const root = new URL(resolveAppRootUrl());
      void navigator.serviceWorker.getRegistration?.(root.href)
        .then((registration) => registration?.update())
        .catch(() => {});
    }

    const blockedByLoopGuard = readAutoAttempt() === attemptToken;
    setStatus(
      blockedByLoopGuard
        ? { version: publishedVersion, phase: "retry", reason: "loop-blocked" }
        : { version: publishedVersion, phase: "ready" },
    );

    async function applyUpdate() {
      if (refreshing || lifetime.signal.aborted) return;
      refreshing = true;
      setStatus({ version: publishedVersion, phase: "updating" });
      try {
        const signal = requestSignal(lifetime.signal);
        const target = await prepareWebReleaseRefresh(window.location.href, publishedVersion, signal);
        if (target && !signal.aborted && !lifetime.signal.aborted) {
          writeAutoAttempt(attemptToken);
          navigate(target);
          return;
        }
      } catch {
        // Preserve the current document and let the user retry.
      }
      refreshing = false;
      if (!lifetime.signal.aborted) {
        setStatus({ version: publishedVersion, phase: "retry", reason: "unavailable" });
      }
    }

    applyRef.current = () => { void applyUpdate(); };

    return () => {
      lifetime.abort();
      applyRef.current = null;
    };
  }, [local, navigate, published]);

  if (!published || dismissedVersion === published.version) return null;

  const attemptToken = `${local}->${published.version}`;
  const currentStatus: UpdateStatus =
    status?.version === published.version
      ? status
      : readAutoAttempt() === attemptToken
        ? { version: published.version, phase: "retry", reason: "loop-blocked" }
        : { version: published.version, phase: "ready" };

  const engineUnchanged = sameEngineAssets(browserCalculationAssets, published.engine);
  const updating = currentStatus.phase === "updating";
  const title = updating ? "正在更新版本" : "发现新版本";
  const description = updating
    ? "正在准备最新内容，请稍候…"
    : currentStatus.phase === "retry"
      ? currentStatus.reason === "loop-blocked"
        ? "新版未能自动生效，可点击「立即更新」重试。"
        : "新版暂时无法加载，请稍后重试。"
      : engineUnchanged
        ? "玄语已发布界面更新，点击即可平滑切换；你当前的编辑不会被打断。"
        : "玄语已发布新版本，建议在保存当前内容后更新。";

  return (
    <aside
      role="status"
      aria-live="polite"
      aria-label="版本更新提示"
      data-testid="web-release-banner"
      className="fixed right-3 bottom-[calc(4.5rem+var(--xy-safe-bottom,0px))] left-3 z-(--xy-z-toast,900) mx-auto max-w-[440px] rounded-2xl border border-xy-border-strong bg-xy-surface-raised/95 p-3.5 text-xy-text shadow-(--xy-shadow-floating) backdrop-blur-md sm:right-5 sm:bottom-5 sm:left-auto sm:mx-0"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-xy-accent/12 text-xy-accent">
          {updating ? <RefreshCw size={15} className="animate-spin" aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <strong className="text-sm font-semibold text-xy-text">{title}</strong>
            <button
              type="button"
              aria-label="稍后提醒更新"
              disabled={updating}
              onClick={() => setDismissedVersion(published.version)}
              className="inline-flex size-7 items-center justify-center rounded-full text-xy-text-muted transition-colors hover:bg-xy-surface-sunken hover:text-xy-text disabled:opacity-40"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1 mb-0 text-xs leading-relaxed text-xy-text-secondary">{description}</p>
          <div className="mt-3 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-(--xy-touch) sm:min-h-8"
              disabled={updating}
              onClick={() => setDismissedVersion(published.version)}
            >
              稍后
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              className="min-h-(--xy-touch) sm:min-h-8"
              disabled={updating}
              onClick={() => { applyRef.current?.(); }}
            >
              {updating ? "正在更新…" : "立即更新"}
            </Button>
          </div>
        </div>
      </div>
    </aside>
  );
}
