/**
 * Java Instant.toString() 的等价实现（B8-3c）。
 *
 * 为什么需要：Java 的 wire 时间字段一律由 Instant.toString() 序列化
 * （Jackson 的 JavaTimeModule / 手写的 Instant.toString()），它输出 ISO-8601 的
 * **松紧可变小数位**：秒的小数部分只在非零时出现，且位数按精度的「最简」形式取
 * 0 / 3 / 6 / 9 位。JS 的 Date.prototype.toISOString() 永远输出固定 3 位毫秒
 * （"....123Z"，整秒时是 "....000Z"），因此整毫秒以下与整秒两个方向都对不上：
 *
 *   Java: Instant.ofEpochMilli(1761206400000L)            → 2025-10-23T08:00:00Z
 *   Node: new Date(1761206400000).toISOString()           → 2025-10-23T08:00:00.000Z
 *   Java: Instant.ofEpochSecond(1761206400L, 123456000L)  → 2025-10-23T08:00:00.123456Z
 *   Node: 无原生等价（Date 精度只到毫秒）
 *
 * 真值来源：JDK 实测（jbr javac 25.0.3 编译后运行）：
 *   ofEpochMilli(1761206400123)            = 2025-10-23T08:00:00.123Z
 *   ofEpochSecond(1761206400,123456000)    = 2025-10-23T08:00:00.123456Z
 *   ofEpochSecond(1761206400,123456789)    = 2025-10-23T08:00:00.123456789Z
 *   ofEpochSecond(1761206400,1)            = 2025-10-23T08:00:00.000000001Z
 *   ofEpochSecond(1761206400,120000000)    = 2025-10-23T08:00:00.120Z
 *   ofEpochMilli(-1)                       = 1969-12-31T23:59:59.999Z
 *
 * 精度说明：JS Date 只能到毫秒，所以「微秒/纳秒」只可能来自显式的
 * formatInstantLikeJavaFromNanos(epochSecond, nanoOfSecond)（B8-4 接 PG timestamptz 时
 * 从 row 的微秒精度转出来）；PG timestamptz 存的是微秒（6 位），Java 侧 Instant 拿到的
 * 通常也是微秒粒度，故实际出现 9 位小数只在纳秒来源（如本地时钟）时。
 *
 * 未覆盖（刻意）：年份 < 1000 或负年份的 ISO 变体（Java 会补足 4 位、负数用 "-0001"），
 * 以及非 UTC 时区（Instant 永远是 UTC，这里也只产出 "Z" 结尾）。
 */

/** 到秒的 ISO 前缀（不含小数与时区后缀），例如 "2025-10-23T08:00:00"。 */
function isoPrefixAtSecond(epochSecond: number): string {
  // Date 的 ISO 永远是 UTC 且形如 YYYY-MM-DDTHH:mm:ss.sssZ
  return new Date(epochSecond * 1000).toISOString().slice(0, 19);
}

/**
 * 秒的小数部分，按 Java DateTimeFormatter.ISO_INSTANT 的规则取位数：
 * 0 → 省略；整毫秒 → 3 位；整微秒 → 6 位；否则 → 9 位。
 */
export function fractionOfSecond(nanoOfSecond: number): string {
  const nano = ((Math.trunc(nanoOfSecond) % 1_000_000_000) + 1_000_000_000) % 1_000_000_000;
  if (nano === 0) return "";
  if (nano % 1_000_000 === 0) return "." + String(nano / 1_000_000).padStart(3, "0");
  if (nano % 1_000 === 0) return "." + String(nano / 1_000).padStart(6, "0");
  return "." + String(nano).padStart(9, "0");
}

/**
 * 等价于 Java 的 Instant.ofEpochSecond(epochSecond, nanoOfSecond).toString()。
 * 纳秒溢出/负数按 Math.floorDiv/floorMod 口径进位（与 Instant.ofEpochSecond 一致）。
 */
export function formatInstantLikeJavaFromNanos(epochSecond: number, nanoOfSecond: number): string {
  const seconds = Math.trunc(epochSecond) + Math.floor(Math.trunc(nanoOfSecond) / 1_000_000_000);
  return isoPrefixAtSecond(seconds) + fractionOfSecond(nanoOfSecond) + "Z";
}

/** 等价于 Java 的 Instant.ofEpochMilli(date.getTime()).toString()（Date 精度只到毫秒）。 */
export function formatInstantLikeJava(date: Date): string {
  const ms = date.getTime();
  if (!Number.isFinite(ms)) throw new Error("[cloud-node] 非法时间：Date.getTime() 不是有限数");
  // 负毫秒同样要向下取整到秒：-1ms → (1969-12-31T23:59:59, 999ms)
  const epochSecond = Math.floor(ms / 1000);
  const nanoOfSecond = (((ms % 1000) + 1000) % 1000) * 1_000_000;
  return formatInstantLikeJavaFromNanos(epochSecond, nanoOfSecond);
}
