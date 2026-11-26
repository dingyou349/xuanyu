/**
 * 原版 `utils/deferredStorage.js` 的**最小等价实现**（非逐字副本，仅本目录内部使用）。
 *
 * 背景：原版把大快照的 localStorage 写入延迟到空闲时段（`scheduleStorageWrite`）。
 * 本仓快照持久化已统一走 `web/src/ai/techniqueSnapshots.ts`（`saveTechniqueSnapshot`
 * 自己负责内存 + localStorage），因此这里只需提供同签名函数，让逐字移植的
 * `astroAiSnapshot.ts` 中的 `saveAstroAISnapshot` 分支仍可编译/运行：
 * 语义 = **立即写入**（不延迟），异常静默（与原版一致：写失败不影响内存快照）。
 *
 * 原版来源：astrostudyui/src/utils/deferredStorage.js（79 行，未逐字移植）。
 */

export function scheduleStorageWrite(
  key: string,
  valueFactory: () => string | unknown,
  _snapshot?: unknown,
): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    const value = valueFactory();
    window.localStorage.setItem(key, typeof value === "string" ? value : `${value ?? ""}`);
  } catch {
    /* 配额/隐私模式：内存快照仍然有效，静默 */
  }
}

export function peekPendingStorageValue(_key: string): undefined {
  return undefined;
}

export function flushStorageWrites(): void {
  /* 立即写入模式无排队项 */
}
