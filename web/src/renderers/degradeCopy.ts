/**
 * 渲染层降级文案的唯一出口（E4a 第二批，2026-10-23）。
 *
 * 背景：全库「未取数」曾达 1198 处，其中相当一部分把「调用失败」也写成「未取数」，
 * 用户无法区分「本版没有这个能力」「缺输入」「请求失败」三种完全不同的状态。
 * 本模块把三类语义固定下来，新代码一律经此产出文案：
 *
 *   (b) notProvided(capability)  端点/能力本版确实没有 → 「该功能本版未提供：<能力>」
 *   (c) notFetched(detail)       端点在、本次没有数据（缺输入 / 未点实算 / 后端返回空）
 *                                → 「未取数：<缺什么>」，detail 必须写清缺什么，禁止只写「未取数」
 *   (a) fetchFailed(reason)      请求发出去了但失败 → 「取数失败：<后端/网络原始错误>」
 *
 * 判定口径（写文档/测试时同样适用）：
 *   · 变量是 catch 到的错误 / Promise reject 原因 / RPC 返回的 error 字段 → fetchFailed
 *   · 变量是「缺 dateStr / 缺经纬度 / 缺 chart 字段 / 尚未点击实算」的说明 → notFetched
 *   · 端点在本仓不存在且没有任何替代实现 → notProvided
 *
 * 反例（历史）：已移除的媒体面板曾把 describeError(error) 的结果直接拼成「未取数：<错误>」，
 * 把网络失败说成没数据；web/src/renderers/dice/DicePanel.tsx 曾把同一句话写成
 * 「未取数：/predict/dice 取数失败——<错误>」，两个前缀互相打架。
 */

/** 三类降级语义的稳定标签；grep 实现与测试都以这三个字面量为准。 */
export const DEGRADE_LABELS = {
  notFetched: "未取数",
  notProvided: "该功能本版未提供",
  fetchFailed: "取数失败",
} as const;

/** 把任意 thrown 值压成一行可读原因（保留后端原文，便于用户/日志定位）。 */
export function reasonText(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

/** 「未取数：<缺什么>」——缺输入 / 未实算 / 后端返回空。detail 必填。 */
export function notFetched(detail: string): string {
  return `${DEGRADE_LABELS.notFetched}：${detail}`;
}

/** 「该功能本版未提供：<能力>」——端点或引擎在本仓不存在，属产品边界而非故障。 */
export function notProvided(capability: string): string {
  return `${DEGRADE_LABELS.notProvided}：${capability}`;
}

/** 「取数失败：<真实错误>」——请求失败，必须保留原始错误文本。 */
export function fetchFailed(reason: unknown): string {
  return `${DEGRADE_LABELS.fetchFailed}：${reasonText(reason)}`;
}
