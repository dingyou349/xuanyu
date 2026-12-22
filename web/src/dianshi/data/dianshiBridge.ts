/**
 * 典籍 × 玄学史 × 排盘 × AI 双向知识桥接引擎与导航事件总线。
 * 纯 TypeScript，零 React 依赖；既支撑典史馆各频道互穿，也供 AI 考据工具与实体卡片共用。
 */
import type { DianjiBookSummary } from "../../dianji/dianjiTypes";
import { matchesUserQuery } from "../../locale/scriptMode.js";
import {
  WORLD_CANONS,
  type CanonTraditionKey,
  type WorldCanonEntry,
} from "./worldCanonsData";
import {
  DIANSHI_READING_PATHS,
  TECHNIQUE_LINEAGES,
  WORLD_CIVILIZATION_EPOCHS,
  WORLD_MASTERS,
  type DianShiReadingPath,
  type WorldCivilizationEpoch,
  type WorldMasterProfile,
} from "./worldTimelineData";

export type DianShiChannelKey =
  | "overview"
  | "dianji"
  | "history"
  | "people"
  | "celestial"
  | "desk";

export interface DianShiJumpPayload {
  channel: DianShiChannelKey;
  subtab?: string;
  bookId?: string;
  chapter?: number;
  paragraph?: number;
  highlight?: string;
  canonId?: string;
  figureSlug?: string;
  worldMasterId?: string;
  eventId?: string;
  celestialEventId?: string;
  encEntry?: { cat: "techniques" | "dynasties" | "terms"; slug: string };
  searchQuery?: string;
}

export const NAV_OPEN_DIANSHI_EVENT = "xuanyu:open-dianshi";

let pendingJump: DianShiJumpPayload | null = null;

export function dispatchOpenDianshi(payload: DianShiJumpPayload): void {
  pendingJump = payload;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<DianShiJumpPayload>(NAV_OPEN_DIANSHI_EVENT, { detail: payload }));
  }
}

export function consumePendingDianShiJump(): DianShiJumpPayload | null {
  const next = pendingJump;
  pendingJump = null;
  return next;
}

/** 真实 `xuanshi` 人物 slug -> `dianji.sqlite` 关联传世书号（可多部） */
const FIGURE_TO_BOOK_IDS: Readonly<Record<string, readonly string[]>> = {
  "fig-jing-fang": ["kr3g0030"],
  "fig-jiao-yanshou": ["kr3g0029"],
  "fig-guopu": ["kr3g0020", "kr3g0034", "guben-zangjing-qingnang-aozhi-gjtsjc"],
  "fig-lichunfeng": ["ws-yisi-zhan", "scan-9351dad2"],
  "fig-yixing": ["damo-yizhang-jing"],
  "fig-li-xuzhong": ["kr3g0033"],
  "fig-chen-tuan": ["ziweidoushu-quanshu", "scan-884b9afa", "shenxiang-quanbian-gjtsjc"],
  "fig-shao-yong": ["kr3g0005", "meihua-yishu", "ws-meihua-shi"],
  "fig-xu-ziping": ["yuanhai-ziping", "kr3g0037"],
  "fig-liu-bowen": ["ditian-sui", "ditian-sui-chanwei", "huangjin-ce", "scan-73291200", "ws-shaobing-ge"],
  "fig-万民英": ["kr3g0042", "kr3g0041"],
  "fig-zhangguo": ["zhangguo-xingzong"],
  "fig-yang-junsong": ["kr3g0021", "kr3g0023", "kr3g0024", "guben-zangjing-qingnang-aozhi-gjtsjc"],
  "fig-lai-buyi": ["kr3g0026"],
  "fig-guanlu": ["guanshi-dili-zhimeng-gjtsjc"],
  "fig-dongfangshuo": ["kr3g0028"],
  "fig-zhang-heng": ["ws-lingxian"],
  "fig-guiguzi": ["kr3g0033"],
};

/** 书号 -> 真实 `xuanshi` 人物 slug 反向索引 */
const BOOK_TO_FIGURE_SLUG: Readonly<Record<string, string>> = Object.entries(FIGURE_TO_BOOK_IDS).reduce(
  (acc, [slug, bookIds]) => {
    for (const bid of bookIds) {
      if (!acc[bid]) acc[bid] = slug;
    }
    return acc;
  },
  {} as Record<string, string>,
);

