import {
  COMMON_EVENT_TYPES,
  COND_NAME,
  RESULT_NAME,
  draftFromQuote,
  statementForKind,
  suggestTechniqueForCategory,
  withQuoteCriteria,
  type VerifyClaimDocument,
  type VerifyQuoteClaim,
} from "./claimDraft";
import type { VerifyClaimBridgePayload, VerifySourceAnchor } from "./verifyNav";

export interface VerifyPresetTemplate {
  id: string;
  name: string;
  summary: string;
  claim: VerifyClaimDocument;
}

const DEFAULT_CLOCK = { now: "2030-06-01 12:00", tz: "Asia/Shanghai" };

export const VERIFY_PRESETS: readonly VerifyPresetTemplate[] = [
  {
    id: "sun-leo-performer",
    name: "太阳狮子座与演艺/艺术名人关联检验",
    summary: "关联检验（Fisher 精确检验）：在 AA 级名人样本中，太阳落狮子座与演艺/艺术分类的比例差异。",
    claim: {
      title: "太阳狮子座与演艺/艺术名人关联检验",
      description: "基于 Astro-Databank AA 级有出生时刻样本的费希尔精确检验示例。",
      cases: { celebrities: { rodden: ["AA"], withTime: true }, limit: 300 },
      clock: DEFAULT_CLOCK,
      correction: "bonferroni",
      define: {
        sun_leo: { field: "sun", regex: "Leo|狮子" },
        artist_cat: { category: "Vocation : Entertainment", prefix: true },
      },
      statements: [
        {
          id: "s1",
          kind: "association",
          title: "太阳狮子座组在演艺职业中的比例是否显著高于其余组",
          feature: "sun_leo",
          label: "artist_cat",
          alternative: "greater",
          alpha: "0.01",
          minCases: 30,
          minSupport: 5,
          minLift: "1.2",
        },
      ],
    },
  },
  {
    id: "gender-rate-baseline",
    name: "样本基线比例检验（二项精确检验）",
    summary: "比例检验（精确二项检验）：检验 AA 级样本中太阳落火象星座（白羊/狮子/射手）是否偏离理论 1/4。",
    claim: {
      title: "太阳火象星座比例偏离 1/4 检验",
      description: "按精确二项检验核对火象星座在 AA 级样本中是否显著偏离 25%（p0 = 1/4）。",
      cases: { celebrities: { rodden: ["AA"], withTime: true }, limit: 300 },
      clock: DEFAULT_CLOCK,
      correction: "bonferroni",
      define: {
        fire_sun: { field: "sun", regex: "Aries|Leo|Sagittarius|白羊|狮子|射手" },
      },
      statements: [
        {
          id: "s1",
          kind: "rate",
          title: "火象太阳占比是否偏离理论值 1/4",
          feature: "fire_sun",
          p0: "1/4",
          alternative: "two-sided",
          alpha: "0.01",
          minCases: 30,
        },
      ],
    },
  },
  {
    id: "implication-check",
    name: "全称断语反例检验（凡 A 则 B）",
    summary: "蕴含检验：检验全称断言「凡满足 A 者皆满足 B」，只要存在 1 例反例即列出反例并判有反例。",
    claim: {
      title: "凡具备 AA 级时刻者皆记录性别（全称检验示例）",
      description: "演示全称蕴含命题如何自动定位反例并计算零反例上界。",
      cases: { celebrities: { rodden: ["AA"], withTime: true }, limit: 200 },
      clock: DEFAULT_CLOCK,
      correction: "bonferroni",
      define: {
        has_time: { field: "hasTime", eq: "true" },
        known_gender: { field: "gender", in: ["male", "female"] },
      },
      statements: [
        {
          id: "s1",
          kind: "implication",
          title: "凡有出生时刻者皆已登记男/女性别",
          if: "has_time",
          then: "known_gender",
          minSupport: 20,
        },
      ],
    },
  },
];

/** Complete walkthrough example matching upstream v3.16.1 ("从一个例子开始"). */
export function buildExampleClaim(): { title: string; claim: VerifyQuoteClaim } {
  const base = draftFromQuote({});
  const divorce = COMMON_EVENT_TYPES.find((item) => /Divorce/.test(item.en));
  const title = "例：八字四柱与三元中见伤官（简写「伤」）的人，离婚更常见吗";
  base.title = title;
  base.define = {
    [COND_NAME]: { technique: "bazi", section: "四柱与三元", contains: "伤" },
    [RESULT_NAME]: { event: { type: divorce ? divorce.value : "", flags: "i" } },
  };
  return { title, claim: base };
}

function buildFallbackAnchor(payload: VerifyClaimBridgePayload): VerifySourceAnchor | null {
  if (payload.anchor && payload.anchor.exact) return payload.anchor;
  const quote = `${payload.sourceQuote || ""}`.trim().slice(0, 400);
  if (!quote) return null;
  const para = Number.isInteger(payload.sourceParagraph) ? Math.max(0, payload.sourceParagraph!) : 0;
  const paraText = payload.chapterTexts?.[para];
  if (typeof paraText === "string") {
    const start = paraText.indexOf(quote);
    if (start >= 0) {
      const end = start + quote.length;
      return {
        para,
        start,
        end,
        exact: quote,
        prefix: paraText.slice(Math.max(0, start - 16), start),
        suffix: paraText.slice(end, end + 16),
      };
    }
  }
  return { para, start: 0, end: quote.length, exact: quote, prefix: "", suffix: "" };
}

/**
 * Builds an editable claim draft from a Dianji quote/note bridge payload using `withQuoteCriteria`
 * (never injecting fake hardcoded `sun_leo` criteria) and preserving W3C anchor metadata.
 */
export function buildClaimDraftFromDianji(payload: VerifyClaimBridgePayload): {
  title: string;
  quote: string;
  source: VerifyClaimBridgePayload;
  claim: VerifyQuoteClaim;
} {
  const quote = `${payload.sourceQuote || ""}`.trim();
  const anchor = buildFallbackAnchor(payload);
  const source: VerifyClaimBridgePayload = {
    ...payload,
    sourceQuote: quote,
    ...(anchor ? { anchor } : {}),
  };

  let claim = draftFromQuote({ quote, source });
  const title = payload.suggestedTitle?.trim() || claim.title || `《${payload.sourceBookTitle}》断语验证`;
  claim.title = title;
  claim.description = `源自《${payload.sourceBookTitle}》${payload.sourceChapterTitle ? ` ${payload.sourceChapterTitle}` : ""}：「${quote}」`;

  const technique = payload.criteria?.technique || (payload.bookCategory ? suggestTechniqueForCategory(payload.bookCategory) : undefined);
  claim = withQuoteCriteria(claim, {
    ...(payload.criteria || {}),
    ...(technique ? { technique } : {}),
  });

  if (payload.kind && payload.kind !== "association" && Array.isArray(claim.statements) && claim.statements[0]) {
    claim.statements = [statementForKind(claim.statements[0], payload.kind), ...claim.statements.slice(1)];
  }

  return { title, quote, source, claim };
}
