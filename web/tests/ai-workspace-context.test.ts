import { beforeEach, describe, expect, it } from "vitest";
import type { ChatMessage } from "../src/aiModelService";
import {
  buildAiSendContext,
  buildMaterialContext,
  buildPromptTemplateVariables,
  renderPromptTemplate,
  TEMPLATE_SAMPLE_VALUES,
  TEMPLATE_VARIABLES,
} from "../src/ai/aiSendContext";
import {
  AI_WORKSPACE_LIMITS,
  AI_WORKSPACE_STORAGE_KEYS,
  DEFAULT_ADVANCED_SETTINGS,
  createFolderRecord,
  createMaterialRecord,
  createTemplateRecord,
  loadActiveTemplateId,
  loadAdvancedSettings,
  loadMaterialFolders,
  loadMaterials,
  loadTemplates,
  saveActiveTemplateId,
  saveAdvancedSettings,
  saveMaterialFolders,
  saveMaterials,
  saveTemplates,
} from "../src/ai/aiWorkspaceStore";

const material = (name: string, content: string, enabled = true) =>
  createMaterialRecord({ name, content, enabled });

const message = (
  id: string,
  role: "user" | "assistant",
  content: string,
): ChatMessage => ({
  id,
  role,
  content,
  createdAt: Number(id.replace(/\D/g, "")) || 1,
});

beforeEach(() => {
  localStorage.clear();
});

