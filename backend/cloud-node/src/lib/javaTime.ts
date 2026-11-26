// Java 时间/数字文本口径（wire 兼容所必需）。
import { createHash } from "node:crypto";

/** Java Instant.toString()（ISO_INSTANT）：整秒不带小数，否则固定 3 位毫秒。 */
export function javaInstant(date: Date): string {
  const iso = date.toISOString();
  const millis = date.getUTCMilliseconds();
  if (millis === 0) return iso.replace(".000Z", "Z");
  return iso;
}

export function javaInstantFromMs(ms: number): string { return javaInstant(new Date(ms)); }

const INSTANT_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(?:Z|([+-])(\d{2}):(\d{2}))$/;

/** 解析带时区和最多九位小数的计算时间，返回 UTC 毫秒。 */
export function parseJavaInstant(text: string): number | null {
  const matched = INSTANT_PATTERN.exec(text);
  if (matched === null) return null;
  const year = Number(matched[1]);
  const month = Number(matched[2]);
  const day = Number(matched[3]);
  const hour = Number(matched[4]);
  const minute = Number(matched[5]);
  const second = Number(matched[6]);
  const offsetHours = Number(matched[9] ?? 0);
  const offsetMinutes = Number(matched[10] ?? 0);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;
  if (offsetHours > 23 || offsetMinutes > 59) return null;
  const millis = matched[7] === undefined ? 0 : Number((matched[7] + "000").slice(0, 3));
  const ms = Date.UTC(year, month - 1, day, hour, minute, second, millis);
  const verify = new Date(ms);
  if (verify.getUTCFullYear() !== year || verify.getUTCMonth() !== month - 1 || verify.getUTCDate() !== day) return null;
  const offsetMs = (offsetHours * 60 + offsetMinutes) * 60_000;
  return matched[8] === "-" ? ms + offsetMs : ms - offsetMs;
}

/** Java BigDecimal#stripTrailingZeros().toString()：1.0 → 1、100 → 1E+2、0.5 → 0.5。 */
export function decimalCanonicalText(raw: string): string {
  const matched = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(raw);
  if (matched === null) return raw;
  const sign = matched[1] === "-" ? "-" : "";
  const intPart = matched[2] as string;
  const fracPart = matched[3] ?? "";
  const exponent = matched[4] === undefined ? 0 : Number(matched[4]);
  let digits = intPart + fracPart;
  let scale = fracPart.length - exponent;
  while (digits.length > 1 && digits.startsWith("0")) digits = digits.slice(1);
  if (/^0+$/.test(digits)) return "0";
  while (digits.endsWith("0")) {
    digits = digits.slice(0, -1);
    scale -= 1;
  }
  const precision = digits.length;
  const adjusted = precision - scale - 1;
  if (scale >= 0 && adjusted >= -6) {
    if (scale === 0) return sign + digits;
    if (precision > scale) return sign + digits.slice(0, precision - scale) + "." + digits.slice(precision - scale);
    return sign + "0." + "0".repeat(scale - precision) + digits;
  }
  const mantissa = precision === 1 ? digits : digits[0] + "." + digits.slice(1);
  const power = adjusted < 0 ? "E" + adjusted : "E+" + adjusted;
  return sign + mantissa + power;
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}
