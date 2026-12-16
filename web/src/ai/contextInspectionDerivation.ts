import { buildExpertSystemPrompt } from "../aiTechniqueContext";
import type { AiSendContextResult } from "./aiSendContext";
import {
  anchorFromTechniqueRoute,
  resolveTechniqueRoute,
  type ContextLayerKind,
  type ContextLayerSummary,
} from "./provenanceContracts";

export interface DerivedContextLedgerRow {
  id: string;
  kind: ContextLayerKind | "software-help" | "evidence-guide";
  title: string;
  status: "ready" | "clipped" | "omitted" | "missing" | "disabled";
  rawChars: number;
  sentChars: number;
  detail?: string;
}

export interface DerivedContextInspection {
  layers: ContextLayerSummary[];
  rows: DerivedContextLedgerRow[];
  techniqueDetails: ContextLayerSummary[];
  softwareHelpChars: number;
  evidenceGuideChars: number;
  summaryChars: number;
  materialCount: number;
  hasPersonalStyle: boolean;
  hasPersonalization: boolean;
  hasMemory: boolean;
  hasBundlePrompt: boolean;
  hasSummary: boolean;
}

const SECTION_STOP =
  "(?=\\n\\n【(?:用户采用的个人口径|用户个性化关注与观象上下文|已确认的记忆|组合指令：|本轮系统提示|本轮技能：|此前对话摘要|玄语软件帮助|本机资料库|本轮提示词模版：|组合模版：)|\\n\\n本轮依据索引（均为请求中的资料）。|$)";

function matchSectionBody(prompt: string, headerRe: RegExp): string {
  const m = headerRe.exec(prompt);
  return m?.[1]?.trim() ?? "";
}

function matchAllSectionBodies(prompt: string, headerSource: string): string[] {
  const re = new RegExp(`${headerSource}([\\s\\S]*?)${SECTION_STOP}`, "g");
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(prompt)) !== null) {
    if (m[1]?.trim()) out.push(m[1].trim());
  }
  return out;
}

function extractSourceSegments(sourceText: string): {
  premise: string;
  subjectFacts: string;
  techniques: Array<{ title: string; content: string }>;
} {
  if (!sourceText.trim()) {
    return { premise: "", subjectFacts: "", techniques: [] };
  }
  const chunks = sourceText.split(/(?=\n?【[^】\n]+】\n)/).filter((s) => s.trim());
  const premiseParts: string[] = [];
  const factParts: string[] = [];
  const techniques: Array<{ title: string; content: string }> = [];

  for (const chunk of chunks) {
    const trimmed = chunk.trim();
    const heading = /^【([^】\n]+)】\n?([\s\S]*)$/.exec(trimmed);
    if (!heading) {
      premiseParts.push(trimmed);
      continue;
    }
    const title = heading[1].trim();
    const body = heading[2].trim();
    if (title === "已开启实况" || title.startsWith("命主实况")) {
      factParts.push(trimmed);
    } else if (
      title === "命盘" ||
      title === "事盘" ||
      title.startsWith("本轮案例") ||
      title.startsWith("双盘前提")
    ) {
      premiseParts.push(trimmed);
    } else if (!title.startsWith("以下技法因预算不足未纳入")) {
      techniques.push({ title, content: body });
    }
  }

  return {
    premise: premiseParts.join("\n\n"),
    subjectFacts: factParts.join("\n\n"),
    techniques,
  };
}

function resolveTechniqueDetails(
  context: AiSendContextResult,
  sourceTechniques: Array<{ title: string; content: string }>,
  externalLayers?: readonly ContextLayerSummary[],
): ContextLayerSummary[] {
  if (externalLayers?.some((l) => l.kind === "technique")) {
    return externalLayers.filter((l) => l.kind === "technique");
  }
  if (!context.sourceContextEnabled) return [];
  const layerStats = context.sourceBudget?.layerStats
    ? Object.values(context.sourceBudget.layerStats)
    : [];
  if (layerStats.length > 0) {
    return layerStats.map((stat) => {
      const route = resolveTechniqueRoute(stat.key || stat.title);
      return {
        id: `layer:technique:${stat.key}`,
        kind: "technique",
        title: stat.title,
        techniqueKey: stat.key,
        ...(route ? { anchor: anchorFromTechniqueRoute(route, { label: stat.title }) } : {}),
        status: stat.dropped ? "omitted" : stat.clipped ? "clipped" : "ready",
        rawChars: stat.rawChars,
        sentChars: stat.keptChars,
      };
    });
  }
  return sourceTechniques.map((item, idx) => {
    const route = resolveTechniqueRoute(item.title);
    return {
      id: `layer:technique:${route?.key || idx}`,
      kind: "technique",
      title: item.title,
      ...(route
        ? { techniqueKey: route.key, anchor: anchorFromTechniqueRoute(route, { label: item.title }) }
        : {}),
      status: "ready",
      rawChars: item.content.length,
      sentChars: item.content.length,
    };
  });
}

