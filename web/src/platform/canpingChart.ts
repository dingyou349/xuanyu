type CanpingRequest = { kind: string; name: string; params: any };

export function canpingRpcPayload(params: any): { params: Record<string, unknown> } {
  const source=params && typeof params==='object' && !Array.isArray(params) ? params : {};
  const options=source.options && typeof source.options==='object' && !Array.isArray(source.options) ? source.options : {};
  return {params:{...options,...source}};
}

/** The standalone native RPC returns the same result used by Tauri's chart. */
export function canpingChartFromRpc(request: CanpingRequest, envelope: any) {
  const result=envelope?.Result;
  if (envelope?.ResultCode!==0 || !result?.benming || !result?.fourPillars || !Array.isArray(result?.dayun) || !result.dayun.length) {
    throw new Error('原生参评计算响应不完整');
  }
  return {
    kind:'canping',name:request.name,params:JSON.parse(JSON.stringify(request.params)),
    result,coreVersion:'horosa-rust-core-0.3',calculatedAt:new Date().toISOString(),
  };
}
