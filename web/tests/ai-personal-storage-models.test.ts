/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { beforeEach, expect, it, describe } from "vitest";
import { loadMaterialView, saveMaterialView, DEFAULT_ADVANCED_SETTINGS, sanitizeAdvancedSettings } from "../src/ai/aiWorkspaceStore";
import { AI_MEMORY_KEY, loadAiMemory, memorySubject, newAiMemory, updateAiMemory } from "../src/ai/aiMemory";
import { LEGACY_PERSONAL_STYLE_KEY, PERSONAL_STYLE_KEY, PERSONAL_STYLE_LIMIT, loadPersonalStyle } from "../src/ai/personalStyle";
import { PERSONAL_STYLE_LAYERS_KEY, loadPersonalStyleLayers, savePersonalStyleLayer } from "../src/ai/personalStyleLayers";
import { buildAiSendContext } from "../src/ai/aiSendContext";
import { type ChatMessage } from "../src/aiModelService";
import { buildPairTechniqueContext, buildSingleTechniqueContext, pairComputationSignature } from "../src/ai/pairContext";

describe("ai-material-view", () => {
const key = "horosa.ai.analysis.ui.v3";

beforeEach(() => localStorage.clear());

it("保存资料视图时保留同一工作区中已有的其他偏好", () => {
  localStorage.setItem(key, JSON.stringify({ innerTab: "analysis", selectedTechniqueKeys: ["astro"] }));
  expect(saveMaterialView("list")).toBe(true);
  expect(loadMaterialView()).toBe("list");
  expect(JSON.parse(localStorage.getItem(key) || "null")).toEqual({
    innerTab: "analysis", selectedTechniqueKeys: ["astro"], materialView: "list",
  });
});

it("工作区偏好损坏时不覆盖原内容", () => {
  localStorage.setItem(key, "{incomplete");
  expect(saveMaterialView("list")).toBe(false);
  expect(localStorage.getItem(key)).toBe("{incomplete");
});
});

describe("ai-memory-storage", () => {
beforeEach(() => localStorage.clear());

it('拒绝重复编号的更新，保留原有记忆', () => {
  const existing = newAiMemory('原有记忆', 'confirmed', memorySubject('user'));
  updateAiMemory(() => ({ inject: true, capture: false, items: [existing] }));
  const original = localStorage.getItem(AI_MEMORY_KEY);

  expect(() => updateAiMemory(state => ({ ...state, items: [...state.items, { ...existing, text: '重复编号' }] }))).toThrow();
  expect(localStorage.getItem(AI_MEMORY_KEY)).toBe(original);
  expect(loadAiMemory()).toMatchObject({ valid: true, state: { items: [existing] } });
});

it('损坏的存储不会开启注入，也不会被更新覆盖', () => {
  localStorage.setItem(AI_MEMORY_KEY, '{invalid');
  expect(loadAiMemory()).toMatchObject({ valid: false, state: { inject: false } });
  expect(() => updateAiMemory(state => ({ ...state, inject: true }))).toThrow();
  expect(localStorage.getItem(AI_MEMORY_KEY)).toBe('{invalid');
});
});

describe("ai-personal-style-storage", () => {
beforeEach(() => localStorage.clear());

it('旧版口径按现有长度上限读取，保留原存储', () => {
  const legacy = '口'.repeat(PERSONAL_STYLE_LIMIT + 1);
  localStorage.setItem(LEGACY_PERSONAL_STYLE_KEY, legacy);
  expect(loadPersonalStyle()).toEqual({ text: legacy.slice(0, PERSONAL_STYLE_LIMIT), enabled: true });
  expect(localStorage.getItem(LEGACY_PERSONAL_STYLE_KEY)).toBe(legacy);
});

it('新版口径损坏时不回退并注入旧内容', () => {
  localStorage.setItem(LEGACY_PERSONAL_STYLE_KEY, '旧的口径');
  localStorage.setItem(PERSONAL_STYLE_KEY, '{invalid');
  expect(loadPersonalStyle()).toEqual({ text: '', enabled: false });
});

it('分层口径损坏时不覆盖原数据', () => {
  localStorage.setItem(PERSONAL_STYLE_LAYERS_KEY, '{invalid');
  expect(loadPersonalStyleLayers().valid).toBe(false);
  expect(() => savePersonalStyleLayer('subject', 'chart:a', '更新')).toThrow();
  expect(localStorage.getItem(PERSONAL_STYLE_LAYERS_KEY)).toBe('{invalid');
});
});

