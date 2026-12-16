/**
 * 渲染层降级文案的唯一出口。
 *
 * 将三类语义固定下来，新代码一律经此产出面向用户的清晰文案：
 *   (b) notProvided(capability)  本版确实没有的能力 → 「当前版本暂不支持：<能力>」
 *   (c) notFetched(detail)       缺少输入、未点击推算或暂未生成 → 「暂无数据：<缺什么>」
 *   (a) fetchFailed(reason)      请求或计算失败 → 「计算暂未完成：<人话摘要>」
 */

/** 三类降级语义的稳定标签；实现与测试均以此为准。 */
const DEGRADE_LABELS = {
  notFetched: "暂无数据",
  notProvided: "当前版本暂不支持",
  fetchFailed: "计算暂未完成",
} as const;

const SERVICE_UNAVAILABLE_SUMMARY = "当前服务响应较慢或暂未就绪，请稍后重试";

/** 把任意 thrown 值提取成技术原因单行文本，供日志或诊断辅助使用。 */
export function technicalReasonText(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

const TECHNICAL_FAILURE_RE =
  /failed to fetch|networkerror|load failed|fetch failed|econnrefused|etimedout|enotfound|econnreset|socket hang up|abort|timeout|timed out|http\s*5\d\d|status\s*5\d\d|\b502\b|\b503\b|\b504\b|bad gateway|service unavailable|gateway|wasm abi|xuanyu_alloc|空指针|nul\s*结尾|syntaxerror|unexpected token|不可达|未就绪|未启动|连接失败|无法连接|请求超时/i;

function isRawJsonLike(text: string): boolean {
  return /^\s*[\[{][\s\S]*[\]}]\s*$/.test(text);
}

function cleanTechnicalPrefix(text: string): string {
  return text
    .replace(/^\[[^\]]+\]\s*/g, "")
    .replace(/（[^）]*\bHTTP\s*\d{3}[^）]*）/gi, "")
    .replace(/\(\s*HTTP\s*\d{3}\s*\)/gi, "")
    .replace(/\bResultCode\s*=\s*-?\d+\b[：:]?\s*/gi, "")
    .trim();
}

function humanizeFailureReason(reason: unknown): string {
  const raw = technicalReasonText(reason).trim();
  if (!raw || raw === "null" || raw === "undefined" || isRawJsonLike(raw)) {
    return SERVICE_UNAVAILABLE_SUMMARY;
  }
  const firstLine = raw.split(/\r?\n/)[0]?.trim() ?? "";
  if (!firstLine || isRawJsonLike(firstLine)) {
    return SERVICE_UNAVAILABLE_SUMMARY;
  }

  // 保留中文调用方拼接的领域前缀（如「骰子盘：...」「天象盘——...」），同时把底层报错转为人话
  const prefixMatch = /^([\u4e00-\u9fa5A-Za-z0-9·／/（）()\s]{1,20}?)(——|[：:])([\s\S]+)$/.exec(firstLine);
  if (prefixMatch) {
    const [, prefix, sep, tail] = prefixMatch;
    const cleanedTail = cleanTechnicalPrefix(tail);
    if (!cleanedTail || isRawJsonLike(cleanedTail) || TECHNICAL_FAILURE_RE.test(tail)) {
      return `${prefix.trim()}${sep}${SERVICE_UNAVAILABLE_SUMMARY}`;
    }
    return `${prefix.trim()}${sep}${cleanedTail}`;
  }

  const cleaned = cleanTechnicalPrefix(firstLine);
  if (!cleaned || isRawJsonLike(cleaned) || TECHNICAL_FAILURE_RE.test(firstLine)) {
    return SERVICE_UNAVAILABLE_SUMMARY;
  }
  return cleaned;
}

/** 「暂无数据：<缺什么>」——缺输入 / 未推算 / 暂未生成结果。detail 必填。 */
export function notFetched(detail: string): string {
  return `${DEGRADE_LABELS.notFetched}：${detail}`;
}

/** 「当前版本暂不支持：<能力>」——当前版本边界，非服务故障。 */
export function notProvided(capability: string): string {
  return `${DEGRADE_LABELS.notProvided}：${capability}`;
}

/** 「计算暂未完成：<清晰原因>」——请求或计算失败，屏蔽底层堆栈/裸 JSON/HTTP 码。 */
export function fetchFailed(reason: unknown): string {
  return `${DEGRADE_LABELS.fetchFailed}：${humanizeFailureReason(reason)}`;
}
