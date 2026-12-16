/** Translate backend/runtime calculation failures into natural end-user Chinese without masking unimplemented techniques as network errors. */
export function techniqueCalculationErrorMessage(reason: unknown, kind: string, label?: string): string {
  const display = label || kind;
  const message =
    reason instanceof Error ? reason.message :
    typeof reason === "string" ? reason :
    reason && typeof reason === "object" && "message" in reason &&
      typeof (reason as { message?: unknown }).message === "string" ?
      (reason as { message: string }).message :
    reason && typeof reason === "object" && "error" in reason &&
      typeof (reason as { error?: unknown }).error === "string" ?
      (reason as { error: string }).error : "";
  const detail = message.trim();
  const errorName = reason instanceof Error ? reason.name : "";
  if (/not yet implemented|not yet ported|original algorithm and parameter parity are required/i.test(detail)) {
    return `「${display}」当前版本暂不支持计算；并非网络故障。`;
  }
  if (/unsupported (?:native )?technique|unknown chart kind/i.test(detail)) {
    return `「${display}」当前暂不支持排盘计算，请切换其他技法或稍后重试。`;
  }
  if (/failed to fetch|networkerror|load failed|fetch failed|econnrefused|etimedout|err_network|abort(?:ed|error)|timeout/i.test(detail) || errorName === "AbortError") {
    return `网络连接异常，暂时无法完成「${display}」排盘计算，请检查网络后重试。`;
  }
  if (
    /^(?:TypeError|SyntaxError|ReferenceError|RangeError|EvalError|URIError|DOMException)$/.test(errorName) ||
    /(?:type|syntax|reference|range|eval|uri)error|domexception|cannot read propert|is not a function|is not defined|unexpected token|json\.parse|internal server error|bad gateway|service unavailable|http\s*5\d\d|\n\s+at\s+/i.test(detail)
  ) {
    return `「${display}」排盘计算遇到异常，请稍后重试。`;
  }
  if (detail) return detail;
  return `「${display}」计算失败，服务未返回错误详情；请稍后重试。`;
}
