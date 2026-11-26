/**
 * Horosa Tauri 2 Platform Bridge
 * Unified cross-platform abstraction for Tauri 2 (Desktop & Mobile) and Modern Web/PWA.
 */

declare global {
  interface Window {
    __TAURI_INTERNALS__?: Record<string, unknown>;
    __TAURI__?: Record<string, unknown>;
    /** 壳/部署注入的后端基址（与 web/src/api.ts 同源变量）。空串表示浏览器直连同源。 */
    HOROSA_API_BASE_URL?: string;
    /** 账号和服务端模型的基址；未设置时兼容原有后端基址。 */
    HOROSA_CLOUD_API_BASE_URL?: string;
  }
}

import { sanitizeCalculateBody } from "./calculateContractParams";
import { canpingChartFromRpc, canpingRpcPayload } from './canpingChart';
import { apiFetch } from "./apiTransport";
import { calculateSkillChart, pilotForChart } from '../techniques/chartAdapter';
import { usesSkill } from '../techniques/settings';

export type PlatformType = "ios" | "android" | "harmony" | "windows" | "macos" | "linux" | "web";
export type HapticStyle = "selection" | "light" | "medium" | "heavy";

export function isTauri(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__ || window.__TAURI__);
}

export function isMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const userAgent = navigator.userAgent.toLowerCase();
  return /iphone|ipad|ipod|android|mobile|harmony/i.test(userAgent);
}

export function getPlatform(): PlatformType {
  if (typeof navigator === "undefined") return "web";
  const userAgent = navigator.userAgent.toLowerCase();

  if (/iphone|ipad|ipod/i.test(userAgent)) return "ios";
  if (/android/i.test(userAgent)) return "android";
  // HarmonyOS NEXT 壳的 ArkWeb UA 含 OpenHarmony / ArkWeb，须早于 linux 判定（其 UA 也带 Linux 片段）。
  if (/harmony|arkweb/i.test(userAgent)) return "harmony";
  if (/win/i.test(userAgent)) return "windows";
  if (/mac/i.test(userAgent)) return "macos";
  if (/linux/i.test(userAgent)) return "linux";
  return "web";
}

/**
 * Triggers physical haptic feedback (iOS Taptic Engine / Android Vibrator / Web Vibration API).
 */
export function triggerHaptic(style: HapticStyle = "selection"): void {
  try {
    if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;

    switch (style) {
      case "selection":
        navigator.vibrate(8);
        break;
      case "light":
        navigator.vibrate(12);
        break;
      case "medium":
        navigator.vibrate([16, 20, 16]);
        break;
      case "heavy":
        navigator.vibrate([30, 40, 30]);
        break;
      default:
        navigator.vibrate(8);
    }
  } catch {
    // Graceful fallback on non-haptic environments
  }
}

/**
 * Safely updates application / window title
 */
export async function setWindowTitle(title: string): Promise<void> {
  if (typeof document !== "undefined") {
    document.title = title;
  }
  if (!isTauri()) return;

  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const appWindow = getCurrentWindow();
    await appWindow.setTitle(title);
  } catch {
    // Fallback quietly if window API is not available
  }
}

/**
 * Safely minimizes the window in desktop Tauri environment
 */
export async function minimizeWindow(): Promise<void> {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().minimize();
  } catch {}
}

/**
 * Safely toggles maximize/restore in desktop Tauri environment
 */
export async function toggleMaximizeWindow(): Promise<void> {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().toggleMaximize();
  } catch {}
}

/**
 * Safely closes the window in desktop Tauri environment
 */
export async function closeWindow(): Promise<void> {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().close();
  } catch {}
}

/**
 * Safely opens an external link in system browser across Tauri, Web, and WebView.
 */
export async function openExternalUrl(url: string): Promise<boolean> {
  if (typeof window === "undefined") return false;

  // 1. 如果在 Tauri 2 环境中，优先调用 Tauri 原生插件呼起系统默认外部浏览器
  if (isTauri()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      try {
        await invoke("plugin:opener|open_url", { url });
        return true;
      } catch {
        try {
          await invoke("plugin:shell|open", { path: url });
          return true;
        } catch {}
      }
    } catch {}
  }

  // 2. 模拟原生 DOM <a> 标签无感点击（比 window.open 拥有更高权限，可绕过大部分浏览器的弹窗拦截拦截器）
  try {
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {}

  // 3. Fallback: window.open
  try {
    const win = window.open(url, "_blank", "noopener,noreferrer");
    if (win) return true;
  } catch {}

  // 4. 极端兜底（例如在无多窗口权限的内嵌容器中）
  try {
    window.location.href = url;
    return true;
  } catch {}

  return false;
}

