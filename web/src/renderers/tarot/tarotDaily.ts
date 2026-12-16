/**
 * 塔罗日课（原版 TarotMain.renderDaily 的纯逻辑等价物）：
 * 确定性今日牌 = buildDailySeed(日期|生辰种子|牌组) → 单牌阵 → 三镜解读 + 计时对应。
 *
 * 引擎全部为原版逐字随包件（engine/dailyCourse.js、engine/reading.js、
 * engine/cardSchema.js、engine/timingMethods.js），本文件只做编排，不含任何算法改写。
 * 金标见 tests/tarot-daily-course.test.ts（400 组原版独立执行产出）。
 */
import { buildDailySeed } from "./engine/dailyCourse.js";
import { buildReading } from "./engine/reading.js";
import { cardMeaning, displayNameCn } from "./engine/cardSchema.js";
import { getDeck } from "./engine/deckRegistry.js";
import { decanTimingOf } from "./engine/timingMethods.js";
import { orientationLabel } from "./engine/spreads.js";
import type { TarotCardRecord } from "./tarotTypes";

export interface DailyCourseInput {
  /** 公历日期 YYYY-MM-DD（原版 = 当日） */
  dateStr: string;
  /** 生辰种子（原版 seedFromFields 同口径：name|date|time|lat|lon） */
  baseSeed?: string;
  deckId: string;
  reversals?: boolean;
  /** 三镜读法沿用当前工作台的逆位读法；抽牌本身仍只使用 reversals。 */
  reversalMode?: string;
  /** 原版 drawing 口径的三镜体系固定为 manual/waite/degrees */
  meaningDeckOf?: (card: TarotCardRecord) => unknown;
}

export interface DailyCourse {
  dateStr: string;
  seed: string;
  deckId: string;
  card: TarotCardRecord;
  nameCn: string;
  isReversed: boolean;
  orientation: string;
  reversalMode: string | null;
  mirrors: { manual: string; waite: string; degrees: string };
  timing: string | null;
}

export function buildDailyCourse(input: DailyCourseInput): DailyCourse | null {
  const { dateStr, baseSeed, deckId, reversals } = input;
  const seed = buildDailySeed(dateStr, baseSeed, deckId);
  const reading = buildReading(deckId, "single", seed, { reversals });
  const draw = reading && reading.draws && reading.draws[0];
  if (!draw || !draw.card) return null;
  const card = draw.card;
  const isReversed = !!draw.isReversed;
  const mode = input.reversalMode ?? (reading.settings && reading.settings.reversalMode);
  let nameCn = card.name_cn || "";
  try {
    nameCn = displayNameCn(card, getDeck(deckId)) || nameCn;
  } catch {
    /* 牌组信息缺失时退回牌面名 */
  }
  return {
    dateStr,
    seed,
    deckId,
    card,
    nameCn,
    isReversed,
    orientation: orientationLabel(isReversed),
    reversalMode: mode || null,
    mirrors: {
      manual: cardMeaning(card, isReversed, "manual", mode),
      waite: cardMeaning(card, isReversed, "waite", mode),
      degrees: cardMeaning(card, isReversed, "degrees", mode),
    },
    timing: decanTimingOf(card) || null,
  };
}

/** 当日 YYYY-MM-DD（宿主可注入固定值以复现/测试）。 */
export function todayStr(now?: Date): string {
  const t = now || new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`;
}
