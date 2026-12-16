import type { SchoolFieldValue, SchoolValues } from "./fengshuiRemainderConfig";

export function asRemainderRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

export function asRemainderRecordArray(v: unknown): Array<Record<string, unknown>> {
  return Array.isArray(v) ? v.map(asRemainderRecord) : [];
}

/** 空对象/空数组/空白字符串 = 未录入。 */
export function isBlankJson(v: unknown): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === "string") return !v.trim();
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === "object") return Object.keys(v).length === 0;
  return false;
}

export function withUnjudged(result: unknown, patch: Record<string, unknown>): Record<string, unknown> {
  const rec = asRemainderRecord(result);
  const prevStatus = asRemainderRecord(rec.__inputStatus);
  return {
    ...rec,
    ...patch,
    __inputStatus: {
      ...prevStatus,
      unjudged: true,
      note: "未录入项相关的判读已标为暂缺，不构成吉凶结论。",
    },
  };
}

export const REMAINDER_STORAGE_KEY = "xuanyu.fengshui.remainder-school.v1";

export function initialRemainderValues(fields: Array<{ key: string; default: SchoolFieldValue }>): SchoolValues {
  const out: SchoolValues = {};
  for (const f of fields) out[f.key] = f.default;
  return out;
}

export function restoreRemainderState(schoolKeys: string[]): { school: string; values: Record<string, SchoolValues> } {
  const fallback = schoolKeys[0] ?? "qiankun";
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(REMAINDER_STORAGE_KEY) || "{}");
    const rec = asRemainderRecord(parsed);
    const school = typeof rec.school === "string" && schoolKeys.includes(rec.school) ? rec.school : fallback;
    const rawValues = asRemainderRecord(rec.values);
    const values: Record<string, SchoolValues> = {};
    for (const [k, v] of Object.entries(rawValues)) {
      if (v && typeof v === "object" && !Array.isArray(v)) {
        values[k] = v as SchoolValues;
      }
    }
    return { school, values };
  } catch {
    return { school: fallback, values: {} };
  }
}