describe("ai-history-window", () => {
const history = (pairs: number, chars = 1): ChatMessage[] => Array.from({ length: pairs * 2 }, (_, i) => ({
  id: String(i), role: i % 2 ? "assistant" : "user", content: `${i}:` + "甲".repeat(chars), createdAt: i,
}));

function build(messages: ChatMessage[], settings = DEFAULT_ADVANCED_SETTINGS, model = "") {
  return buildAiSendContext({ userPrompt: "本轮问题", techniqueText: "", materials: [], template: null,
    conversationMessages: messages, settings, model });
}

describe("对话历史窗口", () => {
  it("档案切换后保留各轮的挂载归属，关闭命盘注入时不附加档案名", () => {
    const messages: ChatMessage[] = [
      { id: "u1", role: "user", content: "分析事业", createdAt: 1, mountedSources: { self: "甲", partner: "乙" } },
      { id: "a1", role: "assistant", content: "甲的事业分析", createdAt: 2 },
      { id: "u2", role: "user", content: "继续分析", createdAt: 3, mountedSources: { self: "丙" } },
      { id: "a2", role: "assistant", content: "丙的事业分析", createdAt: 4 },
    ];
    const enabled = build(messages, { ...DEFAULT_ADVANCED_SETTINGS, historyMode: "all" });
    expect(enabled.messages[1].content).toContain("本人 甲 · 对方 乙");
    expect(enabled.messages[3].content).toContain("本人 丙");
    expect(enabled.messages[2].content).toBe("甲的事业分析");
    const disabled = build(messages, { ...DEFAULT_ADVANCED_SETTINGS, historyMode: "all", sourceContextInjectionEnabled: false });
    expect(disabled.messages[1].content).toBe("分析事业");
    expect(disabled.messages[3].content).toBe("继续分析");
  });
  it("保留旧配置的固定条数，选择不裁时发送全部历史", () => {
    const previous = history(25);
    expect(build(previous).history.count).toBe(7);
    const all = build(previous, { ...DEFAULT_ADVANCED_SETTINGS, historyMode: "all" });
    expect(all.history.count).toBe(50);
    expect(all.messages.slice(1, -1).map(item => item.content)).toEqual(previous.map(item => item.content));
  });

  it("按预算从近到远保留历史，裁剪后从提问开始，始终保留本轮", () => {
    const previous = history(8, 1200);
    const result = build(previous, { ...DEFAULT_ADVANCED_SETTINGS, historyMode: "window", historyTokenBudget: 500 });
    expect(result.messages.map(item => item.role)).toEqual(["system", "user", "assistant", "user"]);
    expect(result.messages[1].content).toBe(previous[14].content);
    expect(result.messages.at(-1)?.content).toBe("本轮问题");
    expect(result.history).toMatchObject({ mode: "window", count: 2, droppedCount: 14, budget: 500 });
    expect(result.history.chars).toBe(previous[14].content.length + previous[15].content.length);
  });

  it("自动预算随模型变化，未知模型回退，并允许明确指定预算", () => {
    const settings = { ...DEFAULT_ADVANCED_SETTINGS, historyMode: "window" as const, historyTokenBudget: null };
    expect(build([], settings).history.budget).toBe(6000);
    expect(build([], settings, "deepseek-chat").history.budget).toBe(13107);
    expect(build([], { ...settings, historyTokenBudget: 9000 }, "deepseek-chat").history.budget).toBe(9000);
    expect(sanitizeAdvancedSettings({ ...settings, historyTokenBudget: 1 }).historyTokenBudget).toBe(500);
    expect(sanitizeAdvancedSettings({ ...settings, historyMode: "invalid" }).historyMode).toBe("fixed");
  });

  it("按设置的最少和最多条数选择窗口，包含本轮并继续从提问开始", () => {
    const previous = history(12, 1200);
    const settings = { ...DEFAULT_ADVANCED_SETTINGS, historyMode: "window" as const, historyTokenBudget: 500,
      historyMinKeep: 7, historyMaxKeep: 7 };
    const floor = build(previous, settings);
    expect(floor.history.count).toBe(6);
    expect(floor.messages[1].content).toBe(previous[18].content);
    const ceiling = build(previous, { ...settings, historyTokenBudget: 200_000, historyMinKeep: 0, historyMaxKeep: 3 });
    expect(ceiling.history.count).toBe(2);
    expect(ceiling.messages[1].content).toBe(previous[22].content);
    expect(sanitizeAdvancedSettings({ historyMinKeep: 500, historyMaxKeep: 1 })).toMatchObject({ historyMinKeep: 200, historyMaxKeep: 200 });
  });
});
});

