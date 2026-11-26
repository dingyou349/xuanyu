/**
 * 原版 `utils/perfFlags.js` 的**最小等价实现**（仅本目录内部使用）。
 *
 * 原版 `lazySnapshotBuildEnabled()` 是「惰性构建快照」的 kill-switch：默认 **false**
 * （即保持同步构建），只在用户/环境显式打开时才延后构建。
 * 本仓快照构建发生在面板拿到真实结果之后（一次），不需要惰性槽，因此固定返回 false，
 * 使逐字移植的 `saveAstroAISnapshotLazy` 走「退化为同步构建」分支（与原版默认行为一致）。
 *
 * 原版来源：astrostudyui/src/utils/perfFlags.js（359 行，仅此一函数被 astroAiSnapshot 使用）。
 */

export function lazySnapshotBuildEnabled(): boolean {
  return false;
}
