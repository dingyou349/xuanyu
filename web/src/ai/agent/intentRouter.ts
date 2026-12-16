import { apiV2Anonymous } from "../../api";
import { anchorFromTechniqueRoute, resolveTechniqueRoute, type ChartAnchorRef } from "../provenanceContracts";
import {
  ANNUAL_LUCK_PATTERNS,
  ANNUAL_LUCK_TECHNIQUES,
  CAREER_WEALTH_PATTERNS,
  CAREER_WEALTH_TECHNIQUES,
  CLASSICAL_STUDY_PATTERNS,
  COMPREHENSIVE_PATTERNS,
  DIVINATION_PATTERNS,
  DIVINATION_VARIANTS,
  ELECTION_PATTERNS,
  ELECTION_TECHNIQUES,
  EXPLICIT_DIVINATION_PATTERNS,
  GENERAL_GUIDANCE_SELF_TECHNIQUES,
  NATAL_COMPREHENSIVE_TECHNIQUES,
  PARTNER_EXPLICIT_PATTERNS,
  PERSONAL_FORTUNE_PATTERNS,
  RELATIONSHIP_MISSING_PARTNER_TECHNIQUES,
  RELATIONSHIP_PAIR_TECHNIQUES,
  RELATIONSHIP_PATTERNS,
  RELATIONSHIP_SINGLE_TECHNIQUES,
} from "./intentCatalog";
import type {
  AgentIntentId,
  AgentPlanRequest,
  AgentPlanResponse,
  AgentServiceMode,
  RecommendedTechnique,
} from "./types";

const VALID_INTENTS = new Set<AgentIntentId>([
  "comprehensive_natal",
  "annual_luck",
  "career_wealth",
  "relationship",
  "divination",
  "election",
  "classical_study",
  "general_guidance",
]);

const VALID_SERVICE_MODES = new Set<AgentServiceMode>([
  "multi_synthesis",
  "instant_divination",
  "election_scan",
  "classical_study",
  "guidance",
]);

const NATAL_STAGE_KINDS = new Set(["bazi", "ziwei", "astrology", "india", "qizhengkin"]);

function resolveNatalStageKind(activeChartKind?: string): string {
  const clean = String(activeChartKind ?? "").trim().toLowerCase();
  if (NATAL_STAGE_KINDS.has(clean)) return clean;
  if (clean === "natal" || clean === "astrochart") return "astrology";
  if (clean === "indiachart" || clean === "vedic") return "india";
  if (clean === "guolao" || clean === "qizheng") return "qizhengkin";
  return "bazi";
}

