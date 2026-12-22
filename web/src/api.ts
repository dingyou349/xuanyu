import { validatePcOperation, validatePcOperationResult, type PcOperationRequest, type PcOperationResult } from "./pc/contract";
import { cloneJson, sameJson } from "./archive/types";
import { isTauri, calculateChartNative, pcOperationNative, invokeRustBackend } from "./platform/tauriBridge";
import {
  apiOrigin,
  usesDeviceBrowserCalculation,
  type BrowserCalculationPriority,
} from "./platform/apiTransport";
import { isLoopbackLocalBackendHost, wakeLocalBackend } from "./platform/localBackendStatus";
import { COMPLETE_MODULE_DIRECTORY } from "./data/completeModuleDirectory";
import { kindLabelForKind } from "./renderers/result-shell/menuMeta";
import { sanitizeBaziWorkbenchBody, sanitizeCalculateBody } from "./platform/calculateContractParams";
import { canpingChartFromRpc, canpingRpcPayload } from "./platform/canpingChart";
import { calculateSkillChart, pilotForChart } from "./techniques/chartAdapter";
import { usesSkill } from "./techniques/settings";
import {
  ApiError,
  PublicTransportError,
  readApiErrorPayload,
  type NativeDebugWindow,
  type PublicTransportFailure,
} from "./api/errors";
import { rawApiRequest } from "./api/httpTransport";

export {
  ApiError,
  PublicTransportError,
  type PublicTransportFailure,
} from "./api/errors";
export {
  activeAccount,
  getPreferredSessionPersistence,
  getSession,
  getSessionGeneration,
  getSessionPersistenceMode,
  getSessionSavedAt,
  hydrateSessionBackup,
  isSessionCurrent,
  setPreferredSessionPersistence,
  setSession,
  subscribeSession,
  writeSession,
  type SessionPersistenceMode,
} from "./api/sessionState";
export {
  api,
  apiV2,
  apiV2Anonymous,
  apiV2RawResponse,
  apiV2Stream,
  applicationApiBase,
  applicationRequest,
  requireApplicationApiBase,
  type ApiV2StreamOptions,
} from "./api/applicationClient";
export {
  approveOAuthReturn,
  authenticateAccount,
  changeAccountPassword,
  completeAccountEmailChange,
  completeAccountPasswordSetup,
  completeEmailAuth,
  confirmAccountMerge,
  currentChatAccessToken,
  finishOAuth,
  getAccountAvatar,
  getEmailAuthStatus,
  getOAuthStatus,
  logout,
  logoutAllSessions,
  patchAccountAvatar,
  previewAccountMerge,
  refreshAccountProfile,
  sendEmailCode,
  startOAuth,
  unlinkOAuthProvider,
  updateAccountUsername,
  verifyAccountEmail,
  type AccountAvatarData,
  type AccountAvatarUpdate,
  type AuthenticateAccountInput,
  type DesktopOAuthReturn,
  type EmailAuthStatus,
  type EmailCodePurpose,
  type EmailCodeRequest,
  type OAuthEmailProof,
  type OAuthIntent,
} from "./api/accountApi";
export {
  completeSmsAuth,
  getSmsAuthStatus,
  sendSmsCode,
  type SmsAuthStatus,
  type SmsCodePurpose,
  type SmsCodeRequest,
} from "./api/smsApi";

// The transport resolves XUANYU_API_BASE_URL and XUANYU_CLOUD_API_BASE_URL consistently.
const configured = apiOrigin("local");
const configuredCloud = apiOrigin("cloud");
if (
  [configured, configuredCloud].some((origin) => origin && !/^https:\/\//.test(origin)) &&
  !import.meta.env.DEV &&
  !(window as NativeDebugWindow).XUANYU_NATIVE_DEBUG
) {
  throw Error("云端服务需使用加密连接（HTTPS）");
}
const base = configured.replace(/\/$/, "") + "/api/v1";

/**
 * Optional direct origin for the local Rust service (for example
 * `http://127.0.0.1:8090` when the page's `/api` proxy still points at the
 * legacy Java BFF). CORS on the Rust side remains the authority.
 */
let localServiceOrigin: string | null = null;

export function setLocalServiceOrigin(origin: string | null): void {
  localServiceOrigin = origin ? origin.replace(/\/$/, "") : null;
}

export function getLocalServiceOrigin(): string | null {
  return localServiceOrigin;
}

/** Local Rust service call used by SQLite-backed archive/profile storage. */
export async function localServiceRequest<T = unknown>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
  originOverride?: string | null,
): Promise<T> {
  if (isTauri()) {
    if (signal?.aborted) throw new PublicTransportError("请求已取消", "cancelled");
    let onAbort: (() => void) | undefined;
    const cancelled = new Promise<never>((_resolve, reject) => {
      onAbort = () => reject(new PublicTransportError("请求已取消", "cancelled"));
      signal?.addEventListener("abort", onAbort, { once: true });
    });
    try {
      const result = await Promise.race([
        invokeRustBackend<{ status: number; data: unknown }>("local_storage_request", {
          path,
          method,
          body: body === undefined ? null : body,
        }),
        cancelled,
      ]);
      if (!result || !Number.isInteger(result.status) || result.status < 100 || result.status > 599) {
        throw new PublicTransportError("本机存储读取异常，请重试", "invalid-data");
      }
      if (result.status < 200 || result.status >= 300) {
        const errorPayload = readApiErrorPayload(result.data);
        throw new ApiError(errorPayload.message || "本机存储服务暂不可用，请重试", result.status, errorPayload.code);
      }
      return result.data as T;
    } finally {
      if (onAbort) signal?.removeEventListener("abort", onAbort);
    }
  }
  const origin = originOverride
    ? `${originOverride.replace(/\/$/, "")}/api/v1`
    : localServiceOrigin
      ? `${localServiceOrigin}/api/v1`
      : base;
  const { response, data } = await rawApiRequest(path, method, null, body, signal, origin);
  if (!response.ok) {
    const errorPayload = readApiErrorPayload(data);
    throw new ApiError(
      errorPayload.message || "本机服务暂未响应，请稍后重试",
      response.status,
      errorPayload.code,
    );
  }
  return data as T;
}

