/**
 * AI 流式对话的发送上下文构建器。
 *
 * 预览与真实发送必须调用同一个函数，避免“预览说一套、请求发另一套”。
 * 这里只做纯计算，不读写 localStorage，也不发起网络请求。
 */

import { buildExpertSystemPrompt } from "../aiTechniqueContext";
import type { ChatMessage } from "../aiModelService";
import { historyMessageContent, selectHistory } from "./aiHistoryWindow";
import { budgetMountSource, mountBudgetForModel, type MountBudgetResult, type MountBudgetSource } from './mountBudget';
import {
  sanitizeAdvancedSettings,
  type AiAdvancedSettings,
  type AiLocalMaterial,
  type AiPromptTemplate,
} from "./aiWorkspaceStore";

export const TEMPLATE_VARIABLES = [
  "user_prompt",
  "source_context",
  "retrieved_context",
  "conversation_history",
  "system_prompt",
] as const;

export type AiTemplateVariable = (typeof TEMPLATE_VARIABLES)[number];

export const TEMPLATE_VARIABLE_LABELS: Record<AiTemplateVariable, string> = {
  user_prompt: "本轮用户问题",
  source_context: "当前命盘 / 技法上下文",
  retrieved_context: "本次注入的本机资料（已按预算截断）",
  conversation_history: "最近对话历史",
  system_prompt: "系统提示词（不含本轮资料与模版）",
};

export const TEMPLATE_SAMPLE_VALUES: Record<AiTemplateVariable, string> = {
  user_prompt: "（示例）请分析我的命盘与当前运势",
  source_context: "（示例）命盘与技法上下文",
  retrieved_context: "（示例）本机资料片段",
  conversation_history: "[user] 上一轮问题\n[assistant] 上一轮回答",
  system_prompt: "（示例）系统提示",
};

const TEMPLATE_VARIABLE_SET = new Set<string>(TEMPLATE_VARIABLES);
const VARIABLE_LIST_TEXT = TEMPLATE_VARIABLES.map((key) => `{{${key}}}`).join("、");

export interface TemplateRenderResult {
  text: string;
  variablesUsed: AiTemplateVariable[];
}

/**
 * 严格解析模版变量。
 *
 * - 只接受 {{user_prompt}} 等已登记变量（允许 {{ name }} 形式的花括号内空格）。
 * - 未知变量、空变量、未闭合的 `{{`、多余的 `}}` 一律抛错，绝不静默回落原文。
 * - 关闭 HTML 转义：模版最终进入 system prompt 纯文本，不做网页渲染。
 */
export function renderPromptTemplate(
  source: string,
  values: Partial<Record<AiTemplateVariable, string>>,
): TemplateRenderResult {
  const text = String(source ?? "");
  if (!text.trim()) {
    throw new Error("模版内容不能为空");
  }

  const used = new Set<AiTemplateVariable>();
  let cursor = 0;
  let rendered = "";

  while (cursor < text.length) {
    const open = text.indexOf("{{", cursor);
    const strayClose = text.indexOf("}}", cursor);

    if (open < 0) {
      const rest = text.slice(cursor);
      if (strayClose >= 0) {
        throw new Error(`模版语法错误：第 ${strayClose + 1} 个字符处存在多余的 "}}"`);
      }
      rendered += rest;
      break;
    }

    if (strayClose >= 0 && strayClose < open) {
      throw new Error(`模版语法错误：第 ${strayClose + 1} 个字符处存在多余的 "}}"`);
    }

    rendered += text.slice(cursor, open);

    const close = text.indexOf("}}", open + 2);
    if (close < 0) {
      throw new Error(`模版语法错误：第 ${open + 1} 个字符处的 "{{" 未闭合`);
    }

    const rawName = text.slice(open + 2, close);
    const name = rawName.trim();
    if (!name) {
      throw new Error("模版语法错误：存在空的 {{}} 变量");
    }
    if (name.includes("{") || name.includes("}")) {
      throw new Error(`模版语法错误：变量 {{${name}}} 内不能再包含花括号`);
    }
    if (!TEMPLATE_VARIABLE_SET.has(name)) {
      throw new Error(`模版变量不受支持：{{${name}}}；可用变量：${VARIABLE_LIST_TEXT}`);
    }

    const variable = name as AiTemplateVariable;
    used.add(variable);
    rendered += values[variable] ?? "";
    cursor = close + 2;
  }

  return { text: rendered, variablesUsed: [...used] };
}

