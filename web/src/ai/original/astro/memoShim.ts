/**
 * 原版 `utils/memoBySignature.js` 的 `memoEnabled()` **最小等价 shim**（仅本目录内部使用）。
 *
 * 原版 `UranianDialStyle.js` 用 `memoEnabled()` 决定是否对显示设置做记忆化缓存；
 * 它只是性能开关，不参与任何文本生成。本仓移植件固定返回 `false`（不做记忆化 = 缓存关闭），
 * 行为等价于原版缓存未命中路径，输出字节一致。
 */

export function memoEnabled(): boolean {
  return false;
}
