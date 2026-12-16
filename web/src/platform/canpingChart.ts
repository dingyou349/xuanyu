type UnknownRecord = Record<string, unknown>;
type CanpingRequest = { kind: string; name: string; params: unknown };

function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : {};
}

export function canpingRpcPayload(params: unknown): { params: UnknownRecord } {
  const source = asRecord(params);
  const options = asRecord(source.options);
  return { params: { ...options, ...source } };
}

/** The standalone native RPC returns the same result used by Tauri's chart. */
export function canpingChartFromRpc(request: CanpingRequest, envelope: unknown) {
  const env = asRecord(envelope);
  const result = asRecord(env.Result);
  if (
    env.ResultCode !== 0
    || !result.benming
    || !result.fourPillars
    || !Array.isArray(result.dayun)
    || !result.dayun.length
  ) {
    throw new Error("原生参评计算响应不完整");
  }
  return {
    kind: "canping",
    name: request.name,
    params: JSON.parse(JSON.stringify(request.params)),
    result,
    coreVersion: "xuanyu-rust-core-0.3",
    calculatedAt: new Date().toISOString(),
  };
}
