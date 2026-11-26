import type { Session, User } from "./types";
import { validatePcOperation, validatePcOperationResult, type PcOperationRequest, type PcOperationResult } from "./pc/contract";
import { cloneJson, isObject, sameJson, utf8Bytes } from "./archive/types";
import { CLOUD_ARCHIVE_REQUEST_LIMIT_BYTES, isCloudArchiveWrite } from "../../shared/api/cloud-archive.mjs";
import { clearCloudWorkbenchViews } from "./routes/workbenchSession";
import { isTauri, calculateChartNative, pcOperationNative, invokeRustBackend } from "./platform/tauriBridge";
import { apiFetch, apiOrigin } from "./platform/apiTransport";
import { isOAuthProviderName, oauthProviderNames, requiresOAuthRegistrationEmail, type OAuthProviderName } from "./auth/oauthProviders";
const key = "horosa.session";
// The transport resolves HOROSA_API_BASE_URL and HOROSA_CLOUD_API_BASE_URL consistently.
const configured = apiOrigin("local");
const configuredCloud = apiOrigin("cloud");
if (
  [configured, configuredCloud].some(origin => origin && !/^https:\/\//.test(origin)) &&
  !import.meta.env.DEV &&
  !(window as any).HOROSA_NATIVE_DEBUG
)
  throw Error("正式API必须使用HTTPS");
const base = configured.replace(/\/$/, "") + "/api/v1";
/** The authenticated application API origin, including its version prefix. */
export const applicationApiBase = configuredCloud + "/api/v1";
/** Native apps have no same-origin cloud API: require an explicit remote origin. */
export function requireApplicationApiBase(): string {
  if (isTauri()) {
    if (!configuredCloud) throw new Error("尚未配置云端服务地址，请在构建时设置 VITE_CLOUD_API_BASE_URL");
    let url: URL;
    try { url = new URL(configuredCloud); }
    catch { throw new Error("云端服务地址无效"); }
    if ((!((window as any).HOROSA_NATIVE_DEBUG) && url.protocol !== "https:") ||
        !["https:", "http:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
      throw new Error("云端服务地址必须是无凭据的 HTTPS 地址");
    }
  }
  return applicationApiBase;
}
export function getSession(): Session | null {
  try {
    return parseSession(JSON.parse(sessionStorage.getItem(key) || "null"));
  } catch {
    return null;
  }
}
function activeAccount(value: unknown): value is User {
  const user = value as Partial<User> | null;
  return Boolean(user && typeof user.id === "string" && user.id && typeof user.email === "string" && (user.email || user.role === "USER") &&
    typeof user.displayName === "string" && (user.role === "USER" || user.role === "ADMIN") && user.status === "ACTIVE");
}

function parseSession(value: unknown): Session | null {
  const session = value as Partial<Session> | null;
  if (!session || !activeAccount(session.user) || typeof session.accessToken !== "string" || !session.accessToken ||
      typeof session.refreshToken !== "string" || !session.refreshToken || typeof session.expiresIn !== "number" ||
      !Number.isSafeInteger(session.expiresIn) || session.expiresIn <= 0) return null;
  return { user: session.user, accessToken: session.accessToken, refreshToken: session.refreshToken, expiresIn: session.expiresIn };
}
export function setSession(value: Session | null) {
  const current = getSession();
  if (
    !value ||
    current?.user.id !== value.user.id ||
    current?.accessToken !== value.accessToken ||
    current?.refreshToken !== value.refreshToken
  ) {
    sessionGeneration++;
    refreshWork = null;
    clearCloudWorkbenchViews();
  }
  writeSession(value);
}
function writeSession(value: Session | null) {
  if (value) sessionStorage.setItem(key, JSON.stringify(value));
  else sessionStorage.removeItem(key);
  window.dispatchEvent(new Event("horosa:session"));
}
let sessionGeneration = 0;
let refreshWork: { generation: number; promise: Promise<void>; revokeOnArrival: boolean } | null = null;
export const getSessionGeneration = () => sessionGeneration;
export const isSessionCurrent = (generation: number) =>
  generation === sessionGeneration;
export function subscribeSession(onChange: () => void) {
  window.addEventListener("horosa:session", onChange);
  return () => window.removeEventListener("horosa:session", onChange);
}
function requireCurrent(generation: number) {
  if (!isSessionCurrent(generation)) throw Error("会话已变更，请重新操作");
}

export type PublicTransportFailure = 'unreachable'|'invalid-data'|'timeout'|'cancelled'|'unexpected';
export class PublicTransportError extends Error {
  constructor(message: string, readonly failure: PublicTransportFailure) { super(message); this.name = 'PublicTransportError'; }
}

type AccountCredentials = "omit" | "include";

async function request(
  path: string,
  method: string,
  session: Session | null,
  body?: unknown,
  signal?: AbortSignal,
  origin = base,
  accountRequest = false,
  accountCredentials: AccountCredentials = "omit",
) {
  if (signal?.aborted) throw new PublicTransportError("请求已取消", 'cancelled');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel, { once: true });
  let onAbort!: () => void;
  let receivedHttp = false;
  const aborted = new Promise<never>((_resolve, reject) => {
    onAbort = () =>
      reject(new DOMException("Request deadline exceeded", "AbortError"));
    controller.signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return await Promise.race([
      (async () => {
        const bodyJson = body === undefined ? undefined : JSON.stringify(body);
        if (
          bodyJson !== undefined && accountRequest && origin.endsWith("/api/v1") &&
          isCloudArchiveWrite(method.toUpperCase(), path.split("?", 1)[0]) &&
          utf8Bytes(bodyJson) > CLOUD_ARCHIVE_REQUEST_LIMIT_BYTES
        ) {
          throw new ApiError("请求体过大", 413, "BODY_TOO_LARGE");
        }
        const response = await apiFetch(path, {
          signal: controller.signal,
          method,
          ...(accountRequest ? { cache: "no-store", credentials: accountCredentials } as const : {}),
          headers: {
            ...(body === undefined ? {} : { "Content-Type": "application/json" }),
            ...(session
              ? { Authorization: `Bearer ${session.accessToken}` }
              : {}),
          },
          ...(body === undefined ? {} : { body: bodyJson }),
        }, origin);
        receivedHttp = true;
        let data: any;
        if (response.status !== 204) {
          try {
            data = await response.json();
          } catch (error) {
            if (error instanceof SyntaxError) {
              if (response.ok) throw error;
              data = null;
            } else throw error;
          }
        }
        return { response, data };
      })(),
      aborted,
    ]);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    const failure: PublicTransportFailure = controller.signal.aborted
      ? signal?.aborted ? 'cancelled' : 'timeout'
      : error instanceof SyntaxError ? 'invalid-data'
      : !receivedHttp && error instanceof TypeError ? 'unreachable' : 'unexpected';
    throw new PublicTransportError(
      controller.signal.aborted
        ? signal?.aborted ? "请求已取消" : "请求超时，请检查网络后重试"
        : error instanceof SyntaxError
          ? "服务返回了无效数据，请重试"
          : "无法连接服务，请检查网络后重试", failure,
    );
  } finally {
    clearTimeout(timeout);
    controller.signal.removeEventListener("abort", onAbort);
    signal?.removeEventListener("abort", cancel);
  }
}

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
        invokeRustBackend<{ status: number; data: any }>("local_storage_request", {
          path, method, body: body === undefined ? null : body,
        }),
        cancelled,
      ]);
      if (!result || !Number.isInteger(result.status) || result.status < 100 || result.status > 599) {
        throw new PublicTransportError("本机数据库返回了无效数据", "invalid-data");
      }
      if (result.status < 200 || result.status >= 300) {
        throw new ApiError(result.data?.message || `本机数据库请求失败 (${result.status})`, result.status, result.data?.code);
      }
      return result.data as T;
    } finally {
      if (onAbort) signal?.removeEventListener("abort", onAbort);
    }
  }
  const origin = originOverride
    ? `${originOverride.replace(/\/$/, "")}/api/v1`
    : (localServiceOrigin ? `${localServiceOrigin}/api/v1` : base);
  const { response, data } = await request(path, method, null, body, signal, origin);
  if (!response.ok) {
    throw new ApiError(
      data?.message || `本地服务请求失败 (${response.status})`,
      response.status,
      data?.code,
    );
  }
  return data as T;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public retryAfter?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
