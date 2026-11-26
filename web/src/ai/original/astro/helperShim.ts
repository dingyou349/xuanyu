/**
 * 原版 `utils/helper.js` 中 `randomStr` 的**最小等价 shim**（仅本目录内部使用）。
 *
 * 原版 `utils/primaryDirectionSync.js` 只在一个地方用到它：
 *   `const nextChartId = chartId === undefined ? randomStr(8) : chartId;`（给合并后的主限盘一个短随机 chartId）。
 * 该 id 不参与任何快照文本，仅用于 React 侧 key/缓存，实现细节无关，故此处用等价随机串实现。
 *
 * 原版来源：astrostudyui/src/utils/helper.js `randomStr`（非逐字副本）。
 */

export function randomStr(length = 8): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < Math.max(1, Number(length) || 8); i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}