/**
 * Copies text safely to clipboard with fallback for non-secure / restricted environments
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
  }

  try {
    const textArea = document.createElement("textarea");
    textArea.value = text;
    textArea.style.position = "fixed";
    textArea.style.left = "-9999px";
    textArea.style.top = "-9999px";
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const successful = document.execCommand("copy");
    document.body.removeChild(textArea);
    return successful;
  } catch {
    return false;
  }
}

/** Tauri command rejections can be bare Rust String values, not Error objects. */
export function normalizeNativeInvocationError(reason: unknown, command: string): Error {
  if (reason instanceof Error) return reason;
  if (typeof reason === "string" && reason.trim()) return new Error(reason.trim());
  if (reason && typeof reason === "object") {
    const value = reason as { message?: unknown; error?: unknown };
    for (const candidate of [value.message, value.error]) {
      if (typeof candidate === "string" && candidate.trim()) return new Error(candidate.trim());
    }
  }
  return new Error("Rust 原生接口 " + command + " 调用失败（后端未提供错误详情）");
}
/** Safely invokes a Tauri 2 Rust command with error handling. */
export async function invokeRustBackend<T = any>(
  cmd: string,
  args?: Record<string, unknown>
): Promise<T> {
  if (!isTauri()) {
    throw new Error(`[TauriBridge] Not running under Tauri environment`);
  }
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<T>(cmd, args);
  } catch (reason) {
    throw normalizeNativeInvocationError(reason, cmd);
  }
}

/**
 * Checks whether native Rust backend is running and responsive
 */
export async function isRustBackendAvailable(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const res = await invokeRustBackend<any>("get_backend_info");
    return Boolean(res && res.engine === "tauri-rust-native");
  } catch {
    return false;
  }
}

/**
 * Invokes native Rust XuanShi RPC endpoint
 */
export async function invokeXuanShiRpc<T = any>(
  action: string,
  payload: any = {}
): Promise<T> {
  return await invokeRustBackend<T>("xuanshi_rpc", { action, payload });
}

