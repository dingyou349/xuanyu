import {
  describeReasoningEffort,
  isOpenAIReasoningModel,
  type AiMode,
  type ChatMessage,
} from "../../aiModelService";
import {
  buildAiSendContext,
  renderPromptTemplate,
  type AiSendContextResult,
  type AiTemplateVariable,
} from "../aiSendContext";
import type { AgentConversationTurn, OrchestrationResult } from "../agent/types";
import type {
  AiAdvancedSettings,
  AiLocalMaterial,
  AiPromptTemplate,
  AiWorkspaceBundle,
} from "../aiWorkspaceStore";
import { mainlineMessages } from "../aiReview";
import { resolveMountReferences } from "../mountReferences";
import type { readModelRouting } from "../modelRouting";
import { composePersonalStyle, styleSubjectKey } from "../personalStyleLayers";
import type { PersonalStyleSettings } from "../personalStyle";
import { subjectFactsSendText } from "../subjectFacts";
import { messagesAfterCompact, type CompactSummary } from "../utilityTasks";
import { DEFAULT_TECHNIQUE_KEYS, SUPPORTED_TECHNIQUES } from "../../aiTechniqueContext";
import type { Chart } from "../../types";

export interface HubContextPreviewInput {
  userPrompt: string;
  orchestration: OrchestrationResult | null;
  chartContextText?: string;
  budgetSource?: import("../mountBudget").MountBudgetSource;
  turns: AgentConversationTurn[];
  storedMessages?: ChatMessage[];
  modelLabel: string;
  aiMode?: AiMode;
  extraDirectiveText?: string;
  advancedSettings: AiAdvancedSettings;
  routingRead: ReturnType<typeof readModelRouting>;
  materials: AiLocalMaterial[];
  bundles?: AiWorkspaceBundle[];
  templates?: AiPromptTemplate[];
  mountReferenceIds?: string[] | null;
  sessionSystemPrompt?: string;
  compact?: CompactSummary | null;
  subjectFactsSelf?: Chart | null;
  subjectFactsPartner?: Chart | null;
  activeTemplate: AiPromptTemplate | null;
  memoryPromptText: string;
  personalStyle: PersonalStyleSettings;
  bundlePrompt: { name: string; text: string } | null;
}