describe("本机资料 / 模版 / 进阶的发送上下文", () => {
  it("启用的资料进入 system prompt，并按字符预算真实截断", () => {
    const longMaterial = material("长资料", "甲".repeat(600));
    const result = buildMaterialContext([longMaterial], {
      enabled: true,
      budgetChars: 200,
      maxMaterials: 8,
    });

    expect(result.enabledCount).toBe(1);
    expect(result.injectedCount).toBe(1);
    expect(result.truncated).toBe(true);
    expect(result.injectedChars).toBeLessThanOrEqual(200);
    expect(result.text).toContain("长资料");
    expect(result.text).toContain("后续内容被截断");
    expect(result.items[0].injectedChars).toBeGreaterThan(0);
    expect(result.items[0].injectedChars).toBeLessThanOrEqual(200);
    expect(result.items[0].truncated).toBe(true);

    const context = buildAiSendContext({
      userPrompt: "请分析",
      techniqueText: "命盘事实",
      materials: [longMaterial],
      template: null,
      conversationMessages: [],
      settings: { ...DEFAULT_ADVANCED_SETTINGS, materialBudgetChars: 200 },
    });

    expect(context.messages[0].role).toBe("system");
    expect(context.messages[0].content).toContain("长资料");
    expect(context.messages[0].content).not.toContain("甲".repeat(600));
    expect(context.material.injectedChars).toBeLessThanOrEqual(200);
  });

  it("未启用资料与进阶总开关关闭时都不进入上下文", () => {
    const disabled = material("未启用资料", "不应出现的内容", false);
    const enabled = material("启用资料", "应当出现的内容");

    const disabledResult = buildMaterialContext([disabled], {
      enabled: true,
      budgetChars: 2000,
      maxMaterials: 8,
    });
    expect(disabledResult.injectedCount).toBe(0);
    expect(disabledResult.text).toBe("");

    const offResult = buildMaterialContext([enabled], {
      enabled: false,
      budgetChars: 2000,
      maxMaterials: 8,
    });
    expect(offResult.disabledBySetting).toBe(true);
    expect(offResult.text).toBe("");

    const context = buildAiSendContext({
      userPrompt: "问题",
      techniqueText: "命盘",
      materials: [enabled],
      template: null,
      conversationMessages: [],
      settings: { ...DEFAULT_ADVANCED_SETTINGS, materialInjectionEnabled: false },
    });
    expect(context.systemPrompt).not.toContain("应当出现的内容");
    expect(context.material.disabledBySetting).toBe(true);
  });

  it("模版按五个真实变量渲染，并作为系统指令进入请求", () => {
    const note = material("本机笔记", "甲资料正文");
    const template = createTemplateRecord({
      name: "全变量模版",
      content:
        "问题={{user_prompt}}|命盘={{source_context}}|资料={{retrieved_context}}|历史={{conversation_history}}|系统={{system_prompt}}",
    });

    const context = buildAiSendContext({
      userPrompt: "本轮问题",
      techniqueText: "命盘事实ABC",
      materials: [note],
      template,
      conversationMessages: [
        message("m1", "user", "上一问"),
        message("m2", "assistant", "上一答"),
      ],
      settings: { ...DEFAULT_ADVANCED_SETTINGS },
    });

    const system = context.messages[0].content;
    expect(system).toContain("【本轮提示词模版：全变量模版】");
    expect(system).toContain("问题=本轮问题");
    expect(system).toContain("命盘=命盘事实ABC");
    expect(system).toContain("资料=【本机资料 · 本机笔记】");
    expect(system).toContain("历史=[user] 上一问");
    expect(system).toContain("系统=你是玄语");
    expect(context.template?.variablesUsed.slice().sort()).toEqual(
      [...TEMPLATE_VARIABLES].sort(),
    );
    expect(context.messages[context.messages.length - 1]).toEqual({
      role: "user",
      content: "本轮问题",
    });
  });

  it("模版非法变量与非法语法都显式抛错，不静默回落原文", () => {
    expect(
      renderPromptTemplate("{{ user_prompt }}", { user_prompt: "可渲染" }).text,
    ).toBe("可渲染");
    expect(() =>
      renderPromptTemplate("{{ unknown_variable }}", TEMPLATE_SAMPLE_VALUES),
    ).toThrow(/模版变量不受支持/);
    expect(() =>
      renderPromptTemplate("{{user_prompt", TEMPLATE_SAMPLE_VALUES),
    ).toThrow(/未闭合/);
    expect(() =>
      renderPromptTemplate("hello }}", TEMPLATE_SAMPLE_VALUES),
    ).toThrow(/多余/);
    expect(() =>
      renderPromptTemplate("{{}}", TEMPLATE_SAMPLE_VALUES),
    ).toThrow(/空的/);
    expect(() =>
      renderPromptTemplate("{{{{user_prompt}}}}", TEMPLATE_SAMPLE_VALUES),
    ).toThrow(/不能再包含花括号/);
  });

  it("进阶设置真实改变请求 payload：预算、资料份数、历史条数、命盘开关", () => {
    const first = material("资料甲", "甲".repeat(120));
    const second = material("资料乙", "乙".repeat(120));
    const history = Array.from({ length: 10 }, (_, index) =>
      message(`h${index}`, index % 2 === 0 ? "user" : "assistant", `历史${index}`),
    );

    const defaultContext = buildAiSendContext({
      userPrompt: "当前问题",
      techniqueText: "命盘事实XYZ",
      materials: [first, second],
      template: null,
      conversationMessages: history,
      settings: { ...DEFAULT_ADVANCED_SETTINGS },
    });
    // 默认 8 条含本轮 => system + 最近 7 条历史 + 本轮问题
    expect(defaultContext.messages).toHaveLength(9);
    expect(defaultContext.material.injectedCount).toBe(2);

    const tightContext = buildAiSendContext({
      userPrompt: "当前问题",
      techniqueText: "命盘事实XYZ",
      materials: [first, second],
      template: null,
      conversationMessages: history,
      settings: {
        ...DEFAULT_ADVANCED_SETTINGS,
        historyMessageLimit: 2,
        maxMaterialsPerSend: 1,
        materialBudgetChars: 120,
        sourceContextInjectionEnabled: false,
      },
    });

    expect(tightContext.messages).toHaveLength(3);
    expect(tightContext.material.injectedCount).toBe(1);
    expect(tightContext.material.skippedByLimit).toBe(1);
    expect(tightContext.material.injectedChars).toBeLessThanOrEqual(120);
    expect(tightContext.material.truncated).toBe(true);
    expect(tightContext.systemPrompt).not.toContain("命盘事实XYZ");
    expect(tightContext.systemPrompt).toContain("关闭命盘 / 技法上下文注入");
  });

  it("资料 / 文件夹 / 模版 / 进阶设置持久化到本机，并受上限清洗", () => {
    const note = material("持久资料", "持久正文");
    expect(saveMaterials([note])).toBe(true);
    expect(loadMaterials()).toHaveLength(1);
    expect(loadMaterials()[0].name).toBe("持久资料");

    const folder = createFolderRecord("案例库");
    expect(saveMaterialFolders([folder])).toBe(true);
    expect(loadMaterialFolders()[0].name).toBe("案例库");

    const template = createTemplateRecord({
      name: "持久模版",
      content: "{{user_prompt}}",
    });
    expect(saveTemplates([template])).toBe(true);
    expect(loadTemplates()[0].name).toBe("持久模版");

    expect(saveActiveTemplateId(template.id)).toBe(true);
    expect(loadActiveTemplateId()).toBe(template.id);
    expect(saveActiveTemplateId(null)).toBe(true);
    expect(loadActiveTemplateId()).toBeNull();

    saveAdvancedSettings({
      ...DEFAULT_ADVANCED_SETTINGS,
      materialBudgetChars: 999_999,
      historyMessageLimit: 0,
      maxMaterialsPerSend: 999,
    });
    const loaded = loadAdvancedSettings();
    expect(loaded.materialBudgetChars).toBe(
      AI_WORKSPACE_LIMITS.materialBudgetChars.max,
    );
    expect(loaded.historyMessageLimit).toBe(
      AI_WORKSPACE_LIMITS.historyMessageLimit.min,
    );
    expect(loaded.maxMaterialsPerSend).toBe(
      AI_WORKSPACE_LIMITS.maxMaterialsPerSend.max,
    );

    expect(AI_WORKSPACE_STORAGE_KEYS.materials).toBe("horosa.ai.materials.v1");
    expect(AI_WORKSPACE_STORAGE_KEYS.templates).toBe("horosa.ai.templates.v1");
    expect(AI_WORKSPACE_STORAGE_KEYS.advanced).toBe("horosa.ai.advanced.v1");
  });

  it("模版变量构建器输出与预览一致的本轮账", () => {
    const note = material("预算资料", "内容".repeat(30));
    const built = buildPromptTemplateVariables({
      userPrompt: "预览问题",
      techniqueText: "技法上下文",
      materials: [note],
      conversationMessages: [message("p1", "user", "前文")],
      settings: { ...DEFAULT_ADVANCED_SETTINGS, materialBudgetChars: 150 },
    });

    expect(built.values.user_prompt).toBe("预览问题");
    expect(built.values.source_context).toBe("技法上下文");
    expect(built.values.system_prompt).toContain("玄语");
    expect(built.values.conversation_history).toContain("[user] 前文");
    expect(built.material.injectedChars).toBeLessThanOrEqual(150);
    expect(built.values.retrieved_context).toBe(built.material.text);
  });
});