function buildOptionalRow(
  id: string,
  kind: DerivedContextLedgerRow["kind"],
  title: string,
  chars: number,
  readyDetail: string,
  omittedDetail: string,
): DerivedContextLedgerRow {
  return {
    id,
    kind,
    title,
    status: chars > 0 ? "ready" : "omitted",
    rawChars: chars,
    sentChars: chars,
    detail: chars > 0 ? readyDetail : omittedDetail,
  };
}

/**
 * 从 `AiSendContextResult` 精确推导全量 11 层（外加软件帮助与依据索引）的实发账目。
 * 由 `AiContextInspectorDrawer`、`AiSendContextPreview` 与 `OracleCommandBar` 共用，保证数字完全一致。
 */
export function deriveContextInspection(
  context: AiSendContextResult | null,
  options?: {
    externalLayers?: readonly ContextLayerSummary[];
    evidenceGuideCount?: number;
    evidenceGuideChars?: number;
  },
): DerivedContextInspection {
  if (!context) {
    const fallbackLayers = options?.externalLayers ? [...options.externalLayers] : [];
    return {
      layers: fallbackLayers,
      rows: fallbackLayers.map((l) => ({
        id: l.id,
        kind: l.kind,
        title: l.title,
        status: l.status,
        rawChars: l.rawChars,
        sentChars: l.sentChars,
        detail: l.excerpt,
      })),
      techniqueDetails: fallbackLayers.filter((l) => l.kind === "technique"),
      softwareHelpChars: 0,
      evidenceGuideChars: options?.evidenceGuideChars ?? 0,
      summaryChars: 0,
      materialCount: 0,
      hasPersonalStyle: false,
      hasPersonalization: false,
      hasMemory: false,
      hasBundlePrompt: false,
      hasSummary: false,
    };
  }

  const sys = context.systemPrompt || "";
  const base = context.baseSystemPrompt || "";
  const expertBaseChars = buildExpertSystemPrompt("").length;

  const personalStyleBody = matchSectionBody(base, new RegExp(`【用户采用的个人口径】\\n([\\s\\S]*?)${SECTION_STOP}`));
  const personalizationBody = matchSectionBody(base, new RegExp(`【用户个性化关注与观象上下文】\\n([\\s\\S]*?)${SECTION_STOP}`));
  const memoryBody = matchSectionBody(base, new RegExp(`【已确认的记忆[^】]*】\\n([\\s\\S]*?)${SECTION_STOP}`));
  const bundlePrompts = [
    ...matchAllSectionBodies(base, "【组合指令：[^】]+】\\n"),
    ...matchAllSectionBodies(base, "【本轮系统提示】\\n"),
    ...matchAllSectionBodies(base, "【本轮技能：[^】]+】\\n"),
  ];
  const bundlePromptChars = bundlePrompts.reduce((sum, text) => sum + text.length, 0);
  const summaryBody = matchSectionBody(base, new RegExp(`【此前对话摘要】\\n([\\s\\S]*?)${SECTION_STOP}`));
  const softwareHelpBody = matchSectionBody(sys, new RegExp(`【玄语软件帮助】[^\\n]*\\n([\\s\\S]*?)${SECTION_STOP}`));
  const evidenceGuideMatch = /\n\n本轮依据索引（均为请求中的资料）。[\s\S]*$/.exec(sys);
  const evidenceGuideChars = options?.evidenceGuideChars ?? (evidenceGuideMatch ? evidenceGuideMatch[0].length : 0);

  const sourceSegs = context.sourceContextEnabled
    ? extractSourceSegments(context.sourceText)
    : { premise: "", subjectFacts: "", techniques: [] };

  const techniqueDetails = resolveTechniqueDetails(context, sourceSegs.techniques, options?.externalLayers);
  const techRawChars =
    context.sourceBudget?.rawChars ?? techniqueDetails.reduce((sum, item) => sum + item.rawChars, 0);
  const techSentChars = context.sourceContextEnabled ? context.techniqueChars : 0;
  const hasClippedTech =
    (context.sourceBudget?.clipped.length ?? 0) > 0 || techniqueDetails.some((item) => item.status === "clipped");
  const hasOmittedTech =
    (context.sourceBudget?.omitted.length ?? 0) > 0 || techniqueDetails.some((item) => item.status === "omitted");
  const techAggregateStatus: ContextLayerSummary["status"] = !context.sourceContextEnabled
    ? "disabled"
    : techSentChars === 0 && techRawChars === 0
      ? "omitted"
      : hasClippedTech || hasOmittedTech
        ? "clipped"
        : "ready";

  const templateChars =
    (context.template?.renderedChars ?? 0) +
    (context.referenceTemplates || []).reduce((sum, item) => sum + item.renderedChars, 0);
  const templateNames = [
    context.template?.name,
    ...(context.referenceTemplates || []).map((item) => item.name),
  ].filter(Boolean);

  const historySentChars = context.history.chars + summaryBody.length;
  const historyStatus: ContextLayerSummary["status"] =
    context.history.droppedCount > 0
      ? "clipped"
      : context.history.count > 0 || summaryBody.length > 0
        ? "ready"
        : "omitted";

  const mat = context.material;
  const matStatus: ContextLayerSummary["status"] = mat.disabledBySetting
    ? "disabled"
    : mat.enabledCount === 0 || mat.injectedCount === 0
      ? "omitted"
      : mat.truncated || mat.skippedByLimit > 0
        ? "clipped"
        : "ready";

  const subjectFactsClipped = Boolean(context.sourceBudget?.clipped.includes("命主事实"));
  const premiseClipped = Boolean(context.sourceBudget?.clipped.includes("案例前提"));

  const summaryRows: DerivedContextLedgerRow[] = [
    {
      id: "layer:expert-base",
      kind: "expert-base",
      title: "基础设定与推演规则",
      status: "ready",
      rawChars: expertBaseChars,
      sentChars: expertBaseChars,
      detail: "核心推演准则与事实边界约束",
    },
    {
      id: "layer:chart-premise",
      kind: "chart-premise",
      title: "命盘前提",
      status: !context.sourceContextEnabled
        ? "disabled"
        : sourceSegs.premise.length > 0
          ? premiseClipped ? "clipped" : "ready"
          : "omitted",
      rawChars: sourceSegs.premise.length,
      sentChars: sourceSegs.premise.length,
      detail: sourceSegs.premise ? "已附带命主/事盘基础坐标与生辰前提" : "当前未关联命盘或无前提段落",
    },
    {
      id: "layer:technique-aggregate",
      kind: "technique",
      title: "命盘与技法分段明细",
      status: techAggregateStatus,
      rawChars: techRawChars,
      sentChars: techSentChars,
      detail: !context.sourceContextEnabled
        ? "已在设置中关闭附带命盘"
        : techniqueDetails.length > 0
          ? `共 ${techniqueDetails.length} 项分段${hasClippedTech ? " · 含裁剪" : ""}${hasOmittedTech ? " · 含超预算未纳入" : ""}`
          : techSentChars > 0
            ? "已附带本轮实算盘面"
            : "暂无已计算技法内容",
    },
    {
      id: "layer:subject-facts",
      kind: "subject-facts",
      title: "命主实况",
      status: !context.sourceContextEnabled
        ? "disabled"
        : sourceSegs.subjectFacts.length > 0
          ? subjectFactsClipped ? "clipped" : "ready"
          : "omitted",
      rawChars: sourceSegs.subjectFacts.length,
      sentChars: sourceSegs.subjectFacts.length,
      detail: sourceSegs.subjectFacts ? "命主本人已开启的补充实况" : "未开启或暂无命主实况",
    },
    {
      id: "layer:materials",
      kind: "materials",
      title: "本机资料",
      status: matStatus,
      rawChars: mat.rawChars,
      sentChars: mat.injectedChars,
      detail: mat.disabledBySetting
        ? "已在设置中关闭附带本机资料"
        : `启用 ${mat.enabledCount} 份，实发 ${mat.injectedCount} 份${mat.skippedByLimit ? `（${mat.skippedByLimit} 份超出每轮份数上限）` : ""}`,
    },
    buildOptionalRow("layer:memory", "memory", "已确认记忆", memoryBody.length, "本机已确认记忆（排盘冲突时以排盘为准）", "暂无已确认记忆"),
    buildOptionalRow("layer:personal-style", "personal-style", "个人口径", personalStyleBody.length, "已应用个人解读口径设定", "未设定个人口径"),
    buildOptionalRow("layer:personalization", "personalization", "观象关注", personalizationBody.length, "包含当前观象焦点与语气偏好", "使用默认观象偏好"),
    buildOptionalRow("layer:bundle-prompt", "bundle-prompt", "组合 / 单轮提示", bundlePromptChars, `共 ${bundlePrompts.length} 段自定义或技能指令`, "无附加组合或单轮指令"),
    buildOptionalRow("layer:template", "template", "提示词模版", templateChars, templateNames.join("、"), "未启用模版"),
    {
      id: "layer:history",
      kind: "history",
      title: "历史对话与压缩摘要",
      status: historyStatus,
      rawChars: historySentChars,
      sentChars: historySentChars,
      detail:
        context.history.count > 0 || summaryBody.length > 0
          ? `携带 ${context.history.count} 条历史${context.history.droppedCount > 0 ? `（裁剪 ${context.history.droppedCount} 条）` : ""}${summaryBody.length > 0 ? ` · 含压缩摘要 ${summaryBody.length} 字` : ""}`
          : "首轮对话，无历史记录",
    },
    buildOptionalRow("layer:software-help", "software-help", "软件帮助", softwareHelpBody.length, "按提问自动附带本机操作说明", "本轮未触发软件帮助"),
    {
      id: "layer:evidence-guide",
      kind: "evidence-guide",
      title: "依据索引",
      status: evidenceGuideChars > 0 || (options?.evidenceGuideCount ?? 0) > 0 ? "ready" : "omitted",
      rawChars: evidenceGuideChars,
      sentChars: evidenceGuideChars,
      detail:
        evidenceGuideChars > 0 || (options?.evidenceGuideCount ?? 0) > 0
          ? `随实算数据与资料自动生成可核对索引${options?.evidenceGuideCount ? `（${options.evidenceGuideCount} 条）` : ""}`
          : "发送时若包含实算或资料块将自动附带参考编号",
    },
  ];

  const layers: ContextLayerSummary[] = [
    ...summaryRows
      .filter(
        (row): row is DerivedContextLedgerRow & { kind: ContextLayerKind } =>
          row.kind !== "software-help" &&
          row.kind !== "evidence-guide" &&
          row.id !== "layer:technique-aggregate",
      )
      .map((row) => ({
        id: row.id,
        kind: row.kind,
        title: row.title,
        status: row.status,
        rawChars: row.rawChars,
        sentChars: row.sentChars,
        ...(row.detail ? { excerpt: row.detail } : {}),
      })),
    ...techniqueDetails,
  ];

  return {
    layers,
    rows: summaryRows,
    techniqueDetails,
    softwareHelpChars: softwareHelpBody.length,
    evidenceGuideChars,
    summaryChars: summaryBody.length,
    materialCount: mat.injectedCount,
    hasPersonalStyle: personalStyleBody.length > 0,
    hasPersonalization: personalizationBody.length > 0,
    hasMemory: memoryBody.length > 0,
    hasBundlePrompt: bundlePromptChars > 0,
    hasSummary: summaryBody.length > 0,
  };
}

export function formatContextStatusBadge(status: DerivedContextLedgerRow["status"]): {
  label: string;
  variant: "success" | "warning" | "secondary";
} {
  if (status === "ready") return { label: "已送入", variant: "success" };
  if (status === "clipped") return { label: "已裁剪", variant: "warning" };
  return { label: "跳过", variant: "secondary" };
}