export interface AiMaterialInjectionItem {
  id: string;
  name: string;
  rawChars: number;
  injectedChars: number;
  truncated: boolean;
}

export interface AiMaterialInjectionResult {
  enabledCount: number;
  injectedCount: number;
  skippedByLimit: number;
  emptyCount: number;
  rawChars: number;
  injectedChars: number;
  budgetChars: number;
  truncated: boolean;
  disabledBySetting: boolean;
  text: string;
  items: AiMaterialInjectionItem[];
}

export const MATERIAL_TRUNCATION_MARKER =
  "\n\n【提示：本机资料已达本轮字符预算，后续内容被截断】";

/**
 * 把启用的本机资料拼成受预算约束的上下文块。
 *
 * 预算按最终写入 system prompt 的字符数计算（含资料标题、分隔符与截断提示）；
 * 超预算时按顺序裁剪，绝不发出“预览显示 2000 字、实际发了 5000 字”的账。
 */
export function buildMaterialContext(
  materials: AiLocalMaterial[],
  options: { enabled: boolean; budgetChars: number; maxMaterials: number },
): AiMaterialInjectionResult {
  const enabledMaterials = (Array.isArray(materials) ? materials : []).filter(
    (item) => item && item.enabled,
  );
  const nonEmpty = enabledMaterials.filter((item) => item.content.trim().length > 0);
  const emptyCount = enabledMaterials.length - nonEmpty.length;
  const budgetChars = Math.max(0, Math.floor(Number(options.budgetChars) || 0));
  const maxMaterials = Math.max(1, Math.floor(Number(options.maxMaterials) || 1));
  const rawChars = nonEmpty.reduce((sum, item) => sum + item.content.trim().length, 0);

  if (!options.enabled) {
    return {
      enabledCount: enabledMaterials.length,
      injectedCount: 0,
      skippedByLimit: 0,
      emptyCount,
      rawChars,
      injectedChars: 0,
      budgetChars,
      truncated: false,
      disabledBySetting: true,
      text: "",
      items: [],
    };
  }

  const selected = nonEmpty.slice(0, maxMaterials);
  const skippedByLimit = nonEmpty.length - selected.length;

  interface Block {
    material: AiLocalMaterial;
    text: string;
    start: number;
    end: number;
  }

  const blocks: Block[] = [];
  let offset = 0;
  selected.forEach((material) => {
    const text = `【本机资料 · ${material.name}】\n${material.content.trim()}`;
    if (blocks.length > 0) offset += 2; // "\n\n"
    blocks.push({ material, text, start: offset, end: offset + text.length });
    offset += text.length;
  });

  const fullText = blocks.map((block) => block.text).join("\n\n");
  let text = fullText;
  let cutoff = fullText.length;
  let truncated = false;

  if (fullText.length > budgetChars) {
    truncated = true;
    if (budgetChars > MATERIAL_TRUNCATION_MARKER.length) {
      cutoff = budgetChars - MATERIAL_TRUNCATION_MARKER.length;
      text = fullText.slice(0, cutoff) + MATERIAL_TRUNCATION_MARKER;
    } else {
      cutoff = budgetChars;
      text = fullText.slice(0, budgetChars);
    }
  }

  const items: AiMaterialInjectionItem[] = blocks.map((block) => {
    const rawItemChars = block.material.content.trim().length;
    if (block.start >= cutoff) {
      return {
        id: block.material.id,
        name: block.material.name,
        rawChars: rawItemChars,
        injectedChars: 0,
        truncated: true,
      };
    }
    const injected = Math.min(block.end, cutoff) - block.start;
    return {
      id: block.material.id,
      name: block.material.name,
      rawChars: rawItemChars,
      injectedChars: Math.max(0, injected),
      truncated: block.end > cutoff,
    };
  });

  return {
    enabledCount: enabledMaterials.length,
    injectedCount: items.filter((item) => item.injectedChars > 0).length,
    skippedByLimit,
    emptyCount,
    rawChars,
    injectedChars: text.length,
    budgetChars,
    truncated,
    disabledBySetting: false,
    text,
    items,
  };
}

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
    ? budgetMountSource(input.techniqueSource || { prefix: input.techniqueText || '', layers: [] },
      input.subjectFactsText || '', Math.max(0, (settings.mountBudgetChars ?? mountBudgetForModel(input.model)) - buildExpertSystemPrompt('').length))
    : null;
  const sourceText = sourceBudget?.text || '';
  let baseSystemPrompt = buildExpertSystemPrompt(
    settings.sourceContextInjectionEnabled
      ? sourceText
      : "（用户已在进阶设置中关闭命盘 / 技法上下文注入）",
  );
  if(input.personalStyle?.trim())baseSystemPrompt+=`\n\n【用户采用的个人口径】\n${input.personalStyle.trim().slice(0,6000)}`;
  if(input.memoryText?.trim())baseSystemPrompt+=`\n\n【已确认的记忆（本机；与排盘数据冲突时以排盘为准）】\n${input.memoryText.trim().slice(0,1500)}`;
  if(input.bundlePrompt?.text.trim())baseSystemPrompt+=`\n\n【组合指令：${input.bundlePrompt.name.slice(0,120)}】\n${input.bundlePrompt.text.trim().slice(0,6000)}`;
  for (const prompt of input.referenceBundlePrompts || []) {
    if (prompt.text.trim() && !(input.bundlePrompt?.name === prompt.name && input.bundlePrompt.text === prompt.text))
      baseSystemPrompt += `\n\n【组合指令：${prompt.name.slice(0,120)}】\n${prompt.text.trim().slice(0,6000)}`;
  }
  if(input.sessionSystemPrompt?.trim())baseSystemPrompt+=`\n\n【本轮系统提示】\n${input.sessionSystemPrompt.trim().slice(0,6000)}`;
  if(input.skillDirective?.text.trim())baseSystemPrompt+=`\n\n【本轮技能：${input.skillDirective.name.slice(0,120)}】\n${input.skillDirective.text.trim().slice(0,8200)}`;
  if(input.conversationSummary?.trim())baseSystemPrompt+=`\n\n【此前对话摘要】\n${input.conversationSummary.trim().slice(0,8000)}`;

  const material = buildMaterialContext(input.materials, {
    enabled: settings.materialInjectionEnabled,
    budgetChars: settings.materialBudgetChars,
    maxMaterials: settings.maxMaterialsPerSend,
  });

  const historySelection = selectHistory(Array.isArray(input.conversationMessages) ? input.conversationMessages : [],
    input.userPrompt || "", settings, input.model);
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
  techniqueChars: number;
  systemChars: number;
  totalChars: number;
}

