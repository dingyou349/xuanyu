/* [vendored-acg · 移动端 shim] 原版 utils/timezone.js 的 dstAwareZoneAt（按经纬+日期推断含夏令时的 UTC 偏移）。
 * 原版依赖 tz-lookup 时区库，移动端未随包 → 本 shim **不推断**，恒返回 null。
 * 语义与「推断失败」一致（原版调用方 resolveRelZone 在拿不到 offset 时回退宿主的时区），
 * 不伪造任何偏移量。移动端实现，不是原版逐字副本。
 */
export function dstAwareZoneAt(_lat, _lon, _dateStr) {
	return null;
}
