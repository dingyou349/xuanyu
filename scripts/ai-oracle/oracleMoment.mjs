// oracle 侧 moment 最小等价实现（与 web/src/ai/original/astro/momentShim.ts 逐行同构，ESM 版）。
function parseDate(input, fmt) {
  if (input instanceof Date) return Number.isFinite(input.getTime()) ? input : null;
  if (typeof input === "number") { const d = new Date(input); return Number.isFinite(d.getTime()) ? d : null; }
  const text = `${input ?? ""}`.trim();
  if (!text) return null;
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(text);
  if (m) {
    const [, y, mo, d, hh, mi, ss] = m;
    const date = new Date(Number(y), Number(mo) - 1, Number(d), Number(hh ?? 0), Number(mi ?? 0), Number(ss ?? 0));
    if (!Number.isFinite(date.getTime())) return null;
    if (date.getMonth() !== Number(mo) - 1 || date.getDate() !== Number(d)) return null;
    return date;
  }
  const fallback = new Date(text); void fmt;
  return Number.isFinite(fallback.getTime()) ? fallback : null;
}
function pad2(n) { return String(n).padStart(2, "0"); }
export default function moment(input, fmt) {
  const date = input === undefined ? new Date() : parseDate(input, fmt);
  const api = {
    isValid() { return !!date; },
    valueOf() { return date ? date.getTime() : NaN; },
    clone() { return moment(date ? date.getTime() : undefined, fmt); },
    add(amount, unit) {
      if (!date) return api;
      const n = Number(amount); const next = new Date(date.getTime());
      if (unit === "days" || unit === "day") next.setDate(next.getDate() + n);
      else if (unit === "months" || unit === "month") next.setMonth(next.getMonth() + n);
      else if (unit === "years" || unit === "year") next.setFullYear(next.getFullYear() + n);
      else next.setTime(next.getTime() + n);
      return moment(next.getTime(), fmt);
    },
    diff(other, unit = "days", asFloat = false) {
      if (!date) return NaN;
      const otherMs = other && typeof other.valueOf === "function" ? other.valueOf() : Number(other);
      if (!Number.isFinite(otherMs)) return NaN;
      const ms = date.getTime() - otherMs;
      let value;
      if (unit === "years" || unit === "year") value = ms / (86400000 * 365.2422);
      else if (unit === "months" || unit === "month") value = ms / (86400000 * 30.436875);
      else if (unit === "hours" || unit === "hour") value = ms / 3600000;
      else value = ms / 86400000;
      return asFloat ? value : Math.trunc(value);
    },
    format(pattern = "YYYY-MM-DD") {
      if (!date) return "";
      const yyyy = String(date.getFullYear()).padStart(4, "0");
      const mm = pad2(date.getMonth() + 1); const dd = pad2(date.getDate());
      const HH = pad2(date.getHours()); const MM = pad2(date.getMinutes()); const SS = pad2(date.getSeconds());
      return `${pattern}`.replace(/YYYY/g, yyyy).replace(/MM/g, mm).replace(/DD/g, dd).replace(/HH/g, HH).replace(/mm/g, MM).replace(/ss/g, SS);
    },
    toDate() { return date ? new Date(date.getTime()) : null; },
  };
  return api;
}