describe("ai-send-mount-budget", () => {
const prefix = '【案例前提】\n合成命例';
const layer = (n: number, content: string) => ({ key: `test-${n}`, title: `技法${n}`, content });

function build(layers: ReturnType<typeof layer>[], model = 'unknown-local-model') {
  const techniqueText = [prefix, ...layers.map(item => `【${item.title}】\n${item.content}`)].join('\n\n');
  return buildAiSendContext({
    userPrompt: '请分析', techniqueText, techniqueSource: { prefix, layers },
    subjectFactsText: '【命主事实】合成事实', materials: [], template: null,
    conversationMessages: [], settings: DEFAULT_ADVANCED_SETTINGS, model,
  } as Parameters<typeof buildAiSendContext>[0]);
}

describe('发送时的命盘挂载预算', () => {
  it('未知模型均衡裁剪多个技法，提示缺失内容，并与预览数据一致', () => {
    const context = build([1, 2, 3, 4].map(n => layer(n, `[基本]\n${String(n).repeat(3000)}\n[详情]\n${String(n).repeat(12000)}`)));
    expect(context.sourceText.length).toBeLessThanOrEqual(24000);
    for (const n of [1, 2, 3, 4]) {
      expect(context.sourceText).toContain(`【技法${n}】`);
      expect(context.sourceText).toContain(`[基本]\n${String(n).repeat(3000)}`);
    }
    expect(context.sourceText).toMatch(/裁剪|省略/);
    expect(context.sourceText).toContain('【命主事实】合成事实');
    expect(context.messages[0].content).toContain(context.sourceText);
  });

  it('大窗口模型不无故裁掉放得下的技法', () => {
    const layers = [1, 2, 3, 4].map(n => layer(n, `${n}`.repeat(15000)));
    const context = build(layers, 'gpt-4o');
    expect(context.sourceText).toContain('1'.repeat(15000));
    expect(context.sourceText).toContain('4'.repeat(15000));
    expect(context.sourceText).not.toMatch(/已裁剪|未纳入/);
  });

  it('预算不足时明确列出没有进入请求的技法', () => {
    const context = build(Array.from({ length: 60 }, (_, i) => layer(i + 1, '盘'.repeat(1500))));
    expect(context.sourceText.length).toBeLessThanOrEqual(24000);
    expect(context.sourceText).toMatch(/未纳入|未发送/);
    expect(context.sourceText).toContain('技法60');
    expect(context.messages[0].content).toContain(context.sourceText);
  });

  it('不会在代理字符中间截断', () => {
    const context = build([{ ...layer(1, '😀'.repeat(20000)), title: `${'标'.repeat(119)}😀` }]);
    expect(context.sourceText.length).toBeLessThanOrEqual(24000);
    expect(context.sourceText).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
  });

  it('各层即使键名重复也不能互相替换内容', () => {
    const a = layer(1, '甲'.repeat(20000));
    const b = { ...layer(2, '乙'.repeat(20000)), key: a.key };
    const context = build([a, b]);
    expect(context.sourceText.includes('甲'.repeat(600))).toBe(true);
    expect(context.sourceText.includes('乙'.repeat(600))).toBe(true);
  });

  it('前提很长时仍要明确告知哪些技法没有纳入', () => {
    const techniqueSource = { prefix: '前提'.repeat(20000), layers: [layer(1, '甲'.repeat(1000))] };
    const context = buildAiSendContext({ userPrompt: '请分析', techniqueText: techniqueSource.prefix,
      techniqueSource, subjectFactsText: '事实', materials: [], template: null, conversationMessages: [],
      settings: DEFAULT_ADVANCED_SETTINGS, model: 'unknown-local-model' } as Parameters<typeof buildAiSendContext>[0]);
    expect(context.sourceText.length).toBeLessThanOrEqual(24000);
    expect(context.sourceText).toContain('技法1');
    expect(context.sourceText).toContain('未纳入');
    expect(context.sourceText).toContain('事实');
  });

  it('单盘发送按真实技法层分配，保留后面的技法', () => {
    const chart = { id: 'a', name: '甲', kind: 'astrology', params: { date: '1990-05-18', time: '16:30:00' }, result: {} };
    const keys = ['natal', 'bazi', 'ziwei', 'india'];
    const computed = { signature: pairComputationSignature(chart, null, keys), self: Object.fromEntries(keys.map((key, i) => [key, { status: 'ready' as const, content: `${i + 1}`.repeat(15000) }])), partner: {}, relationships: [] };
    const mounted = buildSingleTechniqueContext(chart, keys, { computed, snapshots: [] });
    const context = buildAiSendContext({ userPrompt: '请分析', techniqueText: mounted.fullText,
      techniqueSource: (mounted as any).budgetSource, materials: [], template: null,
      conversationMessages: [], settings: DEFAULT_ADVANCED_SETTINGS, model: 'unknown-local-model' } as Parameters<typeof buildAiSendContext>[0]);
    expect(context.sourceText.length).toBeLessThanOrEqual(24000);
    for (const n of [1, 2, 3, 4]) expect(context.sourceText).toContain(`${n}`.repeat(600));
  });

  it('双盘发送可按模型窗口重新分配完整内容并保留双方归属', () => {
    const self = { id: 'a', name: '甲', kind: 'astrology', params: { date: '1990-05-18', time: '16:30:00' }, result: {} };
    const partner = { ...self, id: 'b', name: '乙' };
    const keys = ['natal'];
    const computed = { signature: pairComputationSignature(self, partner, keys),
      self: { natal: { status: 'ready' as const, content: '甲'.repeat(15000) } },
      partner: { natal: { status: 'ready' as const, content: '乙'.repeat(15000) } }, relationships: [] };
    const mounted = buildPairTechniqueContext(self, partner, keys, { computed });
    const context = buildAiSendContext({ userPrompt: '请分析', techniqueText: mounted.fullText,
      techniqueSource: (mounted as any).budgetSource, materials: [], template: null,
      conversationMessages: [], settings: DEFAULT_ADVANCED_SETTINGS, model: 'gpt-4o' } as Parameters<typeof buildAiSendContext>[0]);
    expect(context.sourceText).toContain('甲'.repeat(15000));
    expect(context.sourceText).toContain('乙'.repeat(15000));
    expect(context.sourceText).toContain('本人·甲');
    expect(context.sourceText).toContain('对方·乙');
  });
});
});
