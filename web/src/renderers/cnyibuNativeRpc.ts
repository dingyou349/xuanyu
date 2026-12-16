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
  const value = body as Record<string, unknown>;
  const resultRecord = value.Result && typeof value.Result === "object"
    ? (value.Result as Record<string, unknown>)
    : null;
  const candidates = [
    value.message,
    value.error,
    resultRecord?.error,
    resultRecord?.message,
    value.code,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
  }
  return "";
}

function failure(label: string | undefined, reason: string): Error {
  const prefix = label ? `${label} ` : "";
  return new Error(`${prefix}${reason}`);
}

/**
 * 发送原始 RPC 并返回服务信封。网页与桌面使用完全相同的 endpoint/payload；
 * 网页侧只做与 Tauri bridge 相同的 `{method, params}` 归并，不改动任何业务参数。
 */
export async function invokeCnyibuNativeRpc<T = unknown>(
  endpoint: string,
  payload: unknown = {},
): Promise<T> {
  if (isTauri()) {
    return await invokeUniversalBackendRpc<T>(endpoint, payload);
  }

  const payloadObj = payload && typeof payload === "object"
    ? (payload as Record<string, unknown>)
    : null;
  const method = typeof payloadObj?.method === "string" ? payloadObj.method : undefined;
  const onlyMethodAndParams = !!payloadObj
    && Object.keys(payloadObj).every((key) => key === "method" || key === "params");
  const params = method
    ? (onlyMethodAndParams ? (payloadObj?.params ?? {}) : Object.assign({}, payloadObj))
    : payload;

  let response: Response;
  try {
    response = await apiFetch("/predict/native", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({endpoint, method, params}),
    });
  } catch (reason) {
    console.error("[cnyibuNativeRpc] 计算服务不可达:", endpoint, reason);
    throw failure(undefined, "当前计算服务未响应，请重试");
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = errorDetail(data);
    throw failure(
      undefined,
      detail ? `排盘计算暂未完成：${detail}` : "排盘计算暂未完成，请稍后重试",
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
 * ResultCode 非 0、缺 Result 或完整度边界不成立时抛出携带清晰提示的错误。
 */
export async function invokeCnyibuNativeResult<T = unknown>(
  endpoint: string,
  payload: unknown = {},
  options: NativeResultOptions = {},
): Promise<T> {
  const envelope = await invokeCnyibuNativeRpc<NativeEnvelope<T>>(endpoint, payload);
  if (!envelope || typeof envelope !== "object") {
    throw failure(options.label, "排盘计算暂未完成，请稍后重试");
  }
  if (envelope.ResultCode !== 0) {
    const detail = errorDetail(envelope);
    throw failure(
      options.label,
      detail ? `排盘计算暂未完成：${detail}` : "排盘计算暂未完成，请稍后重试",
    );
  }
  if (!("Result" in envelope) || envelope.Result === undefined) {
    throw failure(options.label, "排盘计算暂未完成，当前计算服务返回结果不完整");
  }
  for (const key of options.requireFalse ?? []) {
    if (envelope[key] !== false) {
      throw failure(options.label, "排盘计算暂未完成，请稍后重试");
    }
  }
  return envelope.Result as T;
}
