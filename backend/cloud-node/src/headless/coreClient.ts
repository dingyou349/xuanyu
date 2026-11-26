import { isObject } from "./execution.js";
import { HeadlessError, type ToolArgs } from "./toolTypes.js";

const loopback = new Set(["127.0.0.1", "localhost", "[::1]"]);
const corePaths = new Set([
  "/health/ready", "/health/live", "/api/v1/health/ready", "/api/v1/health/live", "/api/v1/version", "/api/v1/modules",
  "/api/v1/predict/native", "/api/v1/calculate", "/api/v1/charts/calculate", "/api/v1/charts/calculate/bazi",
  "/api/v1/chart-rpc", "/api/v1/pc/operations", "/api/v1/predict/dice", "/api/v1/predict/persianchart", "/liureng/runyear",
  "/api/v1/fengshui/three-original-native", "/qizheng/moira",
  "/api/v1/calendar/month", "/api/v1/gua/desc", "/api/v1/common/pithy",
  "/api/v1/location/acg", "/api/v1/location/acgpoint", "/api/v1/planetarium/state", "/api/v1/india/rectification/scan",
]);

export function corePathAllowed(path: string) {
  return corePaths.has(path) ||
    /^\/api\/v1\/reference\/(?:python|java)\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+){0,4}$/.test(path) ||
    /^\/api\/v1\/xuanshi\/(?:summary|dynasties|celestial-terms|facets|timeline|decade_omens|microchronology|daily|map|persons-graph|search)$/.test(path);
}

export function verifyCoreOrigin(input: string) {
  const url = new URL(input);
  if (url.protocol !== "http:" || !loopback.has(url.hostname) || url.pathname !== "/" ||
      url.username || url.password || url.hash || url.search) throw Error("计算后端必须是本机回环 HTTP 地址");
  return url.origin;
}

export function createCoreClient(origin: string, request = fetch) {
  const base = verifyCoreOrigin(origin);
  async function requestCore(path: string, body: ToolArgs | undefined, signal: AbortSignal): Promise<unknown> {
    if (!corePathAllowed(path)) throw new HeadlessError(422, "E_OP_UNSUPPORTED", "未提供此计算操作");
    let response: Response;
    try {
      response = await request(base + path, {
        method: body === undefined ? "GET" : "POST", redirect: "error", signal,
        ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { "content-type": "application/json" } }),
      });
    } catch (error) {
      if (signal.aborted) throw signal.reason;
      throw new HeadlessError(503, "NOT_READY", "本机计算服务不可达");
    }
    const data: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const detail = isObject(data) ? data : {};
      const status = response.status >= 500 ? response.status : response.status === 429 ? 429 : 422;
      throw new HeadlessError(status, typeof detail.code === "string" ? detail.code : "E_CAST_BACKEND",
        typeof detail.message === "string" ? detail.message : "本机计算未返回结果");
    }
    if (data === undefined) throw new HeadlessError(502, "E_CAST_BACKEND", "本机计算回包格式异常");
    return data;
  }
  return { base, requestCore, async core(operation: string, params: ToolArgs, signal: AbortSignal): Promise<unknown> {
    if (!/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+){0,5}$/.test(operation)) {
      throw new HeadlessError(422, "E_OP_UNSUPPORTED", "计算操作名无效");
    }
    const raw = await requestCore("/api/v1/predict/native", { endpoint: operation, params }, signal);
    if (!isObject(raw)) return raw;
    const data = isObject(raw.response) ? raw.response : raw;
    if (Object.hasOwn(data, "ResultCode") && Number(data.ResultCode) !== 0) {
      throw new HeadlessError(422, "E_CAST_BACKEND", typeof data.ResultMsg === "string" ? data.ResultMsg : "本机计算返回错误");
    }
    return data.Result ?? data.result ?? data;
  } };
}