type CalculationBody = { kind?: string; name: string; params: Record<string, unknown> };

export async function publicApi<T = unknown>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
  options?: { priority?: BrowserCalculationPriority },
): Promise<T> {
  if (
    !(
      (method === "GET" && (path === "/health" || path === "/modules")) ||
      (method === "POST" && (path === "/charts/calculate" || path === "/pc/operations" || path === "/predict/pd"))
    )
  ) {
    throw new Error("当前操作暂不支持");
  }

  if (signal?.aborted) throw new Error("请求已取消");

  if (method === "POST" && path === "/charts/calculate") {
    const chart = body as { kind: string; name: string; params: Record<string, unknown> };
    const pilot = pilotForChart(chart?.kind);
    if (pilot && usesSkill(pilot)) return (await calculateSkillChart(chart, signal)) as T;
  }

  // Tauri supported charts always use the real Rust engine. In particular,
  // India must not be intercepted by the simplified TypeScript implementation.
  // Native failures are observable: falling back to fixture/approximation data
  // would silently present an incorrect chart as a successful calculation.
  if (isTauri()) {
    if (method === "POST" && path === "/charts/calculate") {
      // Qimen and all other techniques must obey the same Rust-native rule:
      // an unported technique returns a descriptive error, never a synthetic
      // TypeScript chart that appears to be a successful Rust calculation.
      return (await calculateChartNative(body as Parameters<typeof calculateChartNative>[0])) as T;
    }
    if (method === "POST" && path === "/pc/operations") {
      return (await pcOperationNative(body as Parameters<typeof pcOperationNative>[0])) as T;
    }
    if (method === "POST" && path === "/predict/pd") {
      const result = await invokeRustBackend<{ status: number; data: unknown }>("predict_pd_native", { body: body ?? {} });
      if (signal?.aborted) throw new PublicTransportError("请求已取消", "cancelled");
      if (!result || !Number.isInteger(result.status)) throw new PublicTransportError("本机排盘引擎返回异常，请重试", "invalid-data");
      if (result.status < 200 || result.status >= 300) {
        const errorPayload = readApiErrorPayload(result.data);
        throw new ApiError(errorPayload.message || "本机排盘计算暂未完成，请稍后重试", result.status, errorPayload.code);
      }
      return result.data as T;
    }
    if (method === "GET" && path === "/modules") {
      return COMPLETE_MODULE_DIRECTORY as T;
    }
    if (method === "GET" && path === "/health") {
      return { status: "ok", offline: true, engine: "tauri-rust-native" } as T;
    }
  }

  // 纯浏览器 WASM 计算模式下无本地计算服务端，直接返回内置完整目录与本地引擎状态，
  // 彻底避免每次启动向静态源站发出必然 503 的 /modules 与 /health 探测请求。
  if (usesDeviceBrowserCalculation()) {
    if (method === "GET" && path === "/modules") {
      return COMPLETE_MODULE_DIRECTORY as T;
    }
    if (method === "GET" && path === "/health") {
      return { status: "ok", offline: true, engine: "browser-wasm" } as T;
    }
  }

  // Canping already has a real native engine, with an independent RPC rather
  // than a legacy calculate-contract catalog entry. Keep all birth/options.
  const calculation = body as CalculationBody | undefined;
  if (method === "POST" && path === "/charts/calculate" && calculation?.kind === "canping") {
    const { response, data } = await rawApiRequest(
      "/chart-rpc",
      "POST",
      null,
      { action: "shusuan/canping", payload: canpingRpcPayload(calculation.params) },
      signal,
      base,
    );
    if (!response.ok) {
      const errorPayload = readApiErrorPayload(data);
      throw new ApiError(errorPayload.message || "排盘计算暂未完成，请稍后重试", response.status, errorPayload.code);
    }
    return canpingChartFromRpc(calculation as Parameters<typeof canpingChartFromRpc>[0], data) as T;
  }

  const dispatchPublicRequest = async (): Promise<T> => {
    // 只裁剪 HTTP 出口；Tauri 原生与离线兜底仍拿完整 body（含 lat/lon/cityName/place）。
    const outgoing =
      method === "POST" && path === "/charts/calculate"
        ? sanitizeCalculateBody(body)
        : body;
    const bazi = method === "POST" && path === "/charts/calculate" && calculation?.kind === "bazi";
    const browserOpts = options?.priority || bazi
      ? {
          ...(options?.priority ? { priority: options.priority } : {}),
          ...(bazi && calculation ? { enrichBaziParams: calculation.params } : {}),
        }
      : undefined;
    let reply = bazi && calculation
      ? await rawApiRequest("/charts/calculate/bazi", method, null, sanitizeBaziWorkbenchBody(calculation), signal, base, false, "omit", undefined, browserOpts)
      : await rawApiRequest(path, method, null, outgoing, signal, base, false, "omit", undefined, browserOpts);
    // Older installed local services only provide the original Java contract.
    if (bazi && reply.response.status === 404) {
      reply = await rawApiRequest(path, method, null, outgoing, signal, base, false, "omit", undefined, browserOpts);
    }
    const { response, data } = reply;
    if (!response.ok) {
      // 反向代理连不上上游时会返回 text/plain/html 5xx（例如 Vite proxy 的
      // `Error: connect ECONNREFUSED`）；它不是后端业务错误，而是"完全连不上服务"，
      // 必须与原生 fetch 拒绝同路，才能进入本机离线引擎。真实后端错误一律是 JSON。
      const contentType = response.headers?.get?.("content-type") || "";
      const gatewayFailure = data === null && !contentType.includes("application/json");
      if (gatewayFailure) {
        throw new PublicTransportError("无法连接服务，请检查网络后重试", "unreachable");
      }
      const errorPayload = readApiErrorPayload(data);
      throw new ApiError(
        errorPayload.message || "请求暂未完成，请稍后重试",
        response.status,
        errorPayload.code,
      );
    }
    return data as T;
  };

  try {
    return await dispatchPublicRequest();
  } catch (err) {
    if (signal?.aborted) throw err;

    // 只有"完全连不上服务"（unreachable）或本机网关/托管冷启动瞬断才触发自动拉起。
    const recoverableLocalOutage =
      err instanceof ApiError &&
      ((err.status === 503 && err.code === "LOCAL_BACKEND_UNAVAILABLE") ||
        (err.status === 502 && err.code === "BACKEND_UNAVAILABLE"));
    const unreachable =
      err instanceof PublicTransportError && err.failure === "unreachable";

    if (recoverableLocalOutage || unreachable) {
      const woken = await wakeLocalBackend(signal);
      if (signal?.aborted) throw err;
      if (woken === "ready") {
        return await dispatchPublicRequest();
      }
      if (woken === "starting" || woken === "unavailable") {
        throw new ApiError(
          "本地排盘引擎正在准备中，请稍候重试。",
          503,
          "LOCAL_BACKEND_UNAVAILABLE",
        );
      }
    }

    if (err instanceof ApiError) throw err;
    if (!unreachable) throw err;

    // 离线/脱机/无外部API服务时，无缝切换至内置同构引擎与完整技法目录
    if (method === "POST" && path === "/charts/calculate") {
      try {
        const { calculateChartOffline } = await import("./platform/offlineCalculationEngine");
        return calculateChartOffline(body as Parameters<typeof calculateChartOffline>[0]) as T;
      } catch (offlineErr) {
        if (
          offlineErr instanceof Error &&
          offlineErr.name === "OfflineTechniqueUnavailableError" &&
          isLoopbackLocalBackendHost() &&
          typeof navigator !== "undefined" &&
          navigator.onLine !== false
        ) {
          const kindLabel = calculation?.kind ? kindLabelForKind(calculation.kind) : "当前技法";
          throw new ApiError(
            `本地计算服务未启动或连接已断开，暂无法计算「${kindLabel}」。请启动本机排盘服务后重试，服务恢复后页面会自动重算。`,
            503,
            "LOCAL_BACKEND_UNAVAILABLE",
          );
        }
        throw offlineErr;
      }
    }
    if (method === "POST" && path === "/pc/operations") {
      const { pcOperationOffline } = await import("./platform/offlineCalculationEngine");
      return pcOperationOffline(body as Parameters<typeof pcOperationOffline>[0]) as T;
    }
    if (method === "GET" && path === "/modules") {
      return COMPLETE_MODULE_DIRECTORY as T;
    }
    throw err;
  }
}

/** Anonymous named PC transport; never accepts a raw URL, token or source callback. */
export async function pcOperation(request: PcOperationRequest, signal?: AbortSignal): Promise<PcOperationResult> {
  validatePcOperation(request);
  const snapshot = cloneJson(request);
  const result = await publicApi<unknown>("/pc/operations", "POST", snapshot, signal);
  if (signal?.aborted) throw new Error("请求已取消");
  validatePcOperationResult(result);
  if (result.operation !== snapshot.operation || !sameJson(result.input, snapshot.params)) {
    throw new Error("计算结果校验异常，请重试");
  }
  return result;
}
