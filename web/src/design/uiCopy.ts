/**
 * 全站终端用户文案与产品术语单一真值源（Single-Source UI Lexicon）。
 *
 * 锁定跨工作台、引导流、帮助手册与导出界面的统一产品称谓，
 * 避免 AI 品牌名、三态外观名称/副标题、技法门数及择象意图卡标题各处漂移。
 */
import type { ThemeId } from "../theme";
import { TECHNIQUE_MENU } from "./techniqueMenu";

export type CanonicalPaperTone = "xuan" | "snow";

/** 「择象启盘」意图卡规范标题单一真值源（供万象页与帮助手册共用）。 */
export const WANXIANG_INTENT_TITLE_BY_ID = {
  personality: "性格与人生主线",
  love: "感情与两人关系",
  decide: "当下困惑与抉择",
  timing: "流年运势与择吉",
  cosmos: "实时星空与天球",
  "ask-ai": "智能解盘与问答",
} as const;

export type WanxiangIntentId = keyof typeof WANXIANG_INTENT_TITLE_BY_ID;

export const WANXIANG_INTENT_TITLES: readonly string[] = Object.values(WANXIANG_INTENT_TITLE_BY_ID);

/** 统一 AI 品牌全称（壳层、引导流、帮助手册、空态共享）。 */
export const AI_BRAND_NAME = "灵枢问策" as const;

/** 统一 AI 品牌简称（紧凑按钮与导航徽标）。 */
export const AI_SHORT_NAME = "问策" as const;

/** 统一分享与导出动作标签。 */
export const EXPORT_ACTION_LABEL = "分享与导出" as const;

export interface CanonicalThemeMeta {
  readonly id: "ink" | "paper" | "snow";
  readonly theme: ThemeId;
  readonly paperTone?: CanonicalPaperTone;
  readonly label: "松墨" | "宣纸" | "素白";
  readonly subtitle: string;
}

/**
 * 规范三态外观定义（严格锁定「松墨 / 宣纸 / 素白」顺序与统一副标题）。
 * 严禁再出现已废弃的「银灰」或「徕卡银灰」称谓。
 */
export const CANONICAL_THEMES: readonly [
  CanonicalThemeMeta,
  CanonicalThemeMeta,
  CanonicalThemeMeta,
] = [
  {
    id: "ink",
    theme: "ink",
    label: "松墨",
    subtitle: "深邃玄黑 · 护眼观星",
  },
  {
    id: "paper",
    theme: "paper",
    paperTone: "xuan",
    label: "宣纸",
    subtitle: "温润宣纸 · 经典雅致",
  },
  {
    id: "snow",
    theme: "paper",
    paperTone: "snow",
    label: "素白",
    subtitle: "纯净素白 · 明澈简净",
  },
] as const;

export const CANONICAL_THEME_NAMES = [
  CANONICAL_THEMES[0].label,
  CANONICAL_THEMES[1].label,
  CANONICAL_THEMES[2].label,
] as const;

/** 例：「松墨 / 宣纸 / 素白」 */
export const CANONICAL_THEME_SLASH_LABEL = CANONICAL_THEMES.map((item) => item.label).join(" / ");

/** 例：「松墨」「宣纸」「素白」 */
export function formatCanonicalThemeList(): string {
  return CANONICAL_THEMES.map((item) => `「${item.label}」`).join("");
}

/** 自动派生自 TECHNIQUE_MENU 的当前术数总门数（杜绝手写 30+ 等过期数字）。 */
export function getTechniqueCount(): number {
  return TECHNIQUE_MENU.length;
}

/** 例：「29 门术数」 */
export function formatTechniqueCountLabel(): string {
  return `${getTechniqueCount()} 门术数`;
}

/** 全部择象启盘意图卡标题（与万象页共享单一真值源）。 */
export function getWanxiangIntentTitles(): readonly string[] {
  return WANXIANG_INTENT_TITLES;
}

/**
 * 将「择象启盘」意图卡标题格式化为帮助手册 / 引导文案引用串。
 * 例：「性格与人生主线」「感情与两人关系」「当下困惑与抉择」「流年运势与择吉」
 */
export function formatWanxiangIntentCardsSummary(limit?: number): string {
  const titles = typeof limit === "number" ? getWanxiangIntentTitles().slice(0, limit) : getWanxiangIntentTitles();
  return titles.map((title) => `「${title}」`).join("");
}