function hasAny(text: string, patterns: readonly RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

function applyCustomPinnedTechniques(
  base: RecommendedTechnique[],
  request: AgentPlanRequest,
): RecommendedTechnique[] {
  if (request.preferredMode !== "custom" || !request.mountedTechniques?.length) {
    return base;
  }
  const seen = new Set(base.map((item) => item.key));
  const merged = [...base];
  for (const rawKey of request.mountedTechniques) {
    const key = String(rawKey).trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const route = resolveTechniqueRoute(key);
    merged.push({
      key,
      label: route?.label || key,
      reason: "用户指定固定参与本轮合参",
      priority: 2,
    });
  }
  return merged;
}

export function resolveTechniqueAnchor(key: string): ChartAnchorRef | undefined {
  const route = resolveTechniqueRoute(key);
  return route ? anchorFromTechniqueRoute(route) : undefined;
}

/**
 * Deterministic local 8-intent classification and multi-technique planner.
 * Aligned 1:1 with backend `internal/agent/planner.go` & `shared/ai/agent-protocol-fixtures.json`.
 */
export function classifyIntentLocally(request: AgentPlanRequest): AgentPlanResponse {
  const query = String(request.query ?? "").trim();
  const stageNatal = resolveNatalStageKind(request.activeChartKind);

  if (hasAny(query, ELECTION_PATTERNS) && !hasAny(query, EXPLICIT_DIVINATION_PATTERNS)) {
    return {
      intent: "election",
      intentLabel: "黄历与天星择吉",
      serviceMode: "election_scan",
      recommendedTechniques: applyCustomPinnedTechniques(ELECTION_TECHNIQUES, request),
      needsSelfBirth: false,
      needsPartnerBirth: false,
      needsInstantCase: false,
      primaryStageKind: "calendar",
      followupHints: [
        "把首选吉日转为起局推演，再核对具体时辰",
        "如果结合我的八字避开日支相冲，哪天最稳？",
      ],
    };
  }

  if (hasAny(query, DIVINATION_PATTERNS)) {
    const hasExplicitQimen = /奇门|遁甲/.test(query);
    const hasExplicitLiuyao = /六爻|卦占|摇卦|金钱卦/.test(query);
    const hasExplicitLiureng = /六壬/.test(query);
    const variantKey =
      !hasExplicitQimen && hasExplicitLiuyao && !hasExplicitLiureng
        ? "liuyao"
        : !hasExplicitQimen && hasExplicitLiureng && !hasExplicitLiuyao
          ? "liureng"
          : "qimen";
    const variant = DIVINATION_VARIANTS[variantKey];
    return {
      ...variant,
      recommendedTechniques: applyCustomPinnedTechniques(variant.recommendedTechniques, request),
    };
  }

  if (hasAny(query, CLASSICAL_STUDY_PATTERNS) && !hasAny(query, PERSONAL_FORTUNE_PATTERNS)) {
    const studyTechs: RecommendedTechnique[] = /紫微|四化|飞星/.test(query)
      ? [{ key: "ziwei", label: "紫微斗数", reason: "对照十二宫星曜庙旺与四化原典法则", priority: 2 }]
      : /奇门|遁甲/.test(query)
        ? [{ key: "qimen", label: "奇门遁甲", reason: "对照九宫神盘、星盘、门盘与天地盘生克", priority: 2 }]
        : /六爻|纳甲/.test(query)
          ? [{ key: "liuyao", label: "周易六爻", reason: "对照世应六亲、用神旺衰与动变规律", priority: 2 }]
          : /六壬/.test(query)
            ? [{ key: "liureng", label: "大六壬", reason: "对照天地盘、四课三传与十二天将象意", priority: 2 }]
            : /占星|星盘|相位|宫位|行星/.test(query)
              ? [{ key: "natal", label: "西洋占星", reason: "结合古典与现代占星宫位相位原理", priority: 2 }]
              : [{ key: "bazi", label: "四柱八字", reason: "结合十神生克与格局喜忌对照经典原文", priority: 2 }];
    return {
      intent: "classical_study",
      intentLabel: "典籍研习与术数原理",
      serviceMode: "classical_study",
      recommendedTechniques: applyCustomPinnedTechniques(studyTechs, request),
      needsSelfBirth: false,
      needsPartnerBirth: false,
      needsInstantCase: false,
      primaryStageKind: "",
      followupHints: [
        "什么情况下「伤官见官」反而是吉格而非凶象？",
        "可以结合我的实际命盘看看里面有没有类似组合吗？",
      ],
    };
  }

  if (hasAny(query, COMPREHENSIVE_PATTERNS)) {
    return {
      intent: "comprehensive_natal",
      intentLabel: "全景命盘总览",
      serviceMode: "multi_synthesis",
      recommendedTechniques: applyCustomPinnedTechniques(NATAL_COMPREHENSIVE_TECHNIQUES, request),
      needsSelfBirth: true,
      needsPartnerBirth: false,
      needsInstantCase: false,
      primaryStageKind: stageNatal,
      followupHints: [
        "我最适合深耕哪些行业或岗位方向？",
        "把右侧盘面切到紫微斗数看看十二宫细节",
      ],
    };
  }

  if (hasAny(query, ANNUAL_LUCK_PATTERNS)) {
    return {
      intent: "annual_luck",
      intentLabel: "流年与运限推演",
      serviceMode: "multi_synthesis",
      recommendedTechniques: applyCustomPinnedTechniques(ANNUAL_LUCK_TECHNIQUES, request),
      needsSelfBirth: true,
      needsPartnerBirth: false,
      needsInstantCase: false,
      primaryStageKind: stageNatal,
      followupHints: [
        "下半年哪几个月份最容易出现关键转机？",
        "如果结合紫微四化复核，官禄与夫妻宫有哪些联动？",
      ],
    };
  }

  if (hasAny(query, RELATIONSHIP_PATTERNS)) {
    if (request.hasPartnerProfile) {
      return {
        intent: "relationship",
        intentLabel: "感情与双人合盘",
        serviceMode: "multi_synthesis",
        recommendedTechniques: applyCustomPinnedTechniques(RELATIONSHIP_PAIR_TECHNIQUES, request),
        needsSelfBirth: true,
        needsPartnerBirth: false,
        needsInstantCase: false,
        primaryStageKind: "synastry",
        followupHints: [
          "我们相处中最容易产生误会的地方在哪里？",
          "接下来一年双方的感情节奏与重要节点有哪些？",
        ],
      };
    }

    const asksPartner = hasAny(query, PARTNER_EXPLICIT_PATTERNS);
    return {
      intent: "relationship",
      intentLabel: "感情与双人合盘",
      serviceMode: "multi_synthesis",
      recommendedTechniques: applyCustomPinnedTechniques(
        asksPartner ? RELATIONSHIP_MISSING_PARTNER_TECHNIQUES : RELATIONSHIP_SINGLE_TECHNIQUES,
        request,
      ),
      needsSelfBirth: true,
      needsPartnerBirth: asksPartner,
      needsInstantCase: false,
      primaryStageKind: stageNatal,
      followupHints: asksPartner
        ? [
            "先选择或录入对方档案，立刻重算双人合盘",
            "目前先看我本人的感情宫位与近期桃花趋势",
          ]
        : [
            "正缘大概具备哪些性格特征与相处模式？",
            "如果补充对方生辰，可以立刻开启双人合盘",
          ],
    };
  }

  if (hasAny(query, CAREER_WEALTH_PATTERNS)) {
    return {
      intent: "career_wealth",
      intentLabel: "事业财富专断",
      serviceMode: "multi_synthesis",
      recommendedTechniques: applyCustomPinnedTechniques(CAREER_WEALTH_TECHNIQUES, request),
      needsSelfBirth: true,
      needsPartnerBirth: false,
      needsInstantCase: false,
      primaryStageKind: stageNatal,
      followupHints: [
        "如果近期准备跳槽，哪个月份更有利谈薪与入职？",
        "想针对这次求职机会即时起一卦看看成败",
      ],
    };
  }

  const generalBase = request.hasSelfProfile ? GENERAL_GUIDANCE_SELF_TECHNIQUES : [];
  return {
    intent: "general_guidance",
    intentLabel: "综合问策引导",
    serviceMode: "guidance",
    recommendedTechniques: applyCustomPinnedTechniques(generalBase, request),
    needsSelfBirth: false,
    needsPartnerBirth: false,
    needsInstantCase: false,
    primaryStageKind: stageNatal,
    followupHints: [
      "帮我全面看看性格天赋、事业和感情",
      "起一卦问问近期关心的一件事能不能成",
    ],
  };
}

function isValidServerPlan(raw: unknown): raw is AgentPlanResponse {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const candidate = raw as Record<string, unknown>;
  return (
    typeof candidate.intent === "string" &&
    VALID_INTENTS.has(candidate.intent as AgentIntentId) &&
    typeof candidate.intentLabel === "string" &&
    candidate.intentLabel.length > 0 &&
    typeof candidate.serviceMode === "string" &&
    VALID_SERVICE_MODES.has(candidate.serviceMode as AgentServiceMode) &&
    Array.isArray(candidate.recommendedTechniques) &&
    typeof candidate.needsSelfBirth === "boolean" &&
    typeof candidate.needsPartnerBirth === "boolean" &&
    typeof candidate.needsInstantCase === "boolean" &&
    typeof candidate.primaryStageKind === "string" &&
    Array.isArray(candidate.followupHints)
  );
}

/**
 * Plan the agent turn: prefers `POST /api/v2/ai/agent/plan` via `apiV2Anonymous`,
 * with instant deterministic local fallback when `/plan` is unreachable or times out.
 */
export async function planAgentTurn(
  request: AgentPlanRequest,
  options: { signal?: AbortSignal; preferRemote?: boolean; timeoutMs?: number } = {},
): Promise<AgentPlanResponse> {
  const localPlan = classifyIntentLocally(request);
  if (options.preferRemote === false || !request.query.trim()) {
    return { ...localPlan, source: "local" };
  }

  const controller = new AbortController();
  const timeoutMs = Math.max(300, Math.min(8000, options.timeoutMs ?? 3500));
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onParentAbort = () => controller.abort();
  options.signal?.addEventListener("abort", onParentAbort, { once: true });

  try {
    const remote = await apiV2Anonymous<unknown>("/ai/agent/plan", "POST", request, controller.signal);
    if (isValidServerPlan(remote)) {
      return {
        ...remote,
        recommendedTechniques: applyCustomPinnedTechniques(remote.recommendedTechniques, request),
        source: "server",
      };
    }
  } catch (error) {
    if (options.signal?.aborted) throw error;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", onParentAbort);
  }

  return { ...localPlan, source: "local" };
}