export function computeHubSendContextPreview(params: HubContextPreviewInput): {
  context: AiSendContextResult | null;
  error: string | null;
  samplingSummary: string;
  previewVariables: Record<AiTemplateVariable, string>;
  resolvedReferences: ReturnType<typeof resolveMountReferences>;
} {
  const {
    userPrompt,
    orchestration,
    chartContextText,
    budgetSource,
    turns,
    storedMessages,
    modelLabel,
    aiMode = "custom",
    extraDirectiveText,
    advancedSettings: s,
    routingRead,
    materials,
    bundles = [],
    templates = [],
    mountReferenceIds = null,
    sessionSystemPrompt,
    compact = null,
    subjectFactsSelf = null,
    subjectFactsPartner = null,
    activeTemplate,
    memoryPromptText,
    personalStyle,
    bundlePrompt,
  } = params;

  const computedFacts = orchestration
    ? orchestration.groundedFacts.filter((f) => f.status === "computed")
    : [];
  const orchestrationText = computedFacts
    .map((f) => `${f.label}：${f.detail?.trim() || f.summary}`)
    .join("\n\n");
  const techniqueText = [orchestrationText, chartContextText?.trim() || ""]
    .filter(Boolean)
    .join("\n\n");
  const effectiveBudgetSource =
    budgetSource ??
    (computedFacts.length > 0
      ? {
          prefix: chartContextText?.trim() || "",
          layers: computedFacts.map((f) => ({
            key: f.key,
            title: f.label,
            content: f.detail?.trim() || f.summary,
          })),
        }
      : undefined);

  const resolvedReferences = resolveMountReferences(mountReferenceIds, materials, bundles, templates);
  const rawConversationMessages: ChatMessage[] =
    storedMessages?.length && turns.length > 0
      ? mainlineMessages(storedMessages)
      : turns.flatMap((turn) => {
          const rows: ChatMessage[] = [
            { id: `${turn.id}-u`, role: "user", content: turn.query, createdAt: turn.createdAt },
          ];
          if (turn.markdown) {
            rows.push({
              id: `${turn.id}-a`,
              role: "assistant",
              content: turn.markdown,
              createdAt: turn.createdAt,
            });
          }
          return rows;
        });
  const conversationMessages = messagesAfterCompact(rawConversationMessages, compact);
  const subjectFactsText = subjectFactsSendText(subjectFactsSelf, subjectFactsPartner);

  const finalRoute = routingRead.valid ? routingRead.state.routes.final : undefined;
  const effectiveModel = finalRoute?.model || modelLabel;
  const effectiveThinking = finalRoute?.thinkingLevel || s.thinkingLevel;
  const effectiveTemp = finalRoute?.temperature ?? s.temperature;
  const parts: string[] = [];
  if (aiMode === "custom" && effectiveThinking !== "default") {
    parts.push(`思考档 ${describeReasoningEffort(effectiveModel, effectiveThinking)}`);
  }
  if (isOpenAIReasoningModel(effectiveModel) && effectiveThinking !== "off") {
    parts.push("不发送温度及 top_p");
  } else {
    if (effectiveTemp !== null) parts.push(`温度:${effectiveTemp}`);
    if (s.topP !== null) parts.push(`top_p:${s.topP}`);
  }
  if (s.jsonOutput) parts.push("JSON");

  const combinedBundlePrompt =
    bundlePrompt && extraDirectiveText
      ? {
          name: `${bundlePrompt.name} + 技能指令`,
          text: `${bundlePrompt.text}\n\n${extraDirectiveText}`,
        }
      : extraDirectiveText
        ? { name: "技能指令", text: extraDirectiveText }
        : bundlePrompt;

  let context: AiSendContextResult | null = null;
  let error: string | null = null;
  try {
    context = buildAiSendContext({
      userPrompt: userPrompt.trim(),
      techniqueText,
      techniqueSource: effectiveBudgetSource,
      materials: resolvedReferences.materials,
      conversationMessages,
      settings: s,
      model: effectiveModel,
      template: activeTemplate,
      referenceTemplates: resolvedReferences.templates,
      referenceBundlePrompts: resolvedReferences.prompts,
      sessionSystemPrompt,
      conversationSummary: compact?.summary,
      subjectFactsText,
      memoryText: memoryPromptText || undefined,
      personalStyle: personalStyle.enabled ? personalStyle.text : undefined,
      bundlePrompt: combinedBundlePrompt,
    });
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  const previewVariables: Record<AiTemplateVariable, string> = {
    user_prompt: userPrompt.trim() || "（示例）请分析我的命盘与当前运势",
    source_context: context?.sourceText || techniqueText || "（当前未挂载盘面上下文）",
    retrieved_context: context?.material.text || "",
    conversation_history: conversationMessages
      .map((m) => `[${m.role}] ${m.content.slice(0, 200)}`)
      .join("\n"),
    system_prompt: context?.baseSystemPrompt || "",
  };

  return {
    context,
    error,
    samplingSummary: parts.join(" · "),
    previewVariables,
    resolvedReferences,
  };
}

export function buildHubExtraSystemPrompt(params: {
  attachment: { name: string; content: string } | null;
  personalStyle: PersonalStyleSettings;
  memoryPromptText: string;
  bundlePrompt: { name: string; text: string } | null;
  referenceBundlePrompts?: { name: string; text: string }[];
  referenceTemplates?: AiPromptTemplate[];
  sessionSystemPrompt?: string;
  conversationSummary?: string;
  subjectFactsText?: string;
  activeTemplate: AiPromptTemplate | null;
  previewVariables: Record<AiTemplateVariable, string>;
  materialText?: string;
  chartContextText?: string;
  skillDirectiveText?: string;
}): string | undefined {
  const {
    attachment,
    personalStyle,
    memoryPromptText,
    bundlePrompt,
    referenceBundlePrompts,
    referenceTemplates,
    sessionSystemPrompt,
    conversationSummary,
    subjectFactsText,
    activeTemplate,
    previewVariables,
    materialText,
    chartContextText,
    skillDirectiveText,
  } = params;
  const sections: string[] = [];
  if (chartContextText?.trim()) {
    sections.push(`【当前挂载盘面与技法实算】\n${chartContextText.trim()}`);
  }
  if (subjectFactsText?.trim()) {
    sections.push(subjectFactsText.trim());
  }
  if (attachment) {
    sections.push(`【用户附带参考文本：${attachment.name}】\n${attachment.content.slice(0, 6000)}`);
  }
  if (personalStyle.enabled && personalStyle.text.trim()) {
    sections.push(`【用户采用的个人口径】\n${personalStyle.text.trim()}`);
  }
  if (memoryPromptText.trim()) {
    sections.push(`【已确认的记忆（本机；与排盘数据冲突时以排盘为准）】\n${memoryPromptText.trim()}`);
  }
  if (bundlePrompt?.text.trim()) {
    sections.push(`【组合指令：${bundlePrompt.name}】\n${bundlePrompt.text.trim()}`);
  }
  for (const prompt of referenceBundlePrompts || []) {
    if (prompt.text.trim()) {
      sections.push(`【组合指令：${prompt.name}】\n${prompt.text.trim()}`);
    }
  }
  if (sessionSystemPrompt?.trim()) {
    sections.push(`【本轮系统提示】\n${sessionSystemPrompt.trim()}`);
  }
  if (conversationSummary?.trim()) {
    sections.push(`【此前对话摘要】\n${conversationSummary.trim()}`);
  }
  if (skillDirectiveText?.trim()) {
    sections.push(skillDirectiveText.trim());
  }
  if (materialText?.trim()) {
    sections.push(`【本机资料库（仅本机，已按预算注入）】\n${materialText.trim()}`);
  }
  for (const tpl of referenceTemplates || []) {
    try {
      const rendered = renderPromptTemplate(tpl.content, previewVariables);
      sections.push(`【本轮提示词模版：${tpl.name}】\n${rendered.text}`);
    } catch {
      // ignore invalid reference template in server fallback
    }
  }
  if (activeTemplate) {
    try {
      const rendered = renderPromptTemplate(activeTemplate.content, previewVariables);
      sections.push(`【本轮提示词模版：${activeTemplate.name}】\n${rendered.text}`);
    } catch {
      // Template error already surfaced by AiSendContextPreview
    }
  }
  return sections.length ? sections.join("\n\n") : undefined;
}

export function resolveHubEffectivePersonalStyle(params: {
  personalStyle: PersonalStyleSettings;
  layers: import("../personalStyleLayers").PersonalStyleLayers;
  chart?: Chart | null;
  chartIdentity?: { id: string; name: string } | null;
  selectedTechniqueKeys: string[];
  sessionPersona?: string;
}): PersonalStyleSettings {
  const { personalStyle, layers, chart, chartIdentity, selectedTechniqueKeys, sessionPersona } = params;
  if (!personalStyle.enabled) return personalStyle;
  const subjectId = chart?.id || chartIdentity?.id || "";
  const subjectKind = chart?.recordType === "case" ? "case" : "chart";
  const subjectKey = subjectId ? styleSubjectKey(subjectId, subjectKind) : "";
  const subjectTitle = chart?.name || chartIdentity?.name || "";
  const techKeys = selectedTechniqueKeys.length > 0 ? selectedTechniqueKeys : DEFAULT_TECHNIQUE_KEYS;
  const techniques = techKeys.map((key) => ({
    key,
    name: SUPPORTED_TECHNIQUES.find((t) => t.key === key)?.name || key,
  }));
  const composed = composePersonalStyle(personalStyle.text, layers, {
    subjectKey,
    subjectTitle,
    techniques,
    sessionText: sessionPersona || "",
  });
  return { ...personalStyle, text: composed };
}
