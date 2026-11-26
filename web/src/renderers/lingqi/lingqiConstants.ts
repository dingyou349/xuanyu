import originalT2S from "./lingqiT2SOriginal.json";
import { buildLocalNongliLite } from "../../platform/zeri/baziLunarLocal.js";

type LingqiCalendar = { year?: string; monthInt?: number; dayInt?: number; leap?: boolean };

/** The cast-time display uses a spoken year. The calendar response carries its cyclical year. */
export function formatLingqiLunarDate(nongli: LingqiCalendar, params: Record<string, unknown>): string {
  if (!Number.isInteger(nongli.monthInt) || !Number.isInteger(nongli.dayInt)) return "";
  let year = nongli.year;
  try {
    const local = buildLocalNongliLite(params).bazi.nongli;
    if (local.monthNum === nongli.monthInt && local.dayNum === nongli.dayInt
      && local.leap === Boolean(nongli.leap) && local.yearGZByLunar === nongli.year) year = local.year;
  } catch {
    // Retain the native date in periods outside the local calendar's supported years.
  }
  return `${year ? `${year}年` : ""}${nongli.leap ? "闰" : ""}${nongli.monthInt}月${nongli.dayInt}日`;
}
export type LingQiTab = "overview" | "yaoci" | "annotations" | "keduan" | "yigui";
export interface GuaInfo {
  index: number; name: string; pattern: string; xiang: string; yaoci: string;
  yanzhu: string; hezhu: string; chenjie: string; liuzhu: string;
  keduan: string; duanshi: string; shiEx?: string; attr?: string; note?: string;
  shiLines?: string[]; shiExLines?: string[]; wuDayWarning?: boolean;
}
// The original Lingqi-specific simplified glyph map preserves specialist
// technical characters, including 乾 and 炁. It is not a modern paraphrase.
export function toSimplifiedLingqi(gua: GuaInfo): GuaInfo {
  const map = originalT2S as Record<string, string>;
  const convert = (value: string) => Array.from(value).map(char => map[char] || char).join("");
  return Object.fromEntries(
    Object.entries(gua).map(([key,value]) => [key,typeof value === "string" ? convert(value)
      : Array.isArray(value) ? value.map(item => typeof item === "string" ? convert(item) : item) : value]),
  ) as unknown as GuaInfo;
}

// Only accept readings supplied by the genuine Rust StarQue engine.
export function fromNativeLingqi(value: unknown): GuaInfo | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (v.source !== "Original StarQue Lingqi Jing public-domain 125-reading corpus" ||
      !Number.isInteger(v.index) || typeof v.name !== "string" ||
      typeof v.yaoci !== "string" || !Array.isArray(v.counts) ||
      v.counts.length !== 3) return null;
  return {
    index: v.index as number, name: v.name as string,
    pattern: String(v.pattern || ""), xiang: String(v.xiang || ""),
    yaoci: v.yaoci as string,
    yanzhu: String(v.yanzhu || ""), hezhu: String(v.hezhu || ""),
    chenjie: String(v.chenjie || ""), liuzhu: String(v.liuzhu || ""),
    keduan: String(v.keduan || ""), duanshi: String(v.duanshi || ""),
    shiEx: String(v.shiEx || ""), attr: String(v.attr || ""), note: String(v.note || ""),
    shiLines: Array.isArray(v.shiLines) && v.shiLines.every(line => typeof line === "string")
      ? v.shiLines as string[] : undefined,
    shiExLines: Array.isArray(v.shiExLines) && v.shiExLines.every(line => typeof line === "string")
      ? v.shiExLines as string[] : undefined,
    wuDayWarning: v.wuDayWarning === true,
  };
}
