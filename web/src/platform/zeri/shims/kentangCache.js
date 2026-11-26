// [zeri shim] 原版 utils/kentangCache（三层缓存 + 在途去重）本仓未随包：取用即显式失败。
// 原版依赖本地 kentang 服务（参考工程 utils/kentangCache.js），本仓择日起盘走 Rust 引擎，
// 产品路径不触该网络件；保留同名导出只为参考链路 import 不炸，调用即抛「本版未提供」。
export async function cachedKentangFetch() {
  throw new Error("该功能本版未提供：kentang 三层缓存抓取（原版 utils/kentangCache.js 未随包）");
}
export async function prefetchKentang() {
  throw new Error("该功能本版未提供：kentang 预取去重（原版 utils/kentangCache.js 未随包）");
}
export function buildKentangCacheKey() {
  throw new Error("该功能本版未提供：kentang 缓存键拼装（原版 utils/kentangCache.js 未随包）");
}
export default { cachedKentangFetch, prefetchKentang, buildKentangCacheKey };