/** 术数关键词 -> 典籍与中外经典推荐 */
const TECHNIQUE_KEYWORD_TO_TRADITION: ReadonlyArray<[RegExp, CanonTraditionKey]> = [
  [/八字|子平|禄命|四柱|纳音/, "bazi"],
  [/占星|西洋|黄道|星盘|卜卦|希腊/, "western"],
  [/七政|四余|五星|星命|宿曜|星官|天象/, "qizheng"],
  [/紫微|斗数|飞星/, "ziwei"],
  [/印度|吠陀|印占|二十七宿/, "vedic"],
  [/六爻|易|奇门|遁甲|六壬|太乙|太一|堪舆|风水|择吉|黄历|占梦|射覆/, "shushu"],
];

function safeMatch(haystack: string, query: string): boolean {
  const q = query.trim();
  if (!q || !haystack) return false;
  try {
    return matchesUserQuery(haystack, q, { ci: true, anyScript: true });
  } catch {
    return haystack.toLowerCase().includes(q.toLowerCase());
  }
}

export function findWorldCanonById(id?: string | null): WorldCanonEntry | null {
  if (!id) return null;
  return WORLD_CANONS.find((c) => c.id === id) ?? null;
}

export function findWorldMasterById(id?: string | null): WorldMasterProfile | null {
  if (!id) return null;
  return WORLD_MASTERS.find((m) => m.id === id) ?? null;
}

export function findCanonByDianjiBookId(bookId?: string | null): WorldCanonEntry | null {
  if (!bookId) return null;
  return WORLD_CANONS.find((c) => c.dianjiBookId === bookId) ?? null;
}

export function findFigureSlugForBook(
  bookId?: string | null,
  author?: string | null,
): string | null {
  if (bookId && BOOK_TO_FIGURE_SLUG[bookId]) {
    return BOOK_TO_FIGURE_SLUG[bookId];
  }
  const canon = findCanonByDianjiBookId(bookId);
  if (canon?.xuanshiFigureSlug) return canon.xuanshiFigureSlug;
  const cleanAuthor = (author || "").trim();
  if (!cleanAuthor) return null;
  const authorHints: ReadonlyArray<[RegExp, string]> = [
    [/京房/, "fig-jing-fang"],
    [/焦[赣贛延]/, "fig-jiao-yanshou"],
    [/郭[璞]/, "fig-guopu"],
    [/李淳[风風]/, "fig-lichunfeng"],
    [/一行/, "fig-yixing"],
    [/李[虚虛]中/, "fig-li-xuzhong"],
    [/[陈陳][抟摶]/, "fig-chen-tuan"],
    [/邵雍/, "fig-shao-yong"],
    [/徐子平|徐大升/, "fig-xu-ziping"],
    [/[刘劉]基|[刘劉]伯[温溫]/, "fig-liu-bowen"],
    [/[万萬]民英/, "fig-万民英"],
    [/[张張]果/, "fig-zhangguo"],
    [/[杨楊][筠]/, "fig-yang-junsong"],
    [/[赖賴]文俊|[赖賴]布衣/, "fig-lai-buyi"],
    [/管[辂輅]/, "fig-guanlu"],
    [/[东東]方朔/, "fig-dongfangshuo"],
    [/[张張]衡/, "fig-zhang-heng"],
  ];
  for (const [pattern, slug] of authorHints) {
    if (pattern.test(cleanAuthor)) return slug;
  }
  return null;
}

export interface LinkedBookRef {
  bookId: string;
  title: string;
  dynasty?: string;
  category?: string;
  seal?: string;
  canonId?: string;
  plainSummary?: string;
}

/**
 * 为任意玄学史人物（slug / 姓名）匹配关联传世典籍：
 * 1. 先命中精确策划的 FIGURE_TO_BOOK_IDS + WORLD_CANONS；
 * 2. 若传入在线 186 部书目，再按作者/书名动态补全，覆盖全部 186 部典籍。
 */
