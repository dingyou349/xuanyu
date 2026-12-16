import type { ThinkingLevel } from "../aiModelService";

export interface AiLocalMaterial {
  id: string;
  name: string;
  /** 所属文件夹；null 表示未分组。 */
  folderId: string | null;
  /** 纯文本 / Markdown 原文。 */
  content: string;
  /** 是否在流式对话中启用。 */
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AiMaterialFolder {
  id: string;
  name: string;
  createdAt: number;
}

export interface AiPromptTemplate {
  id: string;
  name: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface AiAdvancedSettings {
  /** 进阶：总开关。关闭后即使资料勾选启用也不注入。 */
  materialInjectionEnabled: boolean;
  /** 本轮所有本机资料合计可进入提示词的最大字符数。 */
  materialBudgetChars: number;
  /** 本轮最多注入多少份资料。 */
  maxMaterialsPerSend: number;
  /** 是否把命盘 / 技法上下文注入 system prompt。 */
  sourceContextInjectionEnabled: boolean;
  /** 挂载预算，null 表示按模型窗口估算。 */
  mountBudgetChars: number | null;
  /** 只读计划默认关闭；每次执行仍需逐次批准。 */
  readOnlyPlanEnabled: boolean;
  /** 启用时逐项审核只读工具结果。旧配置默认自动发送。 */
  reviewToolResults: boolean;
  autoOpeningExamples: boolean;
  /** 请求中最多携带的非 system 消息条数（含本轮用户问题）。 */
  historyMessageLimit: number;
  /** 旧配置继续按固定条数；窗口按估算 token 裁剪，all 不裁历史。 */
  historyMode: "fixed" | "window" | "all";
  /** 窗口历史预算，null 表示按模型估算。 */
  historyTokenBudget: number | null;
  /** 窗口中至少 / 最多保留的消息数，均包含本轮问题。 */
  historyMinKeep: number;
  historyMaxKeep: number;
  /** 达到历史估算 token 后提示压缩；null 表示不提醒。 */
  compactReminderTokens: number | null;
  /** 对话容量达到模型上下文窗口阈值比例时，发送前自动压缩历史对话。默认开启。 */
  autoCompactEnabled: boolean;
  /** 自动压缩触发阈值（占模型上下文窗口百分比，50–95，默认 90）。 */
  autoCompactThresholdPercent: number;
  /** 未指定时沿用接口的模型默认值。 */
  thinkingLevel: ThinkingLevel;
  /** 留空时沿用接口默认值。 */
  temperature: number | null;
  topP: number | null;
  stopSequences: string;
  frequencyPenalty: number | null;
  presencePenalty: number | null;
  jsonOutput: boolean;
  /** 智能意图选技模式：按提问建议补挂 / 自动补挂并通知 / 关闭。 */
  intentAdvisorMode: "suggest" | "auto" | "off";
}

/** A saved selection; credentials and material contents remain in their own stores. */
export interface AiWorkspaceBundle {
  id: string;
  name: string;
  materialIds: string[];
  templateId: string | null;
  techniqueKeys: string[];
  mode: "platform" | "server" | "custom";
  systemPrompt: string;
  settings: AiAdvancedSettings;
  createdAt: number;
}

export type AiMaterialView = "grid" | "list";

export const AI_WORKSPACE_STORAGE_KEYS = {
  materials: "xuanyu.ai.materials.v1",
  materialFolders: "xuanyu.ai.material_folders.v1",
  materialView: "horosa.ai.analysis.ui.v3",
  templates: "xuanyu.ai.templates.v1",
  activeTemplate: "xuanyu.ai.active_template.v1",
  bundles: "xuanyu.ai.bundles.v1",
  bundlePrompt: "xuanyu.ai.bundle_prompt.v1",
  advanced: "xuanyu.ai.advanced.v1",
} as const;

export const AI_WORKSPACE_LIMITS = {
  maxMaterials: 200,
  maxMaterialChars: 100_000,
  /** 全部资料正文合计上限，避免 localStorage 配额满后静默写失败。 */
  maxTotalMaterialChars: 1_000_000,
  maxMaterialNameChars: 120,
  maxFolders: 50,
  maxFolderNameChars: 60,
  maxTemplates: 100,
  maxTemplateChars: 20_000,
  /** 全部模版正文合计上限。 */
  maxTotalTemplateChars: 200_000,
  maxTemplateNameChars: 120,
  maxBundles: 50,
  maxBundlePromptChars: 6000,
  /** 输入框（AiPromptComposer）的既有上限。 */
  maxComposerChars: 2000,
  materialBudgetChars: { min: 100, max: 20_000, default: 2000 },
  mountBudgetChars: { min: 2000, max: 1_000_000 },
  maxMaterialsPerSend: { min: 1, max: 50, default: 8 },
  historyMessageLimit: { min: 1, max: 30, default: 8 },
  historyTokenBudget: { min: 500, max: 200_000 },
  historyMinKeep: { min: 0, max: 200, default: 4 },
  historyMaxKeep: { min: 1, max: 400, default: 40 },
  compactReminderTokens: { min: 2000, max: 400_000 },
  autoCompactThresholdPercent: { min: 50, max: 95, default: 90 },
} as const;

export const DEFAULT_ADVANCED_SETTINGS: AiAdvancedSettings = {
  materialInjectionEnabled: true,
  materialBudgetChars: AI_WORKSPACE_LIMITS.materialBudgetChars.default,
  maxMaterialsPerSend: AI_WORKSPACE_LIMITS.maxMaterialsPerSend.default,
  sourceContextInjectionEnabled: true,
  mountBudgetChars: null,
  readOnlyPlanEnabled: false,
  reviewToolResults: false,
  autoOpeningExamples: false,
  historyMessageLimit: AI_WORKSPACE_LIMITS.historyMessageLimit.default,
  historyMode: "fixed",
  historyTokenBudget: null,
  historyMinKeep: AI_WORKSPACE_LIMITS.historyMinKeep.default,
  historyMaxKeep: AI_WORKSPACE_LIMITS.historyMaxKeep.default,
  compactReminderTokens: null,
  autoCompactEnabled: true,
  autoCompactThresholdPercent: AI_WORKSPACE_LIMITS.autoCompactThresholdPercent.default,
  thinkingLevel: "default",
  temperature: null,
  topP: null,
  stopSequences: "",
  frequencyPenalty: null,
  presencePenalty: null,
  jsonOutput: false,
  intentAdvisorMode: "suggest",
};
