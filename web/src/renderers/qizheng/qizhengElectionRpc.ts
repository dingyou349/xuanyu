/**
 * 七政选举面板双通道取数适配器。
 *
 * 真值只有两处，绝不回退近似/默认值：
 *  - 桌面：`invokeRustBackend("universal_backend_rpc", {endpoint, payload})`（Tauri 原生）；
 *  - 网页：`invokeUniversalBackendRpc(endpoint, payload)` → `/api/v1/predict/native`。
 *
 * 两个通道都返回 `{ResultCode, Result, complete*Available}` 信封。本适配器只做统一解包：
 * `ResultCode` 非 0、缺少 `Result`、或接口未声明完整度边界为 false 时，抛出后端真实错误。
 *
 * 注意：网页网关必须原样转发完整 payload（含与 method 同级的 snapshot / 古法参数），
 * 否则服务端会因缺参报错；本适配器不会为网页改写参数来掩盖该错误。
 */
import {
  isTauri,
  invokeRustBackend,
  invokeUniversalBackendRpc,
} from "../../platform/tauriBridge";

export type QizhengRpcEnvelope = {
  ResultCode?: unknown;
  Result?: unknown;
  message?: unknown;
  error?: unknown;
  detail?: unknown;
  code?: unknown;
  [key: string]: unknown;
};

export type QizhengRpcOptions = {
  /** 信封上的完整度标志；必须显式为 false（未完整可用），否则 fail-closed。 */
  incompleteFlag?: string;
};

function textOf(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** 保留后端真实错误文本；对结构化 Result.err/detail 也做提取，不做模板化掩盖。 */
function errorDetailOf(envelope: QizhengRpcEnvelope): string {
  for (const key of ["message", "error", "detail"] as const) {
    const text = textOf(envelope[key]);
    if (text) return text;
  }
  const result = envelope.Result;
  const resultText = textOf(result);
  if (resultText) return resultText;
  if (result && typeof result === "object" && !Array.isArray(result)) {
    const record = result as Record<string, unknown>;
    for (const key of ["err", "error", "message", "detail"] as const) {
      const text = textOf(record[key]);
      if (text) return text;
    }
  }
  const code = textOf(envelope.code);
  if (code) return code;
  return envelope.ResultCode === undefined
    ? "缺少 ResultCode"
    : `ResultCode ${String(envelope.ResultCode)}`;
}

/**
 * 调用七政选举端点并解包 `Result`。桌面与网页使用完全相同的 endpoint/payload，
 * 不给网页另造参数；任何缺失/错误都抛出，让面板显示显式「取数失败」与真实原因。
 */
export async function invokeQizhengElectionRpc<T = unknown>(
  endpoint: string,
  payload: Record<string, unknown>,
  options: QizhengRpcOptions = {},
): Promise<T> {
  let envelope: QizhengRpcEnvelope;
  try {
    envelope = isTauri()
      ? await invokeRustBackend<QizhengRpcEnvelope>("universal_backend_rpc", {
          endpoint,
          payload,
        })
      : await invokeUniversalBackendRpc<QizhengRpcEnvelope>(endpoint, payload);
  } catch (reason) {
    const detail = reason instanceof Error ? reason.message : String(reason);
    throw new Error(
      `取数失败：七政原生接口 ${endpoint} 调用失败${detail ? `：${detail}` : ""}`,
    );
  }

  if (!envelope || typeof envelope !== "object" || Array.isArray(envelope)) {
    throw new Error(`取数失败：七政原生接口 ${endpoint} 未返回结果信封`);
  }
  const resultCode = envelope.ResultCode;
  if (typeof resultCode !== "number" || !Number.isFinite(resultCode) || resultCode !== 0) {
    throw new Error(
      `取数失败：七政原生接口 ${endpoint} 返回错误（${errorDetailOf(envelope)}）`,
    );
  }
  if (!Object.prototype.hasOwnProperty.call(envelope, "Result")) {
    throw new Error(`取数失败：七政原生接口 ${endpoint} 缺少 Result`);
  }
  if (options.incompleteFlag !== undefined && envelope[options.incompleteFlag] !== false) {
    throw new Error(
      `取数失败：七政原生接口 ${endpoint} 未声明 ${options.incompleteFlag}=false`,
    );
  }
  return envelope.Result as T;
}