export function findBooksForFigure(
  figureSlug?: string | null,
  figureName?: string | null,
  catalogBooks?: readonly DianjiBookSummary[] | null,
): LinkedBookRef[] {
  const byId = new Map<string, DianjiBookSummary>();
  for (const b of catalogBooks || []) byId.set(b.id, b);

  const out: LinkedBookRef[] = [];
  const seen = new Set<string>();

  const pushBook = (bookId: string) => {
    if (!bookId || seen.has(bookId)) return;
    seen.add(bookId);
    const live = byId.get(bookId);
    const canon = findCanonByDianjiBookId(bookId);
    if (!live && !canon) return;
    out.push({
      bookId,
      title: canon?.title || live?.title || bookId,
      dynasty: live?.dynasty || canon?.eraLabel,
      category: live?.category,
      seal: canon?.seal,
      canonId: canon?.id,
      plainSummary: canon?.plainSummary,
    });
  };

  if (figureSlug && FIGURE_TO_BOOK_IDS[figureSlug]) {
    for (const bid of FIGURE_TO_BOOK_IDS[figureSlug]) pushBook(bid);
  }
  for (const c of WORLD_CANONS) {
    if (figureSlug && c.xuanshiFigureSlug === figureSlug && c.dianjiBookId) {
      pushBook(c.dianjiBookId);
    }
  }

  const cleanName = (figureName || "").trim();
  if (cleanName.length >= 2 && catalogBooks?.length) {
    for (const b of catalogBooks) {
      if (seen.has(b.id)) continue;
      if (safeMatch(b.author || "", cleanName) || safeMatch(b.title || "", cleanName)) {
        pushBook(b.id);
        if (out.length >= 8) break;
      }
    }
  }
  return out;
}

/** 根据玄史事件/词条中的术数名或正文，推荐最贴合的 1–4 部中外典籍。 */
export function findCanonsForTechniqueText(text?: string | null, limit = 4): WorldCanonEntry[] {
  const raw = (text || "").trim();
  if (!raw) return [];
  const matched: WorldCanonEntry[] = [];
  const seen = new Set<string>();

  for (const c of WORLD_CANONS) {
    if (c.keywords.some((kw) => safeMatch(raw, kw)) || safeMatch(raw, c.title)) {
      if (!seen.has(c.id)) {
        seen.add(c.id);
        matched.push(c);
      }
    }
  }
  if (matched.length < limit) {
    for (const [re, tradition] of TECHNIQUE_KEYWORD_TO_TRADITION) {
      if (!re.test(raw)) continue;
      for (const c of WORLD_CANONS) {
        if (c.tradition === tradition && !seen.has(c.id)) {
          seen.add(c.id);
          matched.push(c);
          if (matched.length >= limit) break;
        }
      }
      if (matched.length >= limit) break;
    }
  }
  return matched.slice(0, limit);
}

export interface WorldKnowledgeSearchResult {
  canons: WorldCanonEntry[];
  masters: WorldMasterProfile[];
  epochs: WorldCivilizationEpoch[];
  paths: DianShiReadingPath[];
}

/** 离线全量检索东西方经典、世界宗师、同步文明纪元与进阶读书路线（同时服务 UI 与 AI 考据工具）。 */
export function searchWorldKnowledge(query: string): WorldKnowledgeSearchResult {
  const q = query.trim();
  if (!q) {
    return { canons: [], masters: [], epochs: [], paths: [] };
  }
  const canons = WORLD_CANONS.filter((c) =>
    safeMatch(
      `${c.title} ${c.originalTitle || ""} ${c.author} ${c.region} ${c.eraLabel} ${c.plainSummary} ${c.lineageNote} ${c.coreIdeas.join(" ")} ${c.keywords.join(" ")}`,
      q,
    ),
  );
  const masters = WORLD_MASTERS.filter((m) =>
    safeMatch(
      `${m.name} ${m.originalName} ${m.region} ${m.eraLabel} ${m.oneLiner} ${m.biography} ${m.keyContributions.join(" ")}`,
      q,
    ),
  );
  const epochs = WORLD_CIVILIZATION_EPOCHS.filter((ep) => {
    const eastText = ep.eastMilestones.map((x) => `${x.title} ${x.summary}`).join(" ");
    const westText = ep.westMilestones.map((x) => `${x.title} ${x.summary}`).join(" ");
    return safeMatch(
      `${ep.title} ${ep.periodLabel} ${ep.theme} ${ep.convergenceNote} ${eastText} ${westText}`,
      q,
    );
  });
  const paths = DIANSHI_READING_PATHS.filter((p) =>
    safeMatch(`${p.title} ${p.subtitle} ${p.audience}`, q),
  );
  return { canons, masters, epochs, paths };
}

export function getTechniqueLineageForKind(kind?: string | null) {
  if (!kind) return TECHNIQUE_LINEAGES[0];
  return TECHNIQUE_LINEAGES.find((t) => t.techniqueKind === kind) ?? TECHNIQUE_LINEAGES[0];
}
