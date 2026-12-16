export {
  AGENT_ENVELOPE_END_TAG,
  AGENT_ENVELOPE_START_TAG,
  createEnvelopeStreamStripper,
} from "./envelopeStripper";
import type { Chart } from "../../types";
import {
  buildCrossSystemResonance,
  extractAstroSignal,
  extractBaziSignal,
  extractZiweiSignal,
} from "./chartFactSignals";
import type {
  AgentActionChip,
  AgentPlanResponse,
  AgentTurnEnvelope,
  GroundedFact,
  OrchestrationActionFlags,
  OrchestrationResult,
  SynthesisBadge,
  SynthesisCard,
  SynthesisEnvelopeItem,
} from "./types";

function firstSummaryLine(summary: string, maxLen = 72): string {
  const clean =
    String(summary ?? "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean) ?? "";
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

function badgesFromFacts(groundedFacts: GroundedFact[]): SynthesisBadge[] {
  return groundedFacts.map((fact) => ({
    key: fact.key,
    label: fact.label,
    status: fact.status,
    ...(fact.kind ? { kind: fact.kind } : {}),
    ...(fact.sourceSignature ? { sourceSignature: fact.sourceSignature } : {}),
    ...(fact.anchor ? { anchor: fact.anchor } : {}),
  }));
}

function defaultActionChips(
  groundedFacts: GroundedFact[],
  plan?: AgentPlanResponse,
  actions?: OrchestrationActionFlags,
  noModelConfigured?: boolean,
): AgentActionChip[] {
  const chips: AgentActionChip[] = [];
  const primaryFact =
    groundedFacts.find((f) => f.status === "computed" && f.kind === plan?.primaryStageKind && f.anchor) ??
    groundedFacts.find((f) => f.status === "computed" && f.anchor);

  if (primaryFact?.anchor) {
    chips.push({
      id: "action-focus-chart",
      label: `在右侧查看${primaryFact.label}`,
      kind: "focus_chart",
      anchor: primaryFact.anchor,
      targetKind: primaryFact.kind,
    });
  }
  if (actions?.missingPartnerProfile) {
    chips.push({
      id: "action-select-partner",
      label: "选择合盘对象",
      kind: "select_partner",
    });
  }
  if (actions?.missingSelfProfile) {
    chips.push({
      id: "action-select-self",
      label: "填写你的生辰档案",
      kind: "select_self",
    });
  }
  if (plan?.intent === "election" && actions?.zeriWindow?.topPickDate) {
    chips.push({
      id: "action-open-zeri",
      label: `查看 ${actions.zeriWindow.topPickDate} 日课详情`,
      kind: "open_zeri",
      targetKind: "calendar",
    });
  }
  if (groundedFacts.some((f) => f.status === "computed")) {
    chips.push({
      id: "action-save-archive",
      label: "存入档案",
      kind: "save_archive",
    });
  }
  if (noModelConfigured) {
    chips.push({
      id: "action-configure-model",
      label: "去设置模型或登录",
      kind: "configure_model",
    });
  }
  return chips;
}

/**
 * Deterministically build at least 1 `SynthesisCard` from real `groundedFacts` and `plan`
 * whenever the upstream model omits/corrupts JSON, aborts mid-stream, or no model is configured.
 */
export function buildFallbackSynthesisCards(input: {
  plan?: AgentPlanResponse;
  groundedFacts: GroundedFact[];
  secondaryCharts?: Record<string, Chart>;
  actions?: OrchestrationActionFlags;
  noModelConfigured?: boolean;
}): SynthesisCard[] {
  const { plan, groundedFacts, secondaryCharts, actions, noModelConfigured } = input;
  const computed = groundedFacts.filter((f) => f.status === "computed");
  const missing = groundedFacts.filter((f) => f.status === "missing");
  const unverified = groundedFacts.filter((f) => f.status === "unverified");

  const resonance = secondaryCharts
    ? buildCrossSystemResonance({
        bazi: extractBaziSignal(secondaryCharts.bazi),
        ziwei: extractZiweiSignal(secondaryCharts.ziwei),
        astro: extractAstroSignal(secondaryCharts.astrology),
      })
    : [];

  const consensus: string[] = [...resonance];
  if (consensus.length === 0) {
    for (const fact of computed.slice(0, 4)) {
      const line = firstSummaryLine(fact.summary);
      consensus.push(line ? `${fact.label}：${line}` : `${fact.label}：已完成实时排盘`);
    }
  }
  if (consensus.length === 0) {
    consensus.push("当前未挂载可实算生辰盘面，以上依据仅涵盖通用法则与已确认条件");
  }

  const divergence: string[] = [];
  for (const fact of unverified.slice(0, 3)) {
    divergence.push(`${fact.label}（待核实）：${firstSummaryLine(fact.summary) || "结果尚待复核"}`);
  }
  if (actions?.locationDisclosure) {
    divergence.push(actions.locationDisclosure);
  }
  if (actions?.missingPartnerProfile) {
    divergence.push("尚未选定合盘对象，本次仅完成本人单盘感情维度的实算解读");
  }

  const missingList = missing.map(
    (fact) => `${fact.label}：${firstSummaryLine(fact.summary) || "尚未成盘，已严格避免推测"}`,
  );

  const computedLabels = computed.map((f) => f.label).join("、");
  const title =
    computed.length >= 2
      ? `${plan?.intentLabel || "多维合参"} · 实算依据综述`
      : `${plan?.intentLabel || "实时排盘"} · 依据摘要`;
  const summary = computed.length
    ? `已结合 ${computedLabels} 真实排盘结果整理核心依据${missing.length ? `（另有 ${missing.length} 项尚未成盘）` : ""}。`
    : "当前尚未取得可核对的实时排盘结果，请补充生辰或起课条件后重算。";

  return [
    {
      id: "syn-fallback-1",
      title,
      summary,
      consensus,
      divergence,
      missing: missingList,
      badges: badgesFromFacts(groundedFacts),
      actions: defaultActionChips(groundedFacts, plan, actions, noModelConfigured),
      kind: plan?.serviceMode || "multi_synthesis",
      isFallback: true,
    },
  ];
}

function cleanStringList(list: unknown, max = 6): string[] {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean)
    .slice(0, max);
}

/**
 * Merge and validate model-emitted synthesis cards against real `groundedFacts`,
 * falling back deterministically whenever envelope synthesis is missing or empty.
 */
export function resolveSynthesisCards(input: {
  envelope: AgentTurnEnvelope | null;
  serverCards?: SynthesisEnvelopeItem[] | null;
  plan?: AgentPlanResponse;
  groundedFacts: GroundedFact[];
  secondaryCharts?: Record<string, Chart>;
  actions?: OrchestrationActionFlags;
  noModelConfigured?: boolean;
}): { cards: SynthesisCard[]; fallbackUsed: boolean } {
  const rawItems =
    Array.isArray(input.serverCards) && input.serverCards.length > 0
      ? input.serverCards
      : Array.isArray(input.envelope?.synthesis) && input.envelope.synthesis.length > 0
        ? input.envelope.synthesis
        : null;

  if (!rawItems) {
    return {
      cards: buildFallbackSynthesisCards({
        plan: input.plan,
        groundedFacts: input.groundedFacts,
        secondaryCharts: input.secondaryCharts,
        actions: input.actions,
        noModelConfigured: input.noModelConfigured,
      }),
      fallbackUsed: true,
    };
  }

  const factMap = new Map(input.groundedFacts.map((f) => [f.key, f]));
  const fallbackBadges = badgesFromFacts(input.groundedFacts);
  const actions = defaultActionChips(
    input.groundedFacts,
    input.plan,
    input.actions,
    input.noModelConfigured,
  );

  const cards: SynthesisCard[] = [];
  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i];
    if (!raw || typeof raw !== "object") continue;
    const title = typeof raw.title === "string" && raw.title.trim() ? raw.title.trim() : "多维合参结论";
    const summary = typeof raw.summary === "string" && raw.summary.trim() ? raw.summary.trim() : "";
    if (!summary && !raw.consensus?.length) continue;

    const badges: SynthesisBadge[] =
      Array.isArray(raw.badges) && raw.badges.length > 0
        ? raw.badges
            .map((b): SynthesisBadge | null => {
              const key = typeof b?.key === "string" ? b.key.trim() : "";
              const matched = key ? factMap.get(key) : undefined;
              const label = (typeof b?.label === "string" && b.label.trim()) || matched?.label || key;
              if (!label) return null;
              return {
                key: key || label,
                label,
                status: matched?.status ?? b?.status ?? "unverified",
                kind: matched?.kind ?? b?.kind,
                sourceSignature: matched?.sourceSignature,
                anchor: matched?.anchor,
              };
            })
            .filter((b): b is SynthesisBadge => b !== null)
        : fallbackBadges;

    cards.push({
      id: typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : `syn-${i + 1}`,
      title,
      summary: summary || "已结合本轮实算盘面进行跨体系交叉研判。",
      consensus: cleanStringList(raw.consensus),
      divergence: cleanStringList(raw.divergence),
      missing: cleanStringList(raw.missing),
      badges,
      actions: i === 0 ? actions : [],
      kind: typeof raw.kind === "string" ? raw.kind : input.plan?.serviceMode,
      isFallback: false,
    });
  }

  if (cards.length === 0) {
    return {
      cards: buildFallbackSynthesisCards({
        plan: input.plan,
        groundedFacts: input.groundedFacts,
        secondaryCharts: input.secondaryCharts,
        actions: input.actions,
        noModelConfigured: input.noModelConfigured,
      }),
      fallbackUsed: true,
    };
  }

  return { cards, fallbackUsed: false };
}

