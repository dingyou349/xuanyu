/**
 * AI 流式对话的发送上下文构建器。
 *
 * 预览与真实发送必须调用同一个函数，避免“预览说一套、请求发另一套”。
 * 这里只做纯计算，不读写 localStorage，也不发起网络请求。
 */

import { buildExpertSystemPrompt } from "../aiTechniqueContext";
import type { ChatMessage } from "../aiModelService";
import { historyMessageContent, selectHistory } from "./aiHistoryWindow";
import {
  budgetMountSource,
  mountBudgetForModel,
  type MountBudgetResult,
  type MountBudgetSource,
} from "./mountBudget";
import type { ContextLayerSummary } from "./provenanceContracts";
import {
  sanitizeAdvancedSettings,
  type AiAdvancedSettings,
  type AiLocalMaterial,
  type AiPromptTemplate,
} from "./aiWorkspaceStore";
import {
  buildMaterialContext,
  renderPromptTemplate,
  TEMPLATE_SAMPLE_VALUES,
  TEMPLATE_VARIABLE_LABELS,
  TEMPLATE_VARIABLES,
  type AiMaterialInjectionItem,
  type AiMaterialInjectionResult,
  type AiTemplateVariable,
  type TemplateRenderResult,
} from "./aiSendContextTemplates";
import { buildSendContextLayers } from "./aiSendContextLayers";

export {
  buildMaterialContext,
  renderPromptTemplate,
  TEMPLATE_SAMPLE_VALUES,
  TEMPLATE_VARIABLE_LABELS,
  TEMPLATE_VARIABLES,
};
export type {
  AiMaterialInjectionItem,
  AiMaterialInjectionResult,
  AiTemplateVariable,
  TemplateRenderResult,
};

export interface BuildTemplateVariablesInput {
  userPrompt: string;
  /** 当前命盘 / 技法上下文全文。 */
  techniqueText: string;
  /** Complete source layers, used to distribute the send budget fairly. */
  techniqueSource?: MountBudgetSource;
  materials: AiLocalMaterial[];
  conversationMessages: ChatMessage[];
  settings: AiAdvancedSettings;
  /** 当前发送模型，仅用于估算历史窗口预算。 */
  model?: string;
  /** Explicit per-chart opt-in facts; computed from the same snapshot as send. */
  subjectFactsText?: string;
  conversationSummary?: string;
  personalStyle?: string;
  personalizationDirective?: string;
  memoryText?: string;
  bundlePrompt?: { name: string; text: string } | null;
  referenceBundlePrompts?: { name: string; text: string }[];
  sessionSystemPrompt?: string;
  skillDirective?: { name: string; text: string } | null;
}

export interface BuiltTemplateVariables {
  values: Record<AiTemplateVariable, string>;
  material: AiMaterialInjectionResult;
  baseSystemPrompt: string;
  sourceText: string;
  sourceBudget: MountBudgetResult | null;
  historyMessages: ChatMessage[];
  historySelection: ReturnType<typeof selectHistory>;
  historyText: string;
  techniqueChars: number;
  /** 清洗后的真实生效设置（超出范围的值会按进阶上限收敛）。 */
  settings: AiAdvancedSettings;
}

const HISTORY_CONTENT_CHAR_LIMIT = 600;

