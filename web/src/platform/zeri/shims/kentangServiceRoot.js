// [zeri shim] 原版 integrations/kentang/serviceRoot（本地 kentang 服务端点装配）本仓未随包：取用即显式失败。
export function buildKentangEndpoint() {
  throw new Error("该功能本版未提供：kentang 服务端点装配（原版 integrations/kentang/serviceRoot 未随包）");
}
export const KENTANG_SERVICE_CONFIG = {};
export default { buildKentangEndpoint, KENTANG_SERVICE_CONFIG };