/** HTTP error returned by the local Rust XuanShi service. */
export class XuanShiServiceError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(action: string, status: number, code?: string, detail?: string) {
    super(`[XuanShiBackend] Rust 玄学史服务返回错误（${action}，HTTP ${status}）${detail || code ? `：${detail || code}` : ""}`);
    this.name = "XuanShiServiceError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Explicit Rust HTTP transport. The service returns the reference endpoint's
 * raw JSON, including null; non-success responses and malformed JSON throw.
 */
export async function invokeXuanShiService<T = any>(
  action: string,
  payload: any = {},
  options: { apiBase?: string; signal?: AbortSignal } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await apiFetch(`/xuanshi/${encodeURIComponent(action)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      ...(options.signal ? { signal: options.signal } : {}),
    }, options.apiBase);
  } catch (reason) {
    const detail = reason instanceof Error ? reason.message : String(reason);
    throw new Error(`[XuanShiBackend] Rust 玄学史服务不可达（${action}）：${detail}`);
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    if (!response.ok) throw new XuanShiServiceError(action, response.status);
    throw new Error(`[XuanShiBackend] Rust 玄学史服务返回了无效 JSON（${action}）`);
  }
  if (!response.ok) {
    const error = data && typeof data === "object" ? data as { code?: unknown; message?: unknown } : {};
    const code = typeof error.code === "string" ? error.code : undefined;
    const detail = typeof error.message === "string" ? error.message : undefined;
    throw new XuanShiServiceError(action, response.status, code, detail);
  }
  return data as T;
}

/**
 * Invokes native Rust Chart RPC endpoint
 */
export async function invokeChartRpc<T = any>(
  action: string,
  payload: any = {}
): Promise<T> {
  // 网页/PWA 没有 Tauri 原生 RPC：走同源本地 Rust 服务的 `/api/v1/chart-rpc`，
  // 响应与桌面 `chart_rpc` 同形；HTTP 错误按后端真实 message 上抛，不静默降级。
  if (!isTauri()) {
    let response: Response;
    try {
      response = await apiFetch("/chart-rpc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, payload }),
      });
    } catch (reason) {
      const detail = reason instanceof Error ? reason.message : String(reason);
      throw new Error(`[TauriBridge] 本地数算服务不可达（chart_rpc·${action}）：${detail}`);
    }
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = data && typeof data.message === "string" && data.message
        ? data.message
        : data && typeof data.code === "string" ? data.code : "";
      throw new Error(
        `[TauriBridge] 本地数算服务返回错误（chart_rpc·${action}，HTTP ${response.status}）${detail ? `：${detail}` : ""}`,
      );
    }
    if (data === null) {
      throw new Error(`[TauriBridge] 本地数算服务返回空响应（chart_rpc·${action}）`);
    }
    return data as T;
  }
  return await invokeRustBackend<T>("chart_rpc", { action, payload });
}

/**
 * Invokes native Rust Universal RPC dispatcher
 */
/** 服务端 reference_techniques 支持的原始参数端点及其显式别名。 */
const WEB_REFERENCE_TECHNIQUE_ENDPOINTS = new Set([
  ...["java", "python"].flatMap(language =>
    ["chart", "rectify"].map(method => `reference/${language}/india/${method}`)),
  ...["electionscan", "indiaelectionscan", "qizhengelectionscan"].flatMap(family =>
    ["scan", "explain", "conditiontypes"].flatMap(method => [
      `reference/python/${family}/${method}`, `${family}/${method}`,
    ])),
  ...["beiji/pan", "chunzi/pan", "fendjing/pan", "geomancy/reading", "jingjue/pan",
    "jinkou/pan", "nanji/pan", "shaozi/pan", "shenyishu/pan", "taixuan/pan", "taiyi/pan",
    "tieban/pan", "wangji/pan", "wuzhao/pan", "xianqin/pan", "qizhengkin/pan", "qimen/pan",
    "cetian/pan", "cetian/texts", "qizhengelection/pan", "qizhengelection/eclipses",
    "qizhengelection/azimuthsearch"].map(action => `reference/python/${action}`),
  ...["common/inversebazi", "common/gong12", "common/gong12gods", "bazi/birth", "bazi/direct",
    "ziwei/birth", "ziwei/luck", "ziwei/rules", "liureng/gods", "liureng/runyear",
    "qizheng/moira"].map(action => `reference/java/${action}`),
  "reference/python/jdn/date", "reference/python/jdn/num",
  "reference/python/germany/midpoint", "reference/python/modern/relative",
  "reference/python/chart3d/state", "reference/python/planetarium/state",
  "reference/java/jdn/date", "reference/java/jdn/num",
  "reference/java/germany/midpoint", "reference/java/modern/relative",
  "reference/java/chart3d/state", "reference/java/planetarium/state",
  "jdn/date", "jdn/python/date", "jdn/num",
  "predict/profection", "predict/solararc", "predict/java/pd", "predict/python/pd", "predict/python/zr",
  "calc/python/azimuth", "calc/python/cotrans", "planetarium/python/state",
  "germany/midpoint", "germany/python/midpoint", "cetian/pan",
  "predict/python/profection", "predict/python/solararc", "predict/python/planetaryarc",
  "modern/relative", "modern/python/relative", "liureng/gods",
  "calc/azimuth", "calc/cotrans", "ziwei/luck", "ziwei/rules", "bazi/birth",
  "common/inversebazi", "common/pithy", "common/naying", "gua/desc", "gua/meiyi",
  "wangji/classic", "wangji/xinyi", "geomancy/catalog", "jieqi/year", "jieqi/python/year",
  "jieqi/birth", "jieqi/python/birth", "jieqi/nongli", "jieqi/python/nongli", "nongli/time",
  "calendar/month", "astroextra/ashtakoota", "predict/td", "planetarium/state", "cetian/texts",
  "qizhengelection/pan", "qizhengelection/eclipses", "qizhengelection/azimuthsearch",
  "qizheng/election/pan", "qizheng/election/eclipses", "qizheng/election/azimuth-search",
  "qizheng/election/scan", "qizheng/election/explain", "qizheng/election/conditiontypes",
  "predict/zr", "predict/pd", "qimen/pan", "liureng/runyear", "qizheng/moira",
  "chart3d/state", "chart3d/python/state",
  "astroextra/java/analysis",
  "astroextra/java/ashtakoota",
  "astroextra/java/babylontables",
  "astroextra/java/barbault",
  "astroextra/java/bezzafigure",
  "astroextra/java/chartdetails",
  "astroextra/java/draconic",
  "astroextra/java/eclipsedetail",
  "astroextra/java/ephemeris",
  "astroextra/java/greatconj",
  "astroextra/java/harmonic",
  "astroextra/java/jaynesprog",
  "astroextra/java/jayprofection",
  "astroextra/java/michon",
  "astroextra/java/mundanecycles",
  "astroextra/java/neroman",
  "astroextra/java/planetcycles",
  "astroextra/java/planetreturn",
  "astroextra/java/prenatal_syzygy",
  "astroextra/java/progressions",
  "astroextra/java/relative",
  "astroextra/java/relocation",
  "astroextra/java/returns",
  "astroextra/java/timelords",
  "astroextra/java/transformchart",
  "astroextra/java/transitevents",
  "astroextra/java/zhufang",
  "astroextra/java/zodiacsystems",
  "astroextra/python/analysis",
  "astroextra/python/ashtakoota",
  "astroextra/python/babylontables",
  "astroextra/python/barbault",
  "astroextra/python/bezzafigure",
  "astroextra/python/chartdetails",
  "astroextra/python/draconic",
  "astroextra/python/eclipsedetail",
  "astroextra/python/ephemeris",
  "astroextra/python/greatconj",
  "astroextra/python/harmonic",
  "astroextra/python/jaynesprog",
  "astroextra/python/jayprofection",
  "astroextra/python/michon",
  "astroextra/python/mundanecycles",
  "astroextra/python/neroman",
  "astroextra/python/planetcycles",
  "astroextra/python/planetreturn",
  "astroextra/python/prenatal_syzygy",
  "astroextra/python/progressions",
  "astroextra/python/relative",
  "astroextra/python/relocation",
  "astroextra/python/returns",
  "astroextra/python/timelords",
  "astroextra/python/transformchart",
  "astroextra/python/transitevents",
  "astroextra/python/zhufang",
  "astroextra/python/zodiacsystems",
]);

/** Web（浏览器）模式可通过 backend 代理的预测类端点白名单（与 backend /predict/native 对应）。 */
const WEB_PREDICTIVE_ENDPOINTS = new Set([
  "astro_predictive_native",
  "chart3d",
  "astroextra/ephemeris",
  "astroextra/analysis",
  "astroextra/progressions",
  "jieqi/24-real-swiss",
  "jieqi/season-real-swiss",
  "lingqijing/pan",
  "location/acg",
  "location/acgpoint",
  "location/acgevent",
  "/location/acg",
  "/location/acgpoint",
  "/location/acgevent",
  "india/rectification/scan",
  "india/rectification/rule",
  "india/prashna/full",
  "india/prashna/parashari-page",
  "india/prashna/tajika-page",
  "india/prashna/kp-cusps",
  "india/prashna/segment",
  "india/prashna/judge",
  "india/prashna/timing",
  "india/tajaka",
  "astroextra/transitevents",
  "astroextra/mundanecycles",
  "astroextra/babylontables",
  "western/timing/compute",
  "western/classical/compute",
  "western/derived/compute",
  "qizheng/natal",
  "qizheng/election/explain-at",
  "qizheng/election/scan-partial",
  "qizheng/election/interval-kernel",
  "qizheng/election/mansion-kernel",
  "qizheng/election/minute-rows",
  "qizheng/election/snapshot",
  "qizheng/guolao/compute",
  "dunjia/native-five-families-from-birth",
  "dunjia/native-five-families-composed",
  "dunjia/native-nine-planes",
  "dunjia/settings-source-native",
  "dunjia/fa-p1-original-native",
  "fengshui/three-original-native",
  "common/gong12",
  "common/gong12gods",
  "india/chart",
  "mingother/cetian/full-chart",
  "mingother/cetian/ai-mount",
  "mingother/xianqin/main",
  "mingother/tieban/main",
  "mingother/cetian/lunar-core",
  "mingother/cetian/natal-core",
  "mingother/cetian/yiyu",
  "cnyibu/feigong-original-native",
  "cnyibu/guice-full-pan-native",
  "cnyibu/guice-complete-native",
  "cnyibu/interpretation-history",
  "trad/source-multi",
  // 原版次级源码核（太乙/风水/奇门）与天文馆 astrodata 源码核。
  "secondary/source-kernels",
  "astro/secondary-source",
  // 塔罗 7 个前端消费端点；10 个 internal 端点服务端虽已可调用，
  // 但前端仍零消费者，不在此登记（native-capability-consistency T7 看守）。
  "tarot/complete-core-reading",
  "tarot/bota-full-report",
  "tarot/etteilla-full-report",
  "tarot/oracle36-full-report",
  "tarot/oracle52-full-report",
  "tarot/historical-full-report",
  "tarot/historical-reading",
  "tarot/continental-reading",
]);

export async function invokeUniversalBackendRpc<T = any>(
  endpoint: string,
  payload: any = {},
  { signal }: { signal?: AbortSignal } = {},
): Promise<T> {
  const abortError = () => new DOMException("计算已取消", "AbortError");
  if (signal?.aborted) throw abortError();
  // 浏览器没有 Tauri 原生 RPC：预测类端点改走 backend 代理（POST /api/v1/predict/native），
  // 由 backend 转发固定核心与桌面端同源端点；未白名单的端点保持原 fail-closed 行为。
  const referenceEndpoint = WEB_REFERENCE_TECHNIQUE_ENDPOINTS.has(endpoint.replace(/^\/+/, ""));
  if (!isTauri() && (referenceEndpoint || WEB_PREDICTIVE_ENDPOINTS.has(endpoint))) {
    const method = typeof payload?.method === "string" ? payload.method : undefined;
    // 两种真实请求形状：
    //  - {method, params}：method 单独下发（astro_predictive_native 等）；
    //  - {method, ...扁平参数, params?}：方法参数与 method 同级（western/classical、
    //    qizheng/guolao、qizheng/election/snapshot 等）。后者必须整包合并进 params，
    //    否则 service 只读到空 params，错误地被判为缺参。
    const onlyMethodAndParams = !!payload && typeof payload === "object"
      && Object.keys(payload).every((key) => key === "method" || key === "params");
    // 参考接口由 Rust 直接读取 payload；method/params 也是业务字段，不能拆包。
    const params = referenceEndpoint ? payload : method
      ? (onlyMethodAndParams ? (payload?.params ?? {}) : Object.assign({}, payload))
      : payload;
    let response: Response;
    try {
      response = await apiFetch("/predict/native", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint, method, params }),
        ...(typeof signal?.addEventListener === "function" ? { signal } : {}),
      });
    } catch (reason) {
      if (signal?.aborted) throw abortError();
      const detail = reason instanceof Error ? reason.message : String(reason);
      throw new Error(`[TauriBridge] 本地预测服务不可达（${endpoint}）：${detail}`);
    }
    if (!response.ok) {
      // Surface the backend's real message (HTTP 400/500 bodies) instead of
      // pretending the native app is missing.
      const data = await response.json().catch(() => null);
      const detail = data && typeof data.message === "string" && data.message
        ? data.message
        : data && typeof data.code === "string" ? data.code : "";
      throw new Error(
        `[TauriBridge] 本地预测服务返回错误（${endpoint}${method ? `·${method}` : ""}，HTTP ${response.status}）${detail ? `：${detail}` : ""}`,
      );
    }
    const result = (await response.json()) as T;
    if (signal?.aborted) throw abortError();
    return result;
  }
  return await invokeRustBackend<T>("universal_backend_rpc", { endpoint, payload });
}

/**
 * Invokes native Rust in-process chart calculation
 */
export async function calculateChartNative<T = any>(
  payload: { kind: string; name: string; params: any; fullAstrology?: boolean; fullGermany?: boolean; contractChart3d?: boolean; contractZiwei?: boolean; allowPartialDavison?: boolean; chartDefaults?: 'derived' | 'relative'; preserveCoordinates?: boolean }
): Promise<T> {
  const body = { kind: payload.kind, name: payload.name, params: payload.params };
  const pilot = pilotForChart(payload.kind);
  if (pilot && usesSkill(pilot)) return await calculateSkillChart(body) as T;
  if (payload.fullAstrology || payload.fullGermany) {
    if ((payload.fullAstrology && payload.kind !== 'astrology') || (payload.fullGermany && payload.kind !== 'germany'))
      throw new Error('完整排盘请求与技法不一致');
    const original = payload.params || {};
    const {options, ...top} = original;
    const params: Record<string, any> = {...(options && typeof options === 'object' ? options : {}), ...top};
    // The reference natal form sends its default explicitly; the chart API's
    // own missing-value branch uses a different life-degree algorithm.
    if (payload.fullAstrology && !payload.chartDefaults) params.guolaoLifeMode ??= 'asc';
    // The reference chart endpoint accepts direction strings. Numeric profile
    // coordinates follow its minute rounding; preserve explicit DMS inputs.
    const direction = (value: unknown, latitude: boolean): string => {
      const text = String(value ?? '').trim().toLowerCase();
      const match = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(text);
      const max = latitude ? 90 : 180;
      if (match) {
        const degree = Number(match[1]), minute = Number(match[3]), second = Number(match[4] || 0);
        if (!(latitude ? /[ns]/ : /[ew]/).test(match[2]) || minute >= 60 || second >= 60 || degree + minute / 60 + second / 3600 > max)
          throw new Error('经纬度方向或范围无效');
        return text;
      }
      if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) throw new Error('经纬度格式无效');
      const number = Number(text);
      if (!Number.isFinite(number) || Math.abs(number) > max) throw new Error('经纬度超出范围');
      // Some derived charts explicitly use the natal location as supplied,
      // including fractional minutes. Keep the validated numeric string in
      // those calls; the ordinary chart workflow retains its minute rounding.
      if (payload.preserveCoordinates) return text;
      const totalMinutes = Math.round(Math.abs(number) * 60);
      const marker = latitude ? (number < 0 ? 's' : 'n') : (number < 0 ? 'w' : 'e');
      return `${Math.floor(totalMinutes / 60)}${marker}${String(totalMinutes % 60).padStart(2, '0')}`;
    };
    // Preserve the effective pre-rounding input, including aliases in options.
    const sourceCoordinates = {lat: params.lat ?? params.latitude, lon: params.lon ?? params.longitude};
    params.lat = direction(sourceCoordinates.lat, true);
    params.lon = direction(sourceCoordinates.lon, false);
    delete params.latitude;
    delete params.longitude;
    if (payload.fullGermany && params.davison && typeof params.davison === 'object') {
      const partner = { ...params.davison };
      partner.lat = direction(partner.lat ?? partner.latitude, true);
      partner.lon = direction(partner.lon ?? partner.longitude, false);
      delete partner.latitude;
      delete partner.longitude;
      params.davison = partner;
    }
    if (typeof params.gender === 'string') {
      params.gender = !['female','0','女','坤造'].includes(params.gender.toLowerCase());
    }
    const request = {version: 1, operation: payload.fullGermany ? 'astro.germany' :
      payload.chartDefaults === 'relative' ? 'astro.relative.chart' : 'astro.chart', params};
    let envelope: any;
    if (isTauri()) {
      envelope = await invokeRustBackend<any>('pc_operation', {request});
    } else {
      const response = await apiFetch('/pc/operations', {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(request),
      });
      envelope = await response.json().catch(() => null);
      if (!response.ok) throw new Error(envelope?.message || `本地占星计算失败（HTTP ${response.status}）`);
    }
    const result = envelope?.response?.Result;
    if (Number(envelope?.response?.ResultCode) !== 0) throw new Error('完整排盘没有返回结果');
    if (payload.fullGermany) {
      if (!Array.isArray(result?.midpoints) ||
          (['ra', 'decl'].includes(params.mpCoord) && result?.coordMidpoints?.coord !== params.mpCoord))
        throw new Error('量化盘没有返回请求的中点坐标');
      if (params.davison && !Array.isArray(result?.davison?.points) && !payload.allowPartialDavison)
        throw new Error(result?.davisonError || '量化盘没有返回请求的戴维森盘');
      return {kind: payload.kind, name: payload.name, params: original, result,
        coreVersion: envelope.coreVersion, calculatedAt: envelope.receivedAt} as T;
    }
    if (!Array.isArray(result?.chart?.objects) || result.chart.objects.length === 0)
      throw new Error('完整占星排盘没有返回真实星体');
    const sidereal = (value: unknown) => value === 1 || value === '1' || String(value).toLowerCase() === 'sidereal';
    if (sidereal(params.zodiacal) !== sidereal(result?.params?.zodiacal ?? result?.chart?.zodiacal))
      throw new Error('占星排盘返回的黄道模式与请求不一致');
    if (sidereal(params.zodiacal) && params.siderealAyanamsa &&
        String(result?.params?.siderealAyanamsa || '').toLowerCase() !== String(params.siderealAyanamsa).toLowerCase())
      throw new Error('占星排盘返回的岁差制与请求不一致');
    const decimal = (coordinate: string): number => {
      if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(coordinate)) return Number(coordinate);
      const m = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(coordinate)!;
      const value = Number(m[1]) + Number(m[3]) / 60 + Number(m[4] || 0) / 3600;
      return /[sw]/.test(m[2]) ? -value : value;
    };
    // Chart parameters describe the coordinates actually used to calculate it.
    const coordinates = {lat: params.lat, lon: params.lon,
      latitude: decimal(params.lat), longitude: decimal(params.lon)};
    const canonical = {...original, ...coordinates,
      ...(options && typeof options === 'object' ? {options: {...options, ...coordinates}} : {})};
    return {kind: payload.kind, name: payload.name, params: canonical, result,
      sourceCoordinates,
      coreVersion: envelope.coreVersion, calculatedAt: envelope.receivedAt} as T;
  }
  if (!isTauri()) {
    if (payload.kind==='canping') {
      const envelope=await invokeChartRpc('shusuan/canping',canpingRpcPayload(payload.params));
      return canpingChartFromRpc(payload,envelope) as T;
    }
    // 浏览器走同源代理的本地 Rust 服务；响应信封与 Tauri calculate_chart 同为 { result }。
    //
    // ⚠ 必须先把 params 收敛到契约白名单：`/api/v1/calculate` 与 `/charts/calculate` 是**同一份**
    // 严格契约（date/time/zone/latitude/longitude/gender/hsys/zodiacal + 该 kind 声明过的 options），
    // 多一个键就整体 400「请求参数不正确」。星运各面板传进来的是 `buildVerifiedAstroRadix()`
    // 的富参数（lat/lon/birth/siderealAyanamsa/userAyan*…），此前网页模式原样上送 → 恒星推运等
    // 页签直接报「本地计算服务不可用（calculate_chart：请求参数不正确）」，基准盘加载也被静默吞掉。
    // 原生 Tauri 命令（下行）不做白名单，仍用完整 body。
    // The v1 calculation endpoint has a different response envelope from the
    // chart workspace (engineVersion instead of coreVersion). The 3D
    // workspace persists its chart, so use the matching chart envelope.
    const path = payload.kind === "chart3d" && payload.contractChart3d
      ? "/charts/calculate"
      : "/calculate";
    const response = await apiFetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sanitizeCalculateBody(body)),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const message = data && typeof data.message === "string" ? data.message : `HTTP ${response.status}`;
      throw new Error(`[TauriBridge] 本地计算服务不可用（calculate_chart：${message}）`);
    }
    return data as T;
  }
  if (["taiyi", "shaozi", "tieban", "fendjing", "beiji", "nanji", "chunzi", "jinkou", "wuzhao", "liureng-gods", "qizhengkin"].includes(payload.kind) || (payload.kind === "chart3d" && payload.contractChart3d) || (payload.kind === "ziwei" && payload.contractZiwei)) {
    const contractBody = sanitizeCalculateBody(body) as typeof body;
    const result = await invokeRustBackend<any>("calculate_contract_chart", contractBody);
    // Preserve display metadata such as place while keeping exactly the
    // contract options that produced the result.
    return {...result, params: {...payload.params, ...contractBody.params}} as T;
  }
  return await invokeRustBackend<T>("calculate_chart", body);
}

/**
 * Invokes native Rust PC contract operation (astro.chart, astro.analysis, calendar.jdn-date)
 */
export async function pcOperationNative<T = any>(
  request: any
): Promise<T> {
  return await invokeRustBackend<T>("pc_operation", { request });
}

/** Invoke the same PC operation through Tauri or the local browser service. */
export async function pcOperation<T = any>(request: unknown): Promise<T> {
  if (isTauri()) return pcOperationNative<T>(request);
  const response = await apiFetch("/pc/operations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.message || `本地计算失败（HTTP ${response.status}）`);
  return body as T;
}