/**
 * Deterministic Markdown preview rendered when no cloud/custom AI model is configured.
 */
export function buildOfflineGroundingPreviewMarkdown(orchestration: OrchestrationResult): string {
  const { plan, groundedFacts, actions } = orchestration;
  const computed = groundedFacts.filter((f) => f.status === "computed");
  const missing = groundedFacts.filter((f) => f.status === "missing");
  const unverified = groundedFacts.filter((f) => f.status === "unverified");

  const lines: string[] = [
    `> **真实排盘速览 · ${plan.intentLabel}**`,
    "> 当前未连接大模型，你仍可先查看由本地引擎为你实算出的真盘与依据；登录或接入自定义模型后即可开启深度合参解读。",
    "",
  ];

  if (actions.locationDisclosure) {
    lines.push(`- **起课坐标说明**：${actions.locationDisclosure}`);
  }
  if (actions.zeriWindow) {
    const zw = actions.zeriWindow;
    lines.push(
      `- **择吉扫描窗口**：${zw.startDate} 至 ${zw.endDate}（共 ${zw.days} 天），命中候选吉日 ${zw.candidateCount} 项${zw.topPickDate ? `，首选推荐 **${zw.topPickDate}**${zw.topPickBadge ? `（${zw.topPickBadge}）` : ""}` : ""}。`,
    );
  }
  if (actions.missingPartnerProfile) {
    lines.push("- **合盘提示**：你尚未选择对方档案，当前已先排出本人单盘感情维度的真实盘面；选定对方档案后可立即重算双人合盘。");
  }

  if (computed.length > 0) {
    lines.push("", "### 本轮已实算依据");
    for (const fact of computed) {
      lines.push(`- **${fact.label}**：${firstSummaryLine(fact.summary, 140)}`);
    }
  }

  if (unverified.length > 0) {
    lines.push("", "### 待核实信息");
    for (const fact of unverified) {
      lines.push(`- **${fact.label}（待核实）**：${firstSummaryLine(fact.summary, 120)}`);
    }
  }

  if (missing.length > 0) {
    lines.push("", "### 尚未成盘项目");
    for (const fact of missing) {
      lines.push(`- **${fact.label}**：${firstSummaryLine(fact.summary, 120)}`);
    }
  }

  return lines.join("\n");
}
