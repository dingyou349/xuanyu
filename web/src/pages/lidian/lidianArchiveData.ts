import { SAGE_CASES } from "../../profile/sageCaseData";

export interface LidianStoryPick {
  id: number;
  title: string;
  dynasty: string;
  summary: string;
  sourceLabel: string;
  originalQuote: string;
  translation: string;
  interpretation: string;
}

export interface LidianTechniquePick {
  id: number;
  name: string;
  category: string;
  oneLiner: string;
  excerpt: string;
}

export interface LidianCelestialPick {
  id: number;
  name: string;
  altNames: string;
  oneLiner: string;
  excerpt: string;
}

export interface LidianArchiveStats {
  xuanxueEvents: number;
  celestialEvents: number;
  figuresTotal: number;
  storiesCount: number;
  historiesCount: number;
  sageCasesCount: number;
  astrodataTotalCount: number;
}

export interface RawFallbackCore {
  summary?: {
    counts?: {
      xuanxue_events?: number;
      celestial_events?: number;
      figures_total?: number;
      stories_count?: number;
      histories_count?: number;
    };
  };
  stories?: Array<{
    id: number;
    title: string;
    dynasty?: string;
    summary?: string;
    body_md?: string;
    sources?: Array<{ citation_label?: string }>;
  }>;
  techniques?: Array<{
    id: number;
    name: string;
    category?: string;
    one_liner?: string;
    body_md?: string;
  }>;
  celestial_terms?: Array<{
    id: number;
    name: string;
    alt_names?: string;
    one_liner?: string;
    body_md?: string;
  }>;
}

const ASTRODATA_TOTAL_COUNT = 59199;

const PLACEHOLDER_CORE_COUNTS = {
  xuanxueEvents: 7921,
  celestialEvents: 27196,
  figuresTotal: 3469,
  storiesCount: 50,
  historiesCount: 177,
} as const;

let coreData: RawFallbackCore | null = null;
let coreDataPromise: Promise<RawFallbackCore> | null = null;
let cachedStories: LidianStoryPick[] | null = null;
let cachedTechniques: LidianTechniquePick[] | null = null;
let cachedCelestials: LidianCelestialPick[] | null = null;

/** 懒加载 150KB 历典/玄史典藏基础数据，避免阻塞 `#lidian` 首屏包与主线程。 */
export function loadLidianCoreData(): Promise<RawFallbackCore> {
  if (coreData) return Promise.resolve(coreData);
  if (!coreDataPromise) {
    coreDataPromise = import("../../assets/xuanshi/fallback_core.json").then((mod) => {
      coreData = ((mod as { default?: RawFallbackCore }).default ?? mod) as RawFallbackCore;
      cachedStories = null;
      cachedTechniques = null;
      cachedCelestials = null;
      return coreData;
    });
  }
  return coreDataPromise;
}

function stripMdFormatting(text: string): string {
  return text
    .replace(/^#{1,6}\s+.*$/gm, "")
    .replace(/^>\s*/gm, "")
    .replace(/^[-*]\s+/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\r?\n{2,}/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** 按自然句末标点截断摘要，避免出现「……这种「跨……」式的半句/半引号拦腰砍断。 */
export function excerptBySentence(text: string, maxChars: number): { preview: string; truncated: boolean } {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxChars) return { preview: cleaned, truncated: false };
  const slice = cleaned.slice(0, maxChars);
  const stops = ["。", "！", "？", "」", "”", "；"];
  let cut = -1;
  for (const mark of stops) {
    const idx = slice.lastIndexOf(mark);
    if (idx >= Math.floor(maxChars * 0.45) && idx > cut) {
      cut = idx;
    }
  }
  if (cut >= 0) {
    const result = slice.slice(0, cut + 1).trim();
    return { preview: result, truncated: result.length < cleaned.length };
  }
  const fallbackComma = Math.max(slice.lastIndexOf("，"), slice.lastIndexOf("、"));
  if (fallbackComma >= Math.floor(maxChars * 0.55)) {
    return { preview: `${slice.slice(0, fallbackComma).trim()}……`, truncated: true };
  }
  return { preview: `${slice.replace(/[「『“（(\[—·]+$/, "").trim()}……`, truncated: true };
}

function parseStoryBody(bodyMd: string): { originalQuote: string; translation: string; interpretation: string } {
  const section = (heading: string) => {
    const regex = new RegExp(`##\\s*${heading}\\s*\\n([\\s\\S]*?)(?=\\n##\\s|$)`);
    const match = regex.exec(bodyMd);
    return match ? stripMdFormatting(match[1]) : "";
  };
  return {
    originalQuote: section("原文"),
    translation: section("白话译文"),
    interpretation: section("解读"),
  };
}

export function getLidianArchiveStats(): LidianArchiveStats {
  const counts = coreData?.summary?.counts;
  return {
    xuanxueEvents: counts?.xuanxue_events ?? PLACEHOLDER_CORE_COUNTS.xuanxueEvents,
    celestialEvents: counts?.celestial_events ?? PLACEHOLDER_CORE_COUNTS.celestialEvents,
    figuresTotal: counts?.figures_total ?? PLACEHOLDER_CORE_COUNTS.figuresTotal,
    storiesCount: counts?.stories_count ?? (coreData?.stories?.length ?? PLACEHOLDER_CORE_COUNTS.storiesCount),
    historiesCount: counts?.histories_count ?? PLACEHOLDER_CORE_COUNTS.historiesCount,
    sageCasesCount: SAGE_CASES.length,
    astrodataTotalCount: ASTRODATA_TOTAL_COUNT,
  };
}

export function getLidianStories(): LidianStoryPick[] {
  if (cachedStories) return cachedStories;
  if (!coreData) return [];
  cachedStories = (coreData.stories ?? []).map((item) => {
    const parsed = parseStoryBody(item.body_md || "");
    const sourceLabel = item.sources?.[0]?.citation_label || "";
    return {
      id: item.id,
      title: item.title,
      dynasty: item.dynasty || "古史",
      summary: item.summary || "",
      sourceLabel,
      originalQuote: parsed.originalQuote,
      translation: parsed.translation,
      interpretation: parsed.interpretation,
    };
  });
  return cachedStories;
}

export function getLidianTechniques(): LidianTechniquePick[] {
  if (cachedTechniques) return cachedTechniques;
  if (!coreData) return [];
  cachedTechniques = (coreData.techniques ?? []).map((item) => ({
    id: item.id,
    name: item.name,
    category: item.category || "传统术数",
    oneLiner: item.one_liner || "",
    excerpt: stripMdFormatting(item.body_md || ""),
  }));
  return cachedTechniques;
}

export function getLidianCelestials(): LidianCelestialPick[] {
  if (cachedCelestials) return cachedCelestials;
  if (!coreData) return [];
  cachedCelestials = (coreData.celestial_terms ?? []).map((item) => ({
    id: item.id,
    name: item.name,
    altNames: item.alt_names || "",
    oneLiner: item.one_liner || "",
    excerpt: stripMdFormatting(item.body_md || ""),
  }));
  return cachedCelestials;
}
