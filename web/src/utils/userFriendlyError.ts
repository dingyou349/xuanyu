/**
 * Translates raw network, HTTP, protocol, and storage error text into
 * concise, natural Chinese addressed to "你" for end-user notices.
 */
const TECHNICAL_PATTERN_MAP: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(?:CORS|cross[- ]origin|Failed to fetch|NetworkError|ERR_NETWORK)\b/i, "网络连接受限，请检查网络或服务地址后重试。"],
  [/\b(?:AbortError|timed?\s*out|timeout)\b/i, "请求等待超时，请稍后重试。"],
  [/\bHTTP\s*501\b|NOT_MIGRATED|契约端点/i, "该功能的部分进阶数据暂未就绪，请稍后再试。"],
  [/\bHTTP\s*401\b|\bUnauthorized\b/i, "身份校验未通过，请重新登录或核对密钥。"],
  [/\bHTTP\s*403\b|\bForbidden\b/i, "当前账号或密钥暂无访问权限。"],
  [/\bHTTP\s*404\b|\bNot Found\b/i, "未找到对应服务或资源，请核对地址后重试。"],
  [/\bHTTP\s*429\b|rate.?limit/i, "请求过于频繁，请稍等片刻再试。"],
  [/\bHTTP\s*400\b|INVALID_INPUT|请求参数不正确|unsupported.*param/i, "当前术数暂不支持按现有信息直接快捷排盘，建议点下方「进入工作台」核对参数后起盘。"],
  [/\bHTTP\s*5\d\d\b|Internal Server Error|Bad Gateway|Service Unavailable/i, "服务暂时繁忙，请稍后重试。"],
  [/QuotaExceededError|STORAGE_QUOTA/i, "本机存储空间不足，请先清理不需要的记录或导出备份。"],
];

export function toUserFriendlyError(error: unknown, fallback = "操作未完成，请稍后重试。"): string {
  const raw = (error instanceof Error ? error.message : typeof error === "string" ? error : "").trim();
  if (!raw) return fallback;
  for (const [pattern, friendly] of TECHNICAL_PATTERN_MAP) {
    if (pattern.test(raw)) return friendly;
  }
  return raw
    .replace(/\u63a5\u53e3地址/g, "服务地址")
    .replace(/\u63a5\u53e3配置/g, "服务配置")
    .replace(/\u63a5\u53e3密钥/g, "访问密钥")
    .replace(/服务端|后端/g, "云端")
    .replace(/契约端点/g, "数据服务")
    .replace(/本地引擎/g, "离线排盘");
}
