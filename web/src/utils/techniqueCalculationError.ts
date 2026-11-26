/** Do not disguise Rust's unimplemented-technique errors as network failures. */
export function techniqueCalculationErrorMessage(reason: unknown, kind: string, label?: string): string {
  const display = label || kind;
  const message =
    reason instanceof Error ? reason.message :
    typeof reason === "string" ? reason :
    reason && typeof reason === "object" && "message" in reason &&
      typeof (reason as {message?: unknown}).message === "string" ?
      (reason as {message:string}).message :
    reason && typeof reason === "object" && "error" in reason &&
      typeof (reason as {error?: unknown}).error === "string" ?
      (reason as {error:string}).error : "";
  const detail = message.trim();
  if (/not yet implemented|not yet ported|original algorithm and parameter parity are required/i.test(detail)) {
    return `「${display}」当前版本暂不支持计算；并非网络故障。`;
  }
  if (/unsupported (?:native )?technique|unknown chart kind/i.test(detail)) {
    return `「${display}」暂不支持计算：${detail}`;
  }
  if (detail) return detail;
  return `「${display}」计算失败，服务未返回错误详情；请稍后重试。`;
}