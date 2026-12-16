import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

interface TurnstileApi {
  render(target: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

export function resolveAppTurnstileTheme(explicitTheme?: "light" | "dark"): "light" | "dark" {
  if (explicitTheme === "light" || explicitTheme === "dark") return explicitTheme;
  if (typeof document === "undefined") return "light";
  const root = document.documentElement;
  const appearance = root.getAttribute("data-horosa-appearance");
  if (appearance === "dark") return "dark";
  if (appearance === "light") return "light";
  const themeId = root.getAttribute("data-theme") || document.querySelector("[data-theme]")?.getAttribute("data-theme");
  return themeId === "ink" ? "dark" : "light";
}

let loading: Promise<TurnstileApi> | null = null;
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (loading) return loading;
  loading = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    const timer = window.setTimeout(() => fail(), 15_000);
    const fail = () => {
      window.clearTimeout(timer);
      script.remove();
      loading = null;
      reject(new Error("verification unavailable"));
    };
    script.onload = () => {
      window.clearTimeout(timer);
      if (window.turnstile) resolve(window.turnstile);
      else fail();
    };
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}

export interface TurnstileWidgetProps {
  siteKey: string;
  action: string;
  theme?: "light" | "dark";
  resetKey?: number;
  ariaLabel?: string;
  readyText?: string;
  compactStatus?: boolean;
  onToken: (token: string | null) => void;
}

export function TurnstileWidget({
  siteKey,
  action,
  theme,
  resetKey = 0,
  ariaLabel = "人机安全验证",
  readyText = "人机验证已完成。",
  compactStatus = false,
  onToken,
}: TurnstileWidgetProps) {
  const host = useRef<HTMLDivElement>(null);
  const callback = useRef(onToken);
  callback.current = onToken;
  const [attempt, setAttempt] = useState(0);
  const [widgetSize, setWidgetSize] = useState<"compact" | "flexible">("flexible");
  const [appTheme, setAppTheme] = useState<"light" | "dark">(() => resolveAppTurnstileTheme(theme));
  const [status, setStatus] = useState<"loading" | "ready" | "expired" | "error">("loading");

  useEffect(() => {
    setAppTheme(resolveAppTurnstileTheme(theme));
    if (theme === "light" || theme === "dark" || typeof document === "undefined" || typeof MutationObserver === "undefined") {
      return undefined;
    }
    const syncTheme = () => setAppTheme(resolveAppTurnstileTheme());
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-horosa-appearance"],
    });
    const appRoot = document.querySelector("[data-theme]");
    if (appRoot && appRoot !== document.documentElement) {
      observer.observe(appRoot, {
        attributes: true,
        attributeFilter: ["data-theme", "data-horosa-appearance"],
      });
    }
    return () => observer.disconnect();
  }, [theme]);

  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    const measure = () => {
      const width = element.getBoundingClientRect().width;
      if (width > 0) setWidgetSize(width < 300 ? "compact" : "flexible");
    };
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => {
    let alive = true;
    let widget: string | undefined;
    let api: TurnstileApi | undefined;
    callback.current(null);
    setStatus("loading");
    void loadTurnstile()
      .then((loaded) => {
        if (!alive || !host.current) return;
        api = loaded;
        widget = loaded.render(host.current, {
          sitekey: siteKey,
          action,
          theme: appTheme,
          size: widgetSize,
          callback: (token: unknown) => {
            if (!alive || typeof token !== "string" || !token || token.length > 2048) return;
            callback.current(token);
            setStatus("ready");
          },
          "expired-callback": () => {
            if (alive) {
              callback.current(null);
              setStatus("expired");
            }
          },
          "error-callback": () => {
            if (alive) {
              callback.current(null);
              setStatus("error");
            }
          },
        });
      })
      .catch(() => {
        if (alive) {
          callback.current(null);
          setStatus("error");
        }
      });
    return () => {
      alive = false;
      if (widget && api) api.remove(widget);
    };
  }, [siteKey, action, attempt, resetKey, widgetSize, appTheme]);

  const statusText =
    status === "loading"
      ? "正在进行人机验证…"
      : status === "ready"
        ? readyText
        : status === "expired"
          ? "验证已过期，请重新验证。"
          : "验证暂不可用，请检查网络后重试。";

  return (
    <div className="grid gap-1.5">
      <div ref={host} aria-label={ariaLabel} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={compactStatus ? "text-xs text-xy-text-secondary" : undefined} role="status">
          {statusText}
        </p>
        {(status === "expired" || status === "error") && (
          <ShadcnButton
            variant="link"
            size="sm"
            type="button"
            className="h-auto px-0"
            onClick={() => setAttempt((value) => value + 1)}
          >
            重新验证
          </ShadcnButton>
        )}
      </div>
    </div>
  );
}
