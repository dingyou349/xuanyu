// [zeri shim] 后端「择日扫描」链路的移动端适配。
//
// 原版路径: services/electionScan.js（POST /electionscan/scan|explain、/indiaelectionscan，
//   经 kentang 本地服务直连）。本仓真值链 = 原生 Rust `universal_backend_rpc` 端点族
//   electionscan/scan|conditiontypes|explain 与 indiaelectionscan/scan|explain
//   （引擎已随包：election_scan_engine / india_election_scan，与原版 astropy 家族同源）。
//
// 口径（铁律）：
//   · 测试/金标回放经 globalThis.__HOROSA_ZERI_SCAN_FETCH__ 注入确定性桩
//     （(name, values, options) => 响应对象），存在即逐调用委托——产品路径永不设置该钩子；
//   · 桌面与网页走**同一**通道：tauriBridge.invokeUniversalBackendRpc 在桌面走 Tauri invoke，
//     在网页/移动端走 POST /api/v1/predict/native（白名单见 web/src/platform/tauriBridge.ts:288-360，
//     其中 :303-305 indiaelectionscan/*、:319-321 electionscan/*）；本文件不再做 isTauri 分流；
//   · 回包 ResultCode≠0 按**原版 services/electionScan.js 同款语义**抛错
//     （span_too_large 中文 humanize、detail 透传、err.scanError 挂原始 payload）；
//   · 桥/网络异常 → 透传真实错误（排障要看到后端原文），绝不返回估算/示例值。
import { invokeUniversalBackendRpc } from "../../tauriBridge";

// [C3 压检实抓 2026-08-30] 远端扫描的结构化错误码 → 用户话（与 services/electionScan.js 逐字同款）。
// 只译**结构化已知码**；未知码保留原文（排障要看得到真错误，宁生勿瞒）。
function humanizeScanError(payload, fallback) {
  const code = payload && payload.err;
  if (code === "span_too_large") {
    const m2 = /([\d.]+)d exceeds ([\d.]+)d/.exec((payload && payload.detail) || "");
    const got = m2 ? Math.round(parseFloat(m2[1])) : null;
    const cap = m2 ? Math.round(parseFloat(m2[2])) : 93;
    return `时间范围${got ? ` ${got} 天` : ""}超过单次扫描上限 ${cap} 天——请缩短范围，或分段搜索`;
  }
  const detail = payload && payload.detail ? `${payload.err || ""}: ${payload.detail}` : (payload && payload.err) || "";
  return detail || fallback;
}

// 从原生或网页代理的 {ResultCode, Result} 信封读取回包。
// 返回 Result；ResultCode≠0 时按 kind 归错（scan/explain 用 payload，conditiontypes 用固定码）。
async function nativeCall(name, endpoint, values, kind, options) {
  let rsp;
  try {
    rsp = options?.signal
      ? await invokeUniversalBackendRpc(endpoint, values || {}, { signal: options.signal })
      : await invokeUniversalBackendRpc(endpoint, values || {});
  } catch (e) {
    // 桥/网络异常：透传真实错误（不包装成兜底文案，以免掩盖后端原文）。
    throw e;
  }
  if (!rsp || rsp.ResultCode !== 0) {
    const payload = rsp && rsp.Result;
    if (kind === "conditiontypes") {
      throw new Error("electionscan.conditiontypes.failed");
    }
    const fallback = kind === "explain"
      ? "electionscan.explain.failed"
      : "electionscan.fetch.failed(本地计算服务未运行?)";
    const message = kind === "explain"
      ? ((payload && payload.detail) || fallback)
      : humanizeScanError(payload, fallback);
    const err = new Error(message);
    err.scanError = payload || null;
    throw err;
  }
  return rsp.Result;
}

function delegate(name, values, options, native) {
  const hook = typeof globalThis !== "undefined" ? globalThis.__HOROSA_ZERI_SCAN_FETCH__ : null;
  if (typeof hook === "function") {
    return Promise.resolve(hook(name, values, options));
  }
  return native();
}

export function fetchElectionScan(values, options) {
  return delegate("fetchElectionScan", values, options,
    () => nativeCall("fetchElectionScan", "electionscan/scan", values, "scan", options));
}
export function fetchElectionConditionTypes(values, options) {
  return delegate("fetchElectionConditionTypes", values, options,
    () => nativeCall("fetchElectionConditionTypes", "electionscan/conditiontypes", values, "conditiontypes"));
}
export function fetchElectionExplain(values, options) {
  return delegate("fetchElectionExplain", values, options,
    () => nativeCall("fetchElectionExplain", "electionscan/explain", values, "explain"));
}
export function fetchIndiaElectionScan(values, options) {
  return delegate("fetchIndiaElectionScan", values, options,
    () => nativeCall("fetchIndiaElectionScan", "indiaelectionscan/scan", values, "scan", options));
}
export function fetchIndiaElectionExplain(values, options) {
  return delegate("fetchIndiaElectionExplain", values, options,
    () => nativeCall("fetchIndiaElectionExplain", "indiaelectionscan/explain", values, "explain"));
}
export default { fetchElectionScan, fetchElectionConditionTypes, fetchElectionExplain, fetchIndiaElectionScan, fetchIndiaElectionExplain };