import {
  calculateChartOffline,
  pcOperationOffline,
} from "./platform/offlineCalculationEngine";
import { COMPLETE_MODULE_DIRECTORY } from "./components/moduleForm/completeModuleDirectory";
import { sanitizeBaziWorkbenchBody, sanitizeCalculateBody } from "./platform/calculateContractParams";
import { canpingChartFromRpc, canpingRpcPayload } from './platform/canpingChart';
import { calculateSkillChart, pilotForChart } from './techniques/chartAdapter';
import { usesSkill } from './techniques/settings';

export async function publicApi<T = unknown>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  if (
    !(
      (method === "GET" && (path === "/health" || path === "/modules")) ||
      (method === "POST" && (path === "/charts/calculate" || path === "/pc/operations" || path === "/predict/pd"))
    )
  )
    throw new Error("此接口不允许公开访问");

  if (signal?.aborted) throw new Error("请求已取消");

  if (method === 'POST' && path === '/charts/calculate') {
    const chart = body as { kind: string; name: string; params: Record<string, any> };
    const pilot = pilotForChart(chart?.kind);
    if (pilot && usesSkill(pilot)) return await calculateSkillChart(chart, signal) as T;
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
      return (await calculateChartNative(body as any)) as T;
    }
    if (method === "POST" && path === "/pc/operations") {
      return (await pcOperationNative(body as any)) as T;
    }
    if (method === "POST" && path === "/predict/pd") {
      const result = await invokeRustBackend<{status: number; data: any}>("predict_pd_native", { body: body ?? {} });
      if (signal?.aborted) throw new PublicTransportError("请求已取消", "cancelled");
      if (!result || !Number.isInteger(result.status)) throw new PublicTransportError("本机计算返回了无效数据", "invalid-data");
      if (result.status < 200 || result.status >= 300) {
        throw new ApiError(result.data?.message || `本机计算失败 (${result.status})`, result.status, result.data?.code);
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

  // Canping already has a real native engine, with an independent RPC rather
  // than a legacy calculate-contract catalog entry. Keep all birth/options.
  const calculation = body as {kind?:string;name:string;params:any} | undefined;
  if (method==='POST' && path==='/charts/calculate' && calculation?.kind==='canping') {
    const {response,data}=await request('/chart-rpc','POST',null,{
      action:'shusuan/canping',payload:canpingRpcPayload(calculation.params),
    },signal);
    if (!response.ok) throw new ApiError(data?.message || `请求失败 (${response.status})`,response.status,data?.code);
    return canpingChartFromRpc(calculation as any,data) as T;
  }

  try {
    // 只裁剪 HTTP 出口；Tauri 原生与离线兜底仍拿完整 body（含 lat/lon/cityName/place）。
    const outgoing =
      method === "POST" && path === "/charts/calculate"
        ? sanitizeCalculateBody(body)
        : body;
    const bazi = method === "POST" && path === "/charts/calculate" && calculation?.kind === "bazi";
    let reply = bazi
      ? await request("/charts/calculate/bazi", method, null, sanitizeBaziWorkbenchBody(calculation), signal)
      : await request(path, method, null, outgoing, signal);
    // Older installed local services only provide the original Java contract.
    if (bazi && reply.response.status === 404) reply = await request(path, method, null, outgoing, signal);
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
      throw new ApiError(
        data?.message || `请求失败 (${response.status})`,
        response.status,
        data?.code,
      );
    }
    return data as T;
  } catch (err) {
    if (signal?.aborted) throw err;
    if (err instanceof ApiError) throw err;

    // 只有"完全连不上服务"（unreachable）才允许切换到内置引擎；
    // 超时、取消、无效响应必须如实上报，绝不能被离线兜底吞掉而假装成功。
    const unreachable =
      err instanceof PublicTransportError && err.failure === "unreachable";
    if (!unreachable) throw err;

    // 离线/脱机/无外部API服务时，无缝切换至内置同构引擎与完整技法目录
    if (method === "POST" && path === "/charts/calculate") {
      return calculateChartOffline(body as any) as T;
    }
    if (method === "POST" && path === "/pc/operations") {
      return pcOperationOffline(body as any) as T;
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
  if (result.operation !== snapshot.operation || !sameJson(result.input, snapshot.params))
    throw new Error("PC 服务返回了不匹配的计算输入，请重试");
  return result;
}
export async function api<T = unknown>(
  path: string,
  method = "GET",
  body?: unknown,
  retry = true,
  signal?: AbortSignal,
): Promise<T> {
  return applicationRequest<T>(path, method, body, retry, 1, signal);
}

/** Authenticated v2 business API, using the same account and refresh boundary as v1. */
export async function apiV2<T = unknown>(path: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<T> {
  return applicationRequest<T>(path, method, body, true, 2, signal);
}

type AccountAuthorization = "default" | "anonymous" | "required";

async function applicationRequest<T>(
  path: string, method: string, body: unknown, retry: boolean, version: 1 | 2, signal?: AbortSignal,
  authorization: AccountAuthorization = "default",
  credentials: AccountCredentials = "omit",
): Promise<T> {
  const generation = getSessionGeneration();
  const refreshable = !path.startsWith("/auth/") || authorization === "required";
  const authExchange = path === "/auth/login" || path === "/auth/register" || path === "/auth/refresh";
  const session = authExchange || authorization === "anonymous" ? null : getSession();
  if (authorization === "required" && !session) throw new ApiError("请先登录后操作。", 401, "UNAUTHORIZED");
  const v1Origin = requireApplicationApiBase();
  const cloudOrigin = version === 2 ? v1Origin.replace(/\/api\/v1$/, "/api/v2") : v1Origin;
  const { response, data } = await request(path, method, session, body, signal, cloudOrigin, true, credentials);
  requireCurrent(generation);
  if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");
  if (
    response.status === 401 &&
    session &&
    retry &&
    refreshable
  ) {
    // A concurrent request may already have rotated this account's tokens
    // before these old headers finish. Retry with that session once instead
    // of refreshing again with the captured, now revoked refresh token.
    const current = getSession();
    if (current?.accessToken !== session.accessToken)
      return applicationRequest<T>(path, method, body, false, version, signal, authorization, credentials);
    if (!refreshWork || refreshWork.generation !== generation) {
      const work = { generation, promise: Promise.resolve(), revokeOnArrival: false };
      work.promise = (async () => {
        try {
          const refreshed = await request("/auth/refresh", "POST", null, {
            refreshToken: session.refreshToken,
          }, undefined, v1Origin, true);
          const next = refreshed.response.ok ? parseSession(refreshed.data) : null;
          if (work.revokeOnArrival && next?.user.id === session.user.id) void revokeAccountSession(next, v1Origin);
          requireCurrent(generation);
          if (!refreshed.response.ok) {
            const { status } = refreshed.response;
            if (status === 401) setSession(null);
            throw new ApiError(refreshed.data?.message ||
              (status === 401 ? "会话已过期，请重新登录" : "暂时无法恢复会话，请稍后重试"), status, refreshed.data?.code);
          }
          if (!next || next.user.id !== session.user.id) throw Error("账号服务返回了无效会话，请重试");
          // Token rotation belongs to this identity and keeps its UI cache.
          writeSession(next);
        } finally {
          if (refreshWork === work) refreshWork = null;
        }
      })();
      refreshWork = work;
    }
    await refreshWork.promise;
    requireCurrent(generation);
    if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");
    return applicationRequest<T>(path, method, body, false, version, signal, authorization, credentials);
  }
  if (response.status === 204) return undefined as T;
  if (!response.ok) {
    if (response.status === 401 && session && getSession()?.accessToken === session.accessToken && !path.startsWith("/auth/"))
      setSession(null);
    const retryAfter = Number(response.headers?.get("Retry-After"));
    throw new ApiError(
      data?.message || `请求失败 (${response.status})`,
      response.status,
      data?.code,
      Number.isSafeInteger(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
    );
  }
  return data;
}

export async function authenticateAccount(mode: "login" | "register", input: {
  email: string;
  password: string;
  displayName?: string;
}, signal?: AbortSignal): Promise<Session> {
  const session = parseSession(await api<unknown>(`/auth/${mode}`, "POST", input, false, signal));
  if (!session) throw new Error("账号服务返回了无效会话，请重试");
  return session;
}

export type AccountAvatarData = {
  source: "default" | "custom" | OAuthProviderName;
  url: string | null;
  provider: OAuthProviderName | null;
};
export type AccountAvatarUpdate = { source: "custom"; image: string } | { source: "provider" } | { source: "default" };

const providerAvatarHosts: Record<OAuthProviderName, RegExp> = {
  github: /^avatars\d*\.githubusercontent\.com$/,
  google: /^lh\d+\.googleusercontent\.com$/,
  discord: /^cdn\.discordapp\.com$/,
  qq: /^(?:q|qzapp|thirdqq)\.qlogo\.cn$/,
  linuxdo: /^(?:cdn[0-9]*\.)?linux\.do$/,
};

function validAvatarUrl(source: AccountAvatarData["source"], url: unknown): url is string | null {
  if (url === null) return true;
  if (typeof url !== "string" || source === "default") return false;
  if (source === "custom") return /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(url);
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password && !parsed.port &&
      providerAvatarHosts[source].test(parsed.hostname);
  } catch {
    return false;
  }
}

function parseAccountAvatar(result: unknown): AccountAvatarData {
  if (!isObject(result)) throw new Error("账号服务返回了无效的头像。");
  const { source, provider, url } = result;
  if ((source !== "default" && source !== "custom" && !isOAuthProviderName(source)) ||
      (provider !== null && !isOAuthProviderName(provider)) || !validAvatarUrl(source, url)) {
    throw new Error("账号服务返回了无效的头像。");
  }
  return { source, url, provider };
}

const accountAvatarPath = "/me/avatar?discordAvatar=1&qqAvatar=1&linuxdoAvatar=1";

export async function getAccountAvatar(signal?: AbortSignal): Promise<AccountAvatarData> {
  return parseAccountAvatar(await applicationRequest<unknown>(accountAvatarPath, "GET", undefined, true, 1, signal, "required"));
}

export async function patchAccountAvatar(input: AccountAvatarUpdate, signal?: AbortSignal): Promise<AccountAvatarData> {
  return parseAccountAvatar(await applicationRequest<unknown>(accountAvatarPath, "PATCH", input, true, 1, signal, "required"));
}

export type EmailCodePurpose = "login" | "register" | "reset" | "verify";
type EmailCodeRequest = { purpose: Exclude<EmailCodePurpose, "verify">; email: string } | { purpose: "verify"; password: string };
type EmailCompletion = { email: string; code: string } & (
  { purpose: "login" } | { purpose: "register"; password: string; displayName: string } | { purpose: "reset"; password: string }
);
type EmailAuthStatus = { enabled: boolean; registrationRequiresCode: boolean; emailVerified?: boolean; accountMergeAvailable?: boolean };

export async function getEmailAuthStatus(authenticated: boolean, signal?: AbortSignal): Promise<EmailAuthStatus> {
  const result = await applicationRequest<unknown>("/auth/email/status", "GET", undefined, authenticated, 1, signal,
    authenticated ? "required" : "anonymous");
  if (!isObject(result) || typeof result.enabled !== "boolean" || typeof result.registrationRequiresCode !== "boolean" ||
      (result.emailVerified !== undefined && typeof result.emailVerified !== "boolean") ||
      (result.accountMergeAvailable !== undefined && typeof result.accountMergeAvailable !== "boolean"))
    throw new Error("账号服务返回了无效的邮箱验证状态。");
  return {
    enabled: result.enabled,
    registrationRequiresCode: result.registrationRequiresCode,
    emailVerified: authenticated ? result.emailVerified : undefined,
    accountMergeAvailable: authenticated && result.accountMergeAvailable === true,
  };
}

export async function sendEmailCode(input: EmailCodeRequest, signal?: AbortSignal) {
  const authenticated = input.purpose === "verify";
  const result = await applicationRequest<unknown>("/auth/email/code", "POST", input, authenticated, 1, signal,
    authenticated ? "required" : "anonymous");
  if (!isObject(result) || typeof result.expiresIn !== "number" || !Number.isSafeInteger(result.expiresIn) || result.expiresIn <= 0 ||
      typeof result.retryAfter !== "number" || !Number.isSafeInteger(result.retryAfter) || result.retryAfter <= 0)
    throw new Error("账号服务返回了无效的验证码发送回执。");
  return { expiresIn: result.expiresIn, retryAfter: result.retryAfter };
}

export async function completeEmailAuth(input: EmailCompletion, signal?: AbortSignal): Promise<Session> {
  const response = await applicationRequest<unknown>("/auth/email/complete", "POST", input, false, 1, signal, "anonymous");
  const session = parseSession(response);
  if (!session) throw new Error("账号服务返回了无效会话，请重试。");
  return session;
}

export async function verifyAccountEmail(code: string, signal?: AbortSignal): Promise<void> {
  const response = await applicationRequest<unknown>("/auth/email/complete", "POST", { purpose: "verify", code }, true, 1, signal, "required");
  if (!isObject(response) || response.verified !== true) throw new Error("账号服务返回了无效的邮箱验证结果。");
}

export async function previewAccountMerge(existingAccessToken: string, signal?: AbortSignal) {
  const result = await applicationRequest<unknown>("/auth/account/merge/preview", "POST", { existingAccessToken }, true, 1, signal, "required");
  if (!isObject(result) || typeof result.email !== "string" || !result.email ||
      (result.sourceEmail !== undefined && typeof result.sourceEmail !== "string") ||
      typeof result.archives !== "number" || !Number.isSafeInteger(result.archives) || result.archives < 0 ||
      !Array.isArray(result.providers) || !result.providers.length || !result.providers.every(isOAuthProviderName) ||
      typeof result.confirmation !== "string" || !/^\d{10}\.[A-Za-z0-9_-]{43}$/.test(result.confirmation)) {
    throw new Error("账号服务返回了无效的合并预览。");
  }
  return { email: result.email, sourceEmail: result.sourceEmail, archives: result.archives,
    providers: result.providers as OAuthProviderName[], confirmation: result.confirmation };
}

export async function confirmAccountMerge(existingAccessToken: string, confirmation: string, signal?: AbortSignal) {
  const result = await applicationRequest<unknown>("/auth/account/merge/confirm", "POST",
    { existingAccessToken, confirmation }, true, 1, signal, "required");
  if (!isObject(result) || result.merged !== true) throw new Error("账号服务返回了无效的合并结果。");
}

export type OAuthIntent = "login" | "link";
export type DesktopOAuthReturn = { port: number; token: string };
type OAuthStartInput = { challenge: string; display?: "mobile" } &
  ({ intent: "login"; desktopReturn?: DesktopOAuthReturn } | { intent: "link"; password: string });
export type OAuthEmailProof = { email: string; code: string };
type OAuthStart = { attemptId: string; authorizationUrl: string; expiresIn: number };
type OAuthFinish = { status: "pending" } | { status: "confirmation-required" } |
  { status: "email-verification-required"; emailOptional?: true } | { status: "linked" } | { status: "signed-in"; session: Session };

const oauthAuthorization = (intent: OAuthIntent): AccountAuthorization =>
  intent === "link" ? "required" : "anonymous";

export async function getOAuthStatus(intent: OAuthIntent, signal?: AbortSignal) {
  const result = await applicationRequest<unknown>("/auth/oauth/providers", "GET", undefined, intent === "link", 1, signal,
    oauthAuthorization(intent));
  if (!isObject(result) || typeof result.githubLinked !== "boolean" ||
      (result.googleLinked !== undefined && typeof result.googleLinked !== "boolean") ||
      (result.discordLinked !== undefined && typeof result.discordLinked !== "boolean") ||
      (result.qqLinked !== undefined && typeof result.qqLinked !== "boolean") ||
      (result.linuxdoLinked !== undefined && typeof result.linuxdoLinked !== "boolean") || !Array.isArray(result.providers))
    throw new Error("账号服务返回了无效的授权状态。");
  const providers = result.providers;
  return {
    providers: oauthProviderNames.filter(provider => providers.includes(provider)),
    linked: {
      github: intent === "link" && result.githubLinked,
      google: intent === "link" && result.googleLinked === true,
      discord: intent === "link" && result.discordLinked === true,
      qq: intent === "link" && result.qqLinked === true,
      linuxdo: intent === "link" && result.linuxdoLinked === true,
    },
    oauthBrowserOrigin: typeof result.oauthBrowserOrigin === "string" ? result.oauthBrowserOrigin : undefined,
    googleBrowserOrigin: typeof result.googleBrowserOrigin === "string" ? result.googleBrowserOrigin : undefined,
    desktopOAuthReturn: result.desktopOAuthReturn === true,
  };
}

function oauthCredentials(intent: OAuthIntent, browserSignIn: boolean): AccountCredentials {
  return intent === "login" && browserSignIn ? "include" : "omit";
}

export async function startOAuth(provider: OAuthProviderName, input: OAuthStartInput, signal?: AbortSignal, browserSignIn = false): Promise<OAuthStart> {
  const result = await applicationRequest<unknown>(`/auth/oauth/${provider}/start`, "POST", input, input.intent === "link", 1, signal,
    oauthAuthorization(input.intent), oauthCredentials(input.intent, browserSignIn));
  if (!isObject(result) || typeof result.attemptId !== "string" || !result.attemptId ||
      typeof result.authorizationUrl !== "string" || typeof result.expiresIn !== "number" ||
      !Number.isSafeInteger(result.expiresIn) || result.expiresIn <= 0 || result.expiresIn > 300)
    throw new Error("账号服务返回了无效的授权请求。");
  const { attemptId, authorizationUrl, expiresIn } = result;
  return { attemptId, authorizationUrl, expiresIn };
}

export async function finishOAuth(
  provider: OAuthProviderName, intent: OAuthIntent,
  input: { attemptId: string; verifier: string; completionCode?: string; emailRegistration?: OAuthEmailProof; continueWithoutEmail?: true },
  signal?: AbortSignal,
  browserSignIn = false,
): Promise<OAuthFinish> {
  const credentials = oauthCredentials(intent, browserSignIn);
  const result = await applicationRequest<unknown>(`/auth/oauth/${provider}/finish`, "POST", input, intent === "link", 1, signal,
    oauthAuthorization(intent), credentials);
  if (isObject(result)) {
    if (result.status === "pending" || result.status === "confirmation-required") return { status: result.status };
    if (intent === "link" && input.completionCode && result.status === "linked") return { status: "linked" };
    if (intent === "login" && (input.completionCode || credentials === "include")) {
      if (requiresOAuthRegistrationEmail(provider) && result.status === "email-verification-required") {
        return { status: result.status, ...(result.emailOptional === true ? { emailOptional: true } : {}) };
      }
      if (result.status === "signed-in") {
        const session = parseSession(result.session);
        if (session) return { status: "signed-in", session };
      }
    }
  }
  throw new Error("账号服务返回了无效的授权结果，请重试。");
}

export async function refreshAccountProfile() {
  const generation = getSessionGeneration();
  const user = await api<unknown>("/me");
  const session = getSession();
  if (session && activeAccount(user) && user.id === session.user.id && isSessionCurrent(generation))
    writeSession({ ...session, user });
}

/** Refresh an expired access token through the normal session path before streaming. */
export async function currentChatAccessToken(signal?: AbortSignal): Promise<string> {
  const generation = getSessionGeneration();
  if (!getSession()) throw new Error("请先登录后使用服务端模型");
  if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");
  await api("/me");
  if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");
  const token = getSession()?.accessToken;
  requireCurrent(generation);
  if (!token) throw new Error("会话已过期，请重新登录");
  return token;
}
export async function logout() {
  const session = getSession();
  const pending = refreshWork?.generation === getSessionGeneration() ? refreshWork : null;
  if (pending) pending.revokeOnArrival = true;
  setSession(null);
  try {
    if (session) await revokeAccountSession(session, requireApplicationApiBase(), !pending);
  } catch {}
}

async function revokeAccountSession(session: Session, origin: string, recoverExpired = false) {
  try {
    const result = await request("/auth/logout", "POST", session, undefined, undefined, origin, true);
    if (!recoverExpired || result.response.status !== 401) return;
    const refreshed = await request("/auth/refresh", "POST", null, { refreshToken: session.refreshToken }, undefined, origin, true);
    const renewed = refreshed.response.ok ? parseSession(refreshed.data) : null;
    if (renewed?.user.id === session.user.id)
      await request("/auth/logout", "POST", renewed, undefined, undefined, origin, true);
  } catch {}
}