export function buildPromptTemplateVariables(
  input: BuildTemplateVariablesInput,
): BuiltTemplateVariables {
  // 预算 / 条数 / 份数都以清洗后的值为准，保证预览、实发与持久化口径一致。
  const settings = sanitizeAdvancedSettings(input.settings);
  const sourceBudget = settings.sourceContextInjectionEnabled
    ? budgetMountSource(
        input.techniqueSource || { prefix: input.techniqueText || "", layers: [] },
        input.subjectFactsText || "",
        Math.max(
          0,
          (settings.mountBudgetChars ?? mountBudgetForModel(input.model)) -
            buildExpertSystemPrompt("").length,
        ),
      )
    : null;
  const sourceText = sourceBudget?.text || "";
  let baseSystemPrompt = buildExpertSystemPrompt(
    settings.sourceContextInjectionEnabled
      ? sourceText
      : "（用户已在进阶设置中关闭命盘 / 技法上下文注入）",
  );
  if (input.personalStyle?.trim()) {
    baseSystemPrompt += `\n\n【用户采用的个人口径】\n${input.personalStyle.trim().slice(0, 6000)}`;
  }
  if (input.personalizationDirective?.trim()) {
    baseSystemPrompt += `\n\n【用户个性化关注与观象上下文】\n${input.personalizationDirective.trim().slice(0, 3000)}`;
  }
  if (input.memoryText?.trim()) {
    baseSystemPrompt += `\n\n【已确认的记忆（本机；与排盘数据冲突时以排盘为准）】\n${input.memoryText.trim().slice(0, 1500)}`;
  }
  if (input.bundlePrompt?.text.trim()) {
    baseSystemPrompt += `\n\n【组合指令：${input.bundlePrompt.name.slice(0, 120)}】\n${input.bundlePrompt.text.trim().slice(0, 6000)}`;
  }
  for (const prompt of input.referenceBundlePrompts || []) {
    if (
      prompt.text.trim() &&
      !(input.bundlePrompt?.name === prompt.name && input.bundlePrompt.text === prompt.text)
    ) {
      baseSystemPrompt += `\n\n【组合指令：${prompt.name.slice(0, 120)}】\n${prompt.text.trim().slice(0, 6000)}`;
    }
  }
  if (input.sessionSystemPrompt?.trim()) {
    baseSystemPrompt += `\n\n【本轮系统提示】\n${input.sessionSystemPrompt.trim().slice(0, 6000)}`;
  }
  if (input.skillDirective?.text.trim()) {
    baseSystemPrompt += `\n\n【本轮技能：${input.skillDirective.name.slice(0, 120)}】\n${input.skillDirective.text.trim().slice(0, 8200)}`;
  }
  if (input.conversationSummary?.trim()) {
    baseSystemPrompt += `\n\n【此前对话摘要】\n${input.conversationSummary.trim().slice(0, 8000)}`;
  }

  const material = buildMaterialContext(input.materials, {
    enabled: settings.materialInjectionEnabled,
    budgetChars: settings.materialBudgetChars,
    maxMaterials: settings.maxMaterialsPerSend,
  });

  const historySelection = selectHistory(
    Array.isArray(input.conversationMessages) ? input.conversationMessages : [],
    input.userPrompt || "",
    settings,
    input.model,
  );
  const historyMessages = historySelection.messages;

  const historyText = historyMessages
    .map(
      (message) =>
        `[${message.role}] ${historyMessageContent(message, settings.sourceContextInjectionEnabled).slice(0, HISTORY_CONTENT_CHAR_LIMIT)}`,
    )
    .join("\n");

  return {
    values: {
      user_prompt: input.userPrompt || "",
      source_context: sourceText,
      retrieved_context: material.text,
      conversation_history: historyText,
      system_prompt: baseSystemPrompt,
    },
    material,
    baseSystemPrompt,
    sourceText,
    sourceBudget,
    historyMessages,
    historySelection,
    historyText,
    techniqueChars: sourceText.length,
    settings,
  };
}

export interface AiTemplateInjectionReport {
  id: string;
  name: string;
  variablesUsed: AiTemplateVariable[];
  renderedChars: number;
  sectionChars: number;
}

export type AiRequestMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export interface AiSendContextResult {
  messages: AiRequestMessage[];
  systemPrompt: string;
  baseSystemPrompt: string;
  userPrompt: string;
  material: AiMaterialInjectionResult;
  template: AiTemplateInjectionReport | null;
  referenceTemplates: AiTemplateInjectionReport[];
  history: {
    count: number;
    chars: number;
    limit: number;
    mode: AiAdvancedSettings["historyMode"];
    droppedCount: number;
    budget: number | null;
    estimatedTokens: number;
  };
  /** Exact current source text included in the system prompt, after the injection setting is applied. */
  sourceText: string;
  sourceBudget: MountBudgetResult | null;
  sourceContextEnabled: boolean;
  /** Full 11-layer transparent context accounting shared by pre-send inspector & turn provenance. */
  contextLayers: ContextLayerSummary[];
  techniqueChars: number;
  systemChars: number;
  totalChars: number;
}

