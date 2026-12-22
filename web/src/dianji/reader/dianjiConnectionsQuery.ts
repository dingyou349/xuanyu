import { searchDianji } from "../dianjiClient";
import type { DianjiEntityHit } from "../dianjiEntities";
import type { DianjiSearchHit } from "../dianjiTypes";

const DOMAIN_TERMS: readonly string[] = [
  "伤官见官", "伤官配印", "食神制杀", "官杀混杂", "财官双美", "杀印相生",
  "伤官", "七杀", "正官", "偏财", "正财", "食神", "比肩", "劫财", "正印", "偏印", "枭神",
  "调候", "用神", "喜神", "忌神", "格局", "建禄", "月刃", "羊刃", "空亡", "驿马", "桃花",
  "紫微", "天府", "太阳", "太阴", "武曲", "天同", "廉贞", "天机", "贪狼", "巨门", "天相", "天梁", "七杀", "破军",
  "化禄", "化权", "化科", "化忌", "命宫", "官禄", "财帛", "夫妻", "迁移", "疾厄", "福德", "田宅",
  "奇门", "值符", "值使", "开门", "休门", "生门", "伤门", "杜门", "景门", "死门", "惊门",
  "世应", "动爻", "用神", "忌神", "原神", "仇神", "六合", "六冲", "三合", "三刑",
  "七政", "四余", "罗睺", "计都", "紫炁", "月孛", "二十八宿", "黄道", "上升", "中天",
  "太岁", "大运", "流年", "小限", "纳音", "长生", "帝旺", "墓库", "禄存", "天马",
];

export interface CrossBookConnectionHit {
  bookId: string;
  bookTitle: string;
  era: string;
  category: string;
  chapter: number;
  chapterTitle: string;
  paragraph: number;
  head: string;
  matchedTerm: string;
  before: string;
  match: string;
  after: string;
  fullSnippet: string;
}

export interface CrossBookConnectionGroup {
  bookId: string;
  bookTitle: string;
  era: string;
  category: string;
  items: CrossBookConnectionHit[];
}

/**
 * Extracts high-signal classical terms from a focused paragraph & its entity annotations
 * to drive Sefaria-style cross-book parallel passage lookup.
 */
export function extractParagraphKeywords(
  text: string,
  entityHits?: readonly DianjiEntityHit[],
): string[] {
  const seen = new Set<string>();
  const picked: string[] = [];

  const pushTerm = (raw: string) => {
    const clean = raw.trim();
    if (clean.length < 2 || clean.length > 8 || seen.has(clean)) return;
    seen.add(clean);
    picked.push(clean);
  };

  if (entityHits && entityHits.length > 0) {
    for (const hit of entityHits) {
      if (hit?.ent?.kind === "term") pushTerm(hit.ent.label || hit.ent.surface || "");
    }
    for (const hit of entityHits) {
      if (hit?.ent?.kind !== "term") pushTerm(hit.ent.label || hit.ent.surface || "");
    }
  }

  const cleanText = (text || "").trim();
  if (cleanText) {
    for (const term of DOMAIN_TERMS) {
      if (cleanText.includes(term)) {
        pushTerm(term);
        if (picked.length >= 6) break;
      }
    }
  }

  // Fallback: extract up to 2 short classical clauses if no known term matched
  if (picked.length === 0 && cleanText) {
    const parts = cleanText
      .split(/[，。；：、！？\s「」『』（）()《》]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2 && s.length <= 6);
    for (const part of parts.slice(0, 2)) pushTerm(part);
  }

  return picked.slice(0, 6);
}

export async function queryCrossBookConnections(params: {
  currentBookId: string;
  term: string;
  signal?: AbortSignal;
}): Promise<CrossBookConnectionGroup[]> {
  const clean = params.term.trim();
  if (clean.length < 2) return [];

  const res = await searchDianji({ q: clean, limit: 24, perBook: 3 }, params.signal);
  const byBook = new Map<string, CrossBookConnectionGroup>();
  const dedup = new Set<string>();

  const ingest = (hit: DianjiSearchHit) => {
    if (!hit.bookId || hit.bookId === params.currentBookId) return;
    const key = `${hit.bookId}:${hit.chapter}:${hit.paragraph}`;
    if (dedup.has(key)) return;
    dedup.add(key);

    let group = byBook.get(hit.bookId);
    if (!group) {
      group = {
        bookId: hit.bookId,
        bookTitle: hit.bookTitle,
        era: hit.dynasty || hit.era || "",
        category: hit.category || "",
        items: [],
      };
      byBook.set(hit.bookId, group);
    }
    if (group.items.length >= 3) return;
    const fullSnippet = `${hit.before || ""}${hit.match || ""}${hit.after || ""}`.trim();
    group.items.push({
      bookId: hit.bookId,
      bookTitle: hit.bookTitle,
      era: hit.dynasty || hit.era || "",
      category: hit.category || "",
      chapter: hit.chapter,
      chapterTitle: hit.chapterTitle || `第 ${hit.chapter + 1} 卷`,
      paragraph: hit.paragraph,
      head: hit.head || "",
      matchedTerm: clean,
      before: hit.before || "",
      match: hit.match || clean,
      after: hit.after || "",
      fullSnippet,
    });
  };

  for (const hit of res.hits || []) ingest(hit);
  return [...byBook.values()].slice(0, 10);
}
