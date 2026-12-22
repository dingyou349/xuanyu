/**
 * 中外五维术数核心经典类型与聚合导出（完全离线本地数据）。
 */
import { WORLD_CANONS_CHINESE } from "./worldCanonsChinese";
import { WORLD_CANONS_GLOBAL } from "./worldCanonsGlobal";

export type CanonTraditionKey =
  | "bazi"
  | "western"
  | "qizheng"
  | "ziwei"
  | "vedic"
  | "shushu";

export type CanonReadingLevel = "入门" | "进阶" | "精研";

export interface WorldCanonEntry {
  id: string;
  title: string;
  originalTitle?: string;
  tradition: CanonTraditionKey;
  region: string;
  eraLabel: string;
  year: number;
  author: string;
  level: CanonReadingLevel;
  seal: string;
  plainSummary: string;
  coreIdeas: readonly string[];
  readingTip: string;
  lineageNote: string;
  dianjiBookId?: string;
  xuanshiFigureSlug?: string;
  worldMasterId?: string;
  techniqueKind?: string;
  keywords: readonly string[];
}

export const CANON_TRADITION_META: Record<
  CanonTraditionKey,
  { label: string; short: string; desc: string; techniqueKind?: string }
> = {
  bazi: {
    label: "四柱八字",
    short: "八字",
    desc: "由唐代禄命演进至宋明清子平格局与调候体系",
    techniqueKind: "bazi",
  },
  western: {
    label: "西洋占星",
    short: "西洋",
    desc: "从希腊化亚历山大港、阿拉伯黄金时代到文艺复兴与现代心理占星",
    techniqueKind: "astrology",
  },
  qizheng: {
    label: "七政四余 · 丝路星命",
    short: "七政",
    desc: "巴比伦与印度天文学经丝绸之路东传，与中华星官干支融铸大成",
    techniqueKind: "qizhengkin",
  },
  ziwei: {
    label: "紫微斗数",
    short: "紫微",
    desc: "以紫微星系虚星入十二宫，融四化飞星推演人事宫度",
    techniqueKind: "ziwei",
  },
  vedic: {
    label: "印度吠陀占星",
    short: "印占",
    desc: "恒星黄道、二十七宿月宿与维姆肖塔里大运体系",
    techniqueKind: "vedic",
  },
  shushu: {
    label: "易占 · 三式 · 堪舆",
    short: "易占三式",
    desc: "纳甲六爻、奇门、大六壬、太乙、堪舆与择吉官书脉络",
    techniqueKind: "liuyao",
  },
};

export const WORLD_CANONS: readonly WorldCanonEntry[] = [
  ...WORLD_CANONS_CHINESE,
  ...WORLD_CANONS_GLOBAL,
];