export interface BuildAiSendContextInput extends BuildTemplateVariablesInput {
  template: AiPromptTemplate | null;
  referenceTemplates?: AiPromptTemplate[];
  softwareHelp?: string;
}

/**
 * 真实发送与发送前预览共用的唯一上下文构建入口。
 *
 * 模版渲染失败会抛错（由调用方明确展示），不会静默丢弃模版内容。
 */
export function buildAiSendContext(input: BuildAiSendContextInput): AiSendContextResult {
  const built = buildPromptTemplateVariables(input);

  let systemPrompt = built.baseSystemPrompt;
  if (input.softwareHelp) {
    systemPrompt += `\n\n【玄语软件帮助】依据以下本机操作手册回答软件用法，勿编造功能。\n${input.softwareHelp}`;
  }
  if (built.material.text) {
    systemPrompt += `\n\n【本机资料库（仅本机，已按预算注入）】\n${built.material.text}`;
  }

  let template: AiTemplateInjectionReport | null = null;
  if (input.template) {
    const rendered = renderPromptTemplate(input.template.content, built.values);
    const section = `\n\n【本轮提示词模版：${input.template.name}】\n${rendered.text}`;
    systemPrompt += section;
    template = {
      id: input.template.id,
      name: input.template.name,
      variablesUsed: rendered.variablesUsed,
      renderedChars: rendered.text.length,
      sectionChars: section.length,
    };
  }

  const referenceTemplates: AiTemplateInjectionReport[] = [];
  const templateIds = new Set(input.template ? [input.template.id] : []);
  for (const item of input.referenceTemplates || []) {
    if (templateIds.has(item.id)) continue;
    templateIds.add(item.id);
    const rendered = renderPromptTemplate(item.content, built.values);
    const section = `\n\n【组合模版：${item.name}】\n${rendered.text}`;
    systemPrompt += section;
    referenceTemplates.push({
      id: item.id,
      name: item.name,
      variablesUsed: rendered.variablesUsed,
      renderedChars: rendered.text.length,
      sectionChars: section.length,
    });
  }

  const messages: AiRequestMessage[] = [
    { role: "system", content: systemPrompt },
    ...built.historyMessages.map((message) => ({
      role: message.role as "user" | "assistant",
      content: historyMessageContent(message, built.settings.sourceContextInjectionEnabled),
    })),
    { role: "user", content: input.userPrompt },
  ];

  const historyChars = built.historyMessages.reduce(
    (sum, message) =>
      sum + historyMessageContent(message, built.settings.sourceContextInjectionEnabled).length,
    0,
  );
  const rawHistoryChars = (Array.isArray(input.conversationMessages) ? input.conversationMessages : []).reduce(
    (sum, message) =>
      sum + historyMessageContent(message, built.settings.sourceContextInjectionEnabled).length,
    0,
  );
  const contextLayers = buildSendContextLayers(
    input,
    built,
    template,
    referenceTemplates,
    rawHistoryChars,
    historyChars,
  );

  return {
    messages,
    systemPrompt,
    baseSystemPrompt: built.baseSystemPrompt,
    userPrompt: input.userPrompt,
    material: built.material,
    template,
    referenceTemplates,
    history: {
      count: built.historyMessages.length,
      chars: historyChars,
      limit: built.settings.historyMessageLimit,
      mode: built.settings.historyMode,
      droppedCount: built.historySelection.droppedCount,
      budget: built.historySelection.budget,
      estimatedTokens: built.historySelection.estimatedTokens,
    },
    sourceText: built.sourceText,
    sourceBudget: built.sourceBudget,
    sourceContextEnabled: built.settings.sourceContextInjectionEnabled,
    contextLayers,
    techniqueChars: built.techniqueChars,
    systemChars: systemPrompt.length,
    totalChars: messages.reduce((sum, message) => sum + message.content.length, 0),
  };
}
