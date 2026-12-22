/**
 * Xuanyu Tauri 2 Platform Bridge
 * Unified cross-platform abstraction for Tauri 2 (Desktop & Mobile) and Modern Web/PWA.
 */

declare global {
  interface Window {
    __TAURI_INTERNALS__?: Record<string, unknown>;
    __TAURI__?: Record<string, unknown>;
    /** 壳/部署注入的后端基址（与 web/src/api.ts 同源变量）。空串表示浏览器直连同源。 */
    XUANYU_API_BASE_URL?: string;
    /** 账号和服务端模型的基址；未设置时兼容原有后端基址。 */
    XUANYU_CLOUD_API_BASE_URL?: string;
  }
}

import { trySendBrowserJsonRequest } from "./apiTransport";
import {
  apiFetchWithLocalWake,
  closeWindow,
  copyToClipboard,
  getPlatform,
  invokeRustBackend,
  isMobileDevice,
  isRustBackendAvailable,
  isTauriRuntime,
  minimizeWindow,
  normalizeNativeInvocationError,
  openExternalUrl,
  setWindowTitle,
  toggleMaximizeWindow,
  triggerHaptic,
  type HapticStyle,
  type PlatformType,
} from "./tauriWindowBridge";
import {
  DianjiServiceError,
  XuanShiServiceError,
  fetchDianjiScanBlob,
  invokeChartRpc,
  invokeDianjiImage,
  invokeDianjiRpc,
  invokeDianjiService,
  invokeXuanShiService,
  pcOperation,
  pcOperationNative,
} from "./tauriServiceBridge";
import { runCalculateChartNative, type CalculateChartPayload } from "./tauriCalculateChart";

export {
  DianjiServiceError,
  XuanShiServiceError,
  closeWindow,
  copyToClipboard,
  fetchDianjiScanBlob,
  getPlatform,
  invokeChartRpc,
  invokeDianjiImage,
  invokeDianjiRpc,
  invokeDianjiService,
  invokeRustBackend,
  invokeXuanShiService,
  isMobileDevice,
  isRustBackendAvailable,
  minimizeWindow,
  normalizeNativeInvocationError,
  openExternalUrl,
  pcOperation,
  pcOperationNative,
  setWindowTitle,
  toggleMaximizeWindow,
  triggerHaptic,
  type CalculateChartPayload,
  type HapticStyle,
  type PlatformType,
};

export function isTauri(): boolean {
  return isTauriRuntime();
}

/** Invokes native Rust XuanShi RPC endpoint. */
export async function invokeXuanShiRpc<T = unknown>(
  action: string,
  payload: unknown = {},
): Promise<T> {
  return await invokeRustBackend<T>("xuanshi_rpc", { action, payload });
}

/** 服务端 reference_techniques 支持的原始参数端点及其显式别名。 */
const WEB_REFERENCE_TECHNIQUE_ENDPOINTS = new Set([
  ...["java", "python"].flatMap(language =>
    ["chart", "chart13", "chart12"].map(method => `reference/${language}/${method}`)),
  ...["java", "python"].flatMap(language =>
    ["solarreturn", "lunarreturn", "givenyear", "profection", "solararc", "planetaryarc",
      "persianchart", "pd", "pdchart", "pd3d", "pdpoles", "zr", "dice", "dist", "agepoint"]
      .map(method => `reference/${language}/predict/${method}`)),
  "reference/python/predict/td",
  ...["java", "python"].flatMap(language =>
    ["acg", "acgpoint", "acgevent"].map(method => `reference/${language}/location/${method}`)),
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
  "secondary/source-kernels",
  "astro/secondary-source",
  "tarot/complete-core-reading",
  "tarot/bota-full-report",
  "tarot/etteilla-full-report",
  "tarot/oracle36-full-report",
  "tarot/oracle52-full-report",
  "tarot/historical-full-report",
  "tarot/historical-reading",
  "tarot/continental-reading",
]);

/** Invokes native Rust Universal RPC dispatcher (or browser proxy for whitelisted endpoints). */
export async function invokeUniversalBackendRpc<T = unknown>(
  endpoint: string,
  payload: unknown = {},
  { signal }: { signal?: AbortSignal } = {},
): Promise<T> {
  const abortError = () => new DOMException("计算已取消", "AbortError");
  if (signal?.aborted) throw abortError();
  const referenceEndpoint = WEB_REFERENCE_TECHNIQUE_ENDPOINTS.has(endpoint.replace(/^\/+/, ""));
  if (!isTauriRuntime() && (referenceEndpoint || WEB_PREDICTIVE_ENDPOINTS.has(endpoint))) {
    const payloadRec = payload && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : null;
    const method = typeof payloadRec?.method === "string" ? payloadRec.method : undefined;
    const onlyMethodAndParams = Boolean(
      payloadRec && Object.keys(payloadRec).every((key) => key === "method" || key === "params"),
    );
    const params = referenceEndpoint
      ? payload
      : method
        ? (onlyMethodAndParams ? (payloadRec?.params ?? {}) : Object.assign({}, payloadRec))
        : payload;
    const requestInit: RequestInit = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint, method, params }),
      ...(typeof signal?.addEventListener === "function" ? { signal } : {}),
    };
    const direct = trySendBrowserJsonRequest("/predict/native", requestInit);
    if (direct) {
      let reply;
      try {
        reply = await direct;
      } catch (reason) {
        if (signal?.aborted) throw abortError();
        console.error(`[TauriBridge] 本地预测服务不可达（${endpoint}）:`, reason);
        throw new Error("本机排盘引擎暂未响应，请稍后重试", { cause: reason });
      }
      if (reply.status < 200 || reply.status >= 300) {
        const data = reply.data as { message?: unknown; code?: unknown } | null;
        const message = data && typeof data.message === "string" && data.message ? data.message : "";
        const code = data && typeof data.code === "string" ? data.code : "";
        console.error(`[TauriBridge] 本地预测服务返回错误（${endpoint}${method ? `·${method}` : ""}，HTTP ${reply.status}）:`, message || code);
        throw new Error(message || "本机排盘引擎暂未响应，请稍后重试");
      }
      if (signal?.aborted) throw abortError();
      return reply.data as T;
    }
    let response: Response;
    try {
      response = await apiFetchWithLocalWake("/predict/native", requestInit);
    } catch (reason) {
      if (signal?.aborted) throw abortError();
      console.error(`[TauriBridge] 本地预测服务不可达（${endpoint}）:`, reason);
      throw new Error("本机排盘引擎暂未响应，请稍后重试", { cause: reason });
    }
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { message?: unknown; code?: unknown } | null;
      const message = data && typeof data.message === "string" && data.message ? data.message : "";
      const code = data && typeof data.code === "string" ? data.code : "";
      console.error(`[TauriBridge] 本地预测服务返回错误（${endpoint}${method ? `·${method}` : ""}，HTTP ${response.status}）:`, message || code);
      throw new Error(message || "本机排盘引擎暂未响应，请稍后重试");
    }
    const result = (await response.json()) as T;
    if (signal?.aborted) throw abortError();
    return result;
  }
  return await invokeRustBackend<T>("universal_backend_rpc", { endpoint, payload });
}

/** Invokes native Rust in-process chart calculation. */
export async function calculateChartNative<T = unknown>(
  payload: CalculateChartPayload,
): Promise<T> {
  return await runCalculateChartNative<T>(payload);
}
