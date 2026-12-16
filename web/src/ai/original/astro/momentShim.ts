/**
 * 原版 `moment` 在本目录移植件里的**最小等价 shim**（非逐字副本，仅本目录内部使用）。
 *
 * 原版 `components/germany/AstroMidpoint.js` 只在 `buildRectifySection` 里用到 moment 的 3 个能力：
 *   `moment(str, 'YYYY/MM/DD HH:mm:ss')` / `.isValid()` / `.valueOf()` / `.format('YYYY-MM-DD')`。
 * 本仓不引第三方 date 库，这里用 `Date` 实现等价行为（解析失败 → isValid()===false，与原版一致）。
 *
 * 支持格式：`YYYY-MM-DD HH:mm(:ss)`、`YYYY/MM/DD HH:mm(:ss)`、`YYYY-MM-DD`、`YYYY/MM/DD`、
 * 以及 Date 可解析的通用字符串（如 ISO）。时区按本地时间解释（原版 moment 默认同样按本地时区）。
 */

function parseDate(input: unknown, fmt?: string | string[]): Date | null {
  if (input instanceof Date) return Number.isFinite(input.getTime()) ? input : null;
  if (typeof input === "number") {
    const d = new Date(input);
    return Number.isFinite(d.getTime()) ? d : null;
  }
  const text = `${input ?? ""}`.trim();
  if (!text) return null;
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(text);
  if (m) {
    const [, y, mo, d, hh, mi, ss] = m;
    const date = new Date(
      Number(y),
      Number(mo) - 1,
      Number(d),
      Number(hh ?? 0),
      Number(mi ?? 0),
      Number(ss ?? 0),
    );
    if (!Number.isFinite(date.getTime())) return null;
    // 与原版一致：非法月/日（如 13 月）判无效，不做 Date 的自动进位
    if (date.getMonth() !== Number(mo) - 1 || date.getDate() !== Number(d)) return null;
    return date;
  }
  const fallback = new Date(text);
  void fmt;
  return Number.isFinite(fallback.getTime()) ? fallback : null;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export interface MomentLike {
  isValid(): boolean;
  valueOf(): number;
  clone(): MomentLike;
  add(amount: number, unit: string): MomentLike;
  diff(other: unknown, unit?: string, asFloat?: boolean): number;
  format(pattern?: string): string;
  toDate(): Date | null;
}

export default function moment(input?: unknown, fmt?: string | string[]): MomentLike {
  const date = input === undefined ? new Date() : parseDate(input, fmt);
  const api: MomentLike = {
    isValid(): boolean {
      return !!date;
    },
    valueOf(): number {
      return date ? date.getTime() : NaN;
    },
    clone() {
      return moment(date ? date.getTime() : undefined, fmt);
    },
    /** 原版在本目录只用到 add(n,'days')；其它单位按日历字段近似（仅用于日期文案，不参与天文量）。 */
    add(amount: number, unit: string) {
      if (!date) return api;
      const n = Number(amount);
      const next = new Date(date.getTime());
      if (unit === "days" || unit === "day") next.setDate(next.getDate() + n);
      else if (unit === "months" || unit === "month") next.setMonth(next.getMonth() + n);
      else if (unit === "years" || unit === "year") next.setFullYear(next.getFullYear() + n);
      else next.setTime(next.getTime() + n);
      return moment(next.getTime(), fmt);
    },
    /** 原版用 diff(other,'years',true)：按 365.2422 天/年折算（moment 用 365/366 混合口径，此前已登记为 shim 差异）。 */
    diff(other: unknown, unit = "days", asFloat = false): number {
      if (!date) return NaN;
      const otherObj = other && typeof other === "object" ? (other as { valueOf?: () => unknown }) : null;
      const otherMs = otherObj && typeof otherObj.valueOf === "function" ? Number(otherObj.valueOf()) : Number(other);
      if (!Number.isFinite(otherMs)) return NaN;
      const ms = date.getTime() - otherMs;
      let value: number;
      if (unit === "years" || unit === "year") value = ms / (86400000 * 365.2422);
      else if (unit === "months" || unit === "month") value = ms / (86400000 * 30.436875);
      else if (unit === "hours" || unit === "hour") value = ms / 3600000;
      else value = ms / 86400000;
      return asFloat ? value : Math.trunc(value);
    },
    format(pattern = "YYYY-MM-DD"): string {
      if (!date) return "";
      const yyyy = String(date.getFullYear()).padStart(4, "0");
      const mm = pad2(date.getMonth() + 1);
      const dd = pad2(date.getDate());
      const HH = pad2(date.getHours());
      const MM = pad2(date.getMinutes());
      const SS = pad2(date.getSeconds());
      return `${pattern}`.replace(/YYYY/g, yyyy).replace(/MM/g, mm).replace(/DD/g, dd)
        .replace(/HH/g, HH).replace(/mm/g, MM).replace(/ss/g, SS);
    },
    toDate(): Date | null {
      return date ? new Date(date.getTime()) : null;
    },
  };
  return api;
}

