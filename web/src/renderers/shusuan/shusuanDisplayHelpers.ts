import { useEffect } from "react";
import { saveShusuanSnapshot } from "../../ai/original/shusuan/index";
import { saveShusuanBSnapshot } from "../../ai/original/shusuan/adapters-b";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { requestQuickAsk } from "../../ai/quickAskBridge";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";

const DAY_BOUNDARY_DEV_NOTE = /\s*[（(]请求未带日界设置[,，]?\s*按出厂缺省[）)]/g;

/**
 * Format display strings for ShuSuan inspector/stage without mutating underlying
 * Rust contract data or verbatim AI snapshots.
 */
export function formatShuSuanValue(value: unknown, label?: string): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "是" : "否";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "—";
  if (Array.isArray(value)) {
    const items = value
      .map((item) => formatShuSuanValue(item))
      .filter((item) => item !== "—" && item !== "");
    return items.length ? items.join("、") : "—";
  }
  const text = String(value).trim();
  if (!text) return "—";
  if (label === "日界口径" || DAY_BOUNDARY_DEV_NOTE.test(text)) {
    return text.replace(DAY_BOUNDARY_DEV_NOTE, "（默认口径）");
  }
  return text;
}

/** Deduplicate Chinese delimited tokens (e.g. "手艺、文业/科举、刑冲、手艺、科举"). */
export function dedupeShuSuanTokens(parts: Array<unknown>): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const formatted = formatShuSuanValue(part);
    if (formatted === "—") continue;
    for (const token of formatted.split(/[、，,]+/)) {
      const clean = token.trim();
      if (!clean || clean === "—") continue;
      if (seen.has(clean)) continue;
      // Avoid duplicating a shorter token already contained in an existing slash compound (e.g. "科举" after "文业/科举")
      if (out.some((existing) => existing.split("/").includes(clean))) continue;
      seen.add(clean);
      out.push(clean);
    }
  }
  return out.length ? out.join("、") : "—";
}

/**
 * Compute traditional East Asian nominal age (虚岁 = currentYear - birthYear + 1)
 * clamped into [1, 120] when a valid civil birth date is present.
 */
export function computeNominalAge(dateStr: string | undefined, referenceYear = new Date().getFullYear()): number | null {
  if (!dateStr) return null;
  const parsed = parseCivilInputDate(dateStr);
  if (!parsed || !Number.isInteger(parsed.year)) return null;
  const age = referenceYear - parsed.year + 1;
  if (age < 1 || age > 120) return null;
  return age;
}

/** Launch LingShu contextual modern interpretation for any specific classical verse or hexagram line. */
export function askShuSuanVerse(params: {
  schoolLabel: string;
  heading: string;
  code?: string | number | null;
  verse: string;
  extra?: string;
}) {
  const codePart = params.code !== null && params.code !== undefined && String(params.code).trim()
    ? `（条文号 ${String(params.code).trim()}）`
    : "";
  const extraPart = params.extra ? `\n补充信息：${params.extra}` : "";
  requestQuickAsk({
    origin: "workbench",
    prompt: `请用清晰现代语境为我解读「${params.schoolLabel}」中的「${params.heading}」${codePart}：\n原文：「${params.verse}」${extraPart}\n请说明其传统象义、在现实生活中的常见对应，以及温和务实的应对建议。`,
  });
}

export function asObjectList(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object" && !Array.isArray(item))
    : [];
}

export function useShusuanDirectSnapshot(
  kind: "beiji" | "fendjing" | "chunzi" | "nanji",
  snapshot: string,
): void {
  useEffect(() => {
    if (snapshot) saveShusuanSnapshot(kind, () => snapshot);
    else invalidateTechniqueSnapshot(kind);
  }, [kind, snapshot]);
}

export function useZhengchuanSnapshot(
  school: "tieban" | "shaozi" | "dading" | "liuqin" | "xinyi",
  snapshot: string,
  signature: string,
): void {
  useEffect(() => {
    if (snapshot) saveShusuanBSnapshot("zhengchuan", snapshot, { school, sourceSignature: signature });
    else invalidateTechniqueSnapshot("zhengchuan");
  }, [school, snapshot, signature]);
}