export interface BuildAiSendContextInput extends BuildTemplateVariablesInput {
  template: AiPromptTemplate | null;
  referenceTemplates?: AiPromptTemplate[];
}

/**
 * 真实发送与发送前预览共用的唯一上下文构建入口。
 *
 * 模版渲染失败会抛错（由调用方明确展示），不会静默丢弃模版内容。
 */
export function buildAiSendContext(
  input: BuildAiSendContextInput,
): AiSendContextResult {
  const built = buildPromptTemplateVariables(input);

  let systemPrompt = built.baseSystemPrompt;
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
    referenceTemplates.push({ id: item.id, name: item.name, variablesUsed: rendered.variablesUsed, renderedChars: rendered.text.length, sectionChars: section.length });
  }

  const messages: AiRequestMessage[] = [
    { role: "system", content: systemPrompt },
    ...built.historyMessages.map((message) => ({
      role: message.role as "user" | "assistant",
      content: historyMessageContent(message, built.settings.sourceContextInjectionEnabled),
    })),
    { role: "user", content: input.userPrompt },
  ];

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
      chars: built.historyMessages.reduce((sum, message) => sum + historyMessageContent(message, built.settings.sourceContextInjectionEnabled).length, 0),
      limit: built.settings.historyMessageLimit,
      mode: built.settings.historyMode,
      droppedCount: built.historySelection.droppedCount,
      budget: built.historySelection.budget,
      estimatedTokens: built.historySelection.estimatedTokens,
    },
    sourceText: built.sourceText,
    sourceBudget: built.sourceBudget,
    sourceContextEnabled: built.settings.sourceContextInjectionEnabled,
    techniqueChars: built.techniqueChars,
    systemChars: systemPrompt.length,
    totalChars: messages.reduce((sum, message) => sum + message.content.length, 0),
  };
}
