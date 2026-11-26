/* [vendored-acg · 移动端 shim] 原版 utils/constants.js 的 ACG 用到的两个导出。
 * ResultKey 与原版逐字相同；ServerRoot 原版按 host 解析远端/本地根（依赖 conf 服务），
 * 移动端不解析任何根地址（无后端通道）→ 空串。移动端实现，不是原版逐字副本。
 */
export const ServerRoot = '';
export const ResultKey = 'Result';
