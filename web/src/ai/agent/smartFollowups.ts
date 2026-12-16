import type {
  AgentIntentId,
  AgentPlanResponse,
  GroundedFact,
  OrchestrationActionFlags,
} from "./types";

export interface SmartFollowupInput {
  query?: string;
  plan?: AgentPlanResponse;
  groundedFacts?: GroundedFact[];
  actions?: OrchestrationActionFlags;
  llmFollowups?: string[];
  answerMarkdown?: string;
}

const INTENT_DEFAULT_FOLLOWUPS: Record<AgentIntentId, string[]> = {
  comprehensive_natal: [
    "我最适合深耕哪些行业方向与合作模式？",
    "把右侧盘面切到紫微斗数，看看命宫与财帛细节",
    "接下来三年的整体节奏与需要留意的变化是什么？",
  ],
  annual_luck: [
    "今年哪几个月份最容易出现关键转折节点？",
    "如果结合紫微四化复核，官禄与夫妻宫有哪些联动？",
    "针对今年的运势变化，日常生活中有什么趋避建议？",
  ],
  career_wealth: [
    "如果近期考虑跳槽或转型，哪个月份更有利行动？",
    "正财与偏财的发力点分别在哪里，需要注意哪些风险？",
    "想针对这次职场选择即时起一卦看看成败走势",
  ],
  relationship: [
    "感情相处中最容易产生摩擦的触发点是什么？",
    "近期哪些月份更容易遇到良缘或推进关系确认？",
    "如果补充对方生辰档案，可以立即开启双人合盘对比",
  ],
  divination: [
    "这件事最可能的应期与推进时间节点是什么时候？",
    "如果想提高成功率，在方位与沟通方式上该注意什么？",
    "用大六壬或六爻再交叉起一课复核当前走势",
  ],
  election: [
    "把首选吉日转为起局推演，进一步核对具体可用时辰",
    "如果结合你的八字避开日支相冲，还有哪些备选吉日？",
    "当天在方位、动向或仪式准备上有哪些具体宜忌？",
  ],
  classical_study: [
    "这条古籍断法在什么格局条件下会有例外变化？",
    "可以结合你的实际命盘看看里面有没有对应星象组合吗？",
    "它在不同流派（如子平与盲派、南派与北派）有何差异？",
  ],
  general_guidance: [
    "帮我全面看看性格天赋、事业方向与感情节奏",
    "起一卦问问近期关心的一件事情能不能顺利推进",
    "帮我筛选未来两周适合签约或出行搬家的黄道吉日",
  ],
};

function normalizeQuestion(raw: string): string {
  return raw
    .replace(/\s+/g, " ")
    .replace(/^[\d.、\-\s]+/, "")
    .trim();
}

function isValidFollowup(text: string): boolean {
  if (!text || text.length < 4 || text.length > 64) return false;
  if (
    /您|接口|凭据|未取数|PC端|PC\s*宿主|原版引擎|本仓|源码工作台|退化方案|ChartComp|（chart）|\(chart\)|窗口回传|无需确认码|API|模型|提示词|内部|代码|报错/i.test(
      text,
    )
  ) {
    return false;
  }
  return true;
}

/**
 * Generate exactly 3 contextual follow-up suggestions grounded in LLM output,
 * plan hints, missing/computed facts, and orchestration action flags.
 */
export function buildSmartFollowups(input: SmartFollowupInput): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();

  const pushCandidate = (raw?: string) => {
    if (!raw) return;
    const clean = normalizeQuestion(raw);
    if (!isValidFollowup(clean)) return;
    const key = clean.replace(/[？?。！!]/g, "");
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(clean);
  };

  // 1. Valid LLM-provided followups first
  for (const item of input.llmFollowups ?? []) {
    pushCandidate(item);
  }

  // 2. Context-aware dynamic triggers from actions & groundedFacts
  const facts = input.groundedFacts ?? [];
  if (input.actions?.missingSelfProfile) {
    pushCandidate("填写你的真实出生信息后，重新排盘合参");
  }
  if (input.actions?.missingPartnerProfile) {
    pushCandidate("选择合盘对象档案，立刻重算双人合盘");
  }
  if (input.actions?.zeriWindow?.topPickDate) {
    pushCandidate(`把 ${input.actions.zeriWindow.topPickDate} 转为择时排盘核对具体时辰`);
  }

  const missingAstro = facts.find((f) => f.status === "missing" && f.key === "natal");
  if (missingAstro && input.plan?.intent !== "divination" && input.plan?.intent !== "election") {
    pushCandidate("当前盘面已算八字与紫微，如何补充西洋占星复核？");
  }

  const hasZiwei = facts.some((f) => f.status === "computed" && f.key === "ziwei");
  const hasBazi = facts.some((f) => f.status === "computed" && f.key === "bazi");
  if (hasZiwei && hasBazi && input.plan?.intent !== "divination") {
    pushCandidate("八字与紫微在这件事上的判断有哪些异同点？");
  }

  // 3. Plan followup hints
  for (const hint of input.plan?.followupHints ?? []) {
    pushCandidate(hint);
  }

  // 4. Intent defaults & universal fallbacks
  const intent = input.plan?.intent ?? "general_guidance";
  for (const fallback of INTENT_DEFAULT_FOLLOWUPS[intent] ?? INTENT_DEFAULT_FOLLOWUPS.general_guidance) {
    pushCandidate(fallback);
  }
  for (const universal of INTENT_DEFAULT_FOLLOWUPS.general_guidance) {
    pushCandidate(universal);
  }

  return candidates.slice(0, 3);
}
