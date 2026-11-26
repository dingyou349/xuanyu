/**
 * 策天 / 飞宫 / 皇极 / 卜术原版端点的双通道取数。
 *
 * - 桌面（Tauri）：`invokeUniversalBackendRpc` → `universal_backend_rpc`，与既有原生分支完全一致。
 * - 网页：端点已登记在 `platform/tauriBridge` 白名单；本适配器仍按同一生产请求形状
 *   直连 `/api/v1/predict/native`：`{endpoint, method, params}`，便于测试逐字段核对
 *   endpoint/params。参数归并规则与 bridge 保持一致，不另造、不降级。
 *
 * 失败一律抛真实原因并显式标记「未取数」，绝不回退示例盘或默认值。
 */
import {isTauri, invokeUniversalBackendRpc} from "../platform/tauriBridge";
import {apiFetch} from "../platform/apiTransport";

export type NativeEnvelope<T = unknown> = {
  ResultCode?: unknown;
  Result?: T;
  message?: unknown;
  error?: unknown;
  code?: unknown;
  [key: string]: unknown;
};

function errorDetail(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const value = body as Record<string, any>;
  const candidates = [
    value.message,
    value.error,
    value.Result?.error,
    value.Result?.message,
    value.code,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
  }
  return "";
}

function failure(endpoint: string, reason: string): Error {
  return new Error(`[${endpoint}] 原生计算未取数：${reason}`);
}

/**
 * 发送原始 RPC 并返回服务信封。网页与桌面使用完全相同的 endpoint/payload；
 * 网页侧只做与 Tauri bridge 相同的 `{method, params}` 归并，不改动任何业务参数。
 */
export async function invokeCnyibuNativeRpc<T = any>(
  endpoint: string,
  payload: any = {},
): Promise<T> {
  if (isTauri()) {
    return await invokeUniversalBackendRpc<T>(endpoint, payload);
  }

  const method = typeof payload?.method === "string" ? payload.method : undefined;
  const onlyMethodAndParams = !!payload && typeof payload === "object"
    && Object.keys(payload).every((key) => key === "method" || key === "params");
  const params = method
    ? (onlyMethodAndParams ? (payload?.params ?? {}) : Object.assign({}, payload))
    : payload;

  let response: Response;
  try {
    response = await apiFetch("/predict/native", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({endpoint, method, params}),
    });
  } catch (reason) {
    throw failure(
      endpoint,
      `本地预测服务不可达（${reason instanceof Error ? reason.message : String(reason)}）`,
    );
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = errorDetail(data);
    throw failure(
      endpoint,
      `本地预测服务返回 HTTP ${response.status}${detail ? `：${detail}` : ""}`,
    );
  }
  return data as T;
}

export type NativeResultOptions = {
  /** 必须由服务显式声明为 false 的完整度边界字段，防止把未完成能力冒充完整结果。 */
  requireFalse?: string[];
  /** 错误信息中的中文技法标签（可选）。 */
  label?: string;
};

/**
 * 统一解包 `{ResultCode, Result, complete*Available}` 生产信封。
 * ResultCode 非 0、缺 Result 或完整度边界不成立时抛出携带服务真实原因的错误。
 */
export async function invokeCnyibuNativeResult<T = any>(
  endpoint: string,
  payload: any = {},
  options: NativeResultOptions = {},
): Promise<T> {
  const envelope = await invokeCnyibuNativeRpc<NativeEnvelope<T>>(endpoint, payload);
  const prefix = options.label ? `${options.label} ` : "";
  if (!envelope || typeof envelope !== "object") {
    throw failure(endpoint, `${prefix}服务未返回结果信封`);
  }
  if (envelope.ResultCode !== 0) {
    const detail = errorDetail(envelope);
    const code = typeof envelope.ResultCode === "number"
      ? `ResultCode=${envelope.ResultCode}`
      : "缺少 ResultCode";
    throw failure(endpoint, `${prefix}${code}${detail ? `：${detail}` : ""}`);
  }
  if (!("Result" in envelope) || envelope.Result === undefined) {
    throw failure(endpoint, `${prefix}响应缺少 Result`);
  }
  for (const key of options.requireFalse ?? []) {
    if (envelope[key] !== false) {
      throw failure(endpoint, `${prefix}服务未声明 ${key}=false，拒绝冒充完整结果`);
    }
  }
  return envelope.Result as T;
}
