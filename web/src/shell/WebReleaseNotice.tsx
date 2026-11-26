import { useEffect, useState } from "react";
import { useToastManager } from "../components/ui/toast";
import { checkWebRelease, prepareWebReleaseRefresh, readWebRelease } from "../platform/webRelease";

const CHECK_INTERVAL_MS = 5 * 60_000;
const REQUEST_TIMEOUT_MS = 8_000;
const navigateToRelease = (href: string) => window.location.replace(href);
const requestSignal = (signal: AbortSignal) => typeof AbortSignal.any === "function" && typeof AbortSignal.timeout === "function"
  ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])
  : signal;

export function WebReleaseNotice({ navigate = navigateToRelease }: { navigate?: (href: string) => void }) {
  if (typeof document === "undefined") return null;
  const local = readWebRelease(document);
  return local ? <WebReleaseCheck local={local} navigate={navigate} /> : null;
}

function WebReleaseCheck({ local, navigate }: { local: string; navigate: (href: string) => void }) {
  const [published, setPublished] = useState<string | null>(null);
  const { add, close, update } = useToastManager();

  useEffect(() => {
    const root = new URL(".", document.baseURI);
    if (root.origin !== window.location.origin) return;
    const lifetime = new AbortController();
    let pending = false;
    async function check() {
      if (pending || document.visibilityState === "hidden" || navigator.onLine === false) return;
      pending = true;
      try {
        const signal = requestSignal(lifetime.signal);
        const version = await checkWebRelease(root, signal);
        if (version && !signal.aborted) setPublished(version === local ? null : version);
      } catch {
        // A temporary network failure does not tell us anything about the installed version.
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
    if (!published) return;
    const lifetime = new AbortController();
    const id = `web-release-${published}`;
    let refreshing = false;
    const actionProps = { children: "刷新更新", onClick: () => { void refresh(); } };
    async function refresh() {
      if (!published || refreshing || lifetime.signal.aborted) return;
      refreshing = true;
      update(id, { actionProps: { ...actionProps, disabled: true } });
      try {
        const signal = requestSignal(lifetime.signal);
        const target = await prepareWebReleaseRefresh(window.location.href, published, signal);
        if (target && !signal.aborted) {
          navigate(target);
          return;
        }
      } catch {
        // Preserve the current document and let the user retry.
      }
      if (!lifetime.signal.aborted) update(id, { title: "新版暂时无法加载，请稍后重试。", actionProps });
      refreshing = false;
    }

    add({ id, title: "玄语有新版本", type: "info", priority: "low", timeout: 0, actionProps,
      onClose: () => lifetime.abort() });
    return () => {
      lifetime.abort();
      close(id);
    };
  }, [add, close, navigate, published, update]);

  return null;
}
