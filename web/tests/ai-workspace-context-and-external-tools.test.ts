import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatMessage } from "../src/aiModelService";
import { buildAiSendContext, buildMaterialContext, buildPromptTemplateVariables, renderPromptTemplate, TEMPLATE_SAMPLE_VALUES, TEMPLATE_VARIABLES } from "../src/ai/aiSendContext";
import {
  AI_WORKSPACE_LIMITS, AI_WORKSPACE_STORAGE_KEYS, DEFAULT_ADVANCED_SETTINGS, createFolderRecord,
  createMaterialRecord, createTemplateRecord, loadActiveTemplateId, loadAdvancedSettings,
  loadMaterialFolders, loadMaterials, loadTemplates, saveActiveTemplateId, saveAdvancedSettings,
  saveMaterialFolders, saveMaterials, saveTemplates,
} from "../src/ai/aiWorkspaceStore";
import { createExternalPiTools, EMPTY_EXTERNAL_TOOLS, readAiExternalTools, saveAiExternalTools } from "../src/ai/aiExternalTools";
import { preparePairTechniqueResults } from "../src/ai/pairComputation";
import { syntheticZiweiContract } from "./fixtures/syntheticZiweiContract";
import { buildPairTechniqueContext, pairSourceChart } from "../src/ai/pairContext";
import pcFixture from "../../pc-contract/fixtures/complete-natal.json";
import * as api from "../src/api";
import { validatePcOperation } from "../src/pc/contract";
import { syntheticAstrology, syntheticIndia } from "./fixtures/syntheticNatalResponses";

async function readJsonBody(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : null;
}

async function withLoopbackServer(handler: (req: IncomingMessage, res: ServerResponse) => Promise<void> | void, run: (baseUrl: string, server: ReturnType<typeof createServer>) => Promise<void>, closeAll = false) {
  const server = createServer((req, res) => { void handler(req, res); });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw Error("Loopback address unavailable");
    await run(`http://127.0.0.1:${address.port}`, server);
  } finally {
    if (closeAll) server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

describe("本机资料 / 模版 / 进阶的发送上下文", () => {
  const material = (name: string, content: string, enabled = true) => createMaterialRecord({ name, content, enabled });
  const message = (id: string, role: "user" | "assistant", content: string): ChatMessage => ({ id, role, content, createdAt: Number(id.replace(/\D/g, "")) || 1 });

  beforeEach(() => { localStorage.clear(); });

  it("启用的资料进入 system prompt，并按字符预算真实截断", () => {
    const longMaterial = material("长资料", "甲".repeat(600));
    const result = buildMaterialContext([longMaterial], { enabled: true, budgetChars: 200, maxMaterials: 8 });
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
      userPrompt: "请分析", techniqueText: "命盘事实", materials: [longMaterial], template: null,
      conversationMessages: [], settings: { ...DEFAULT_ADVANCED_SETTINGS, materialBudgetChars: 200 },
    });
    expect(context.messages[0].role).toBe("system");
    expect(context.messages[0].content).toContain("长资料");
    expect(context.messages[0].content).not.toContain("甲".repeat(600));
    expect(context.material.injectedChars).toBeLessThanOrEqual(200);
  });

  it("未启用资料与进阶总开关关闭时都不进入上下文", () => {
    const disabled = material("未启用资料", "不应出现的内容", false);
    const enabled = material("启用资料", "应当出现的内容");
    const disabledResult = buildMaterialContext([disabled], { enabled: true, budgetChars: 2000, maxMaterials: 8 });
    expect(disabledResult.injectedCount).toBe(0);
    expect(disabledResult.text).toBe("");

    const offResult = buildMaterialContext([enabled], { enabled: false, budgetChars: 2000, maxMaterials: 8 });
    expect(offResult.disabledBySetting).toBe(true);
    expect(offResult.text).toBe("");

    const context = buildAiSendContext({
      userPrompt: "问题", techniqueText: "命盘", materials: [enabled], template: null,
      conversationMessages: [], settings: { ...DEFAULT_ADVANCED_SETTINGS, materialInjectionEnabled: false },
    });
    expect(context.systemPrompt).not.toContain("应当出现的内容");
    expect(context.material.disabledBySetting).toBe(true);
  });

  it("模版按五个真实变量渲染，并作为系统指令进入请求", () => {
    const note = material("本机笔记", "甲资料正文");
    const template = createTemplateRecord({ name: "全变量模版", content: "问题={{user_prompt}}|命盘={{source_context}}|资料={{retrieved_context}}|历史={{conversation_history}}|系统={{system_prompt}}" });
    const context = buildAiSendContext({
      userPrompt: "本轮问题", techniqueText: "命盘事实ABC", materials: [note], template,
      conversationMessages: [message("m1", "user", "上一问"), message("m2", "assistant", "上一答")], settings: { ...DEFAULT_ADVANCED_SETTINGS },
    });
    const system = context.messages[0].content;
    expect(system).toContain("【本轮提示词模版：全变量模版】");
    expect(system).toContain("问题=本轮问题");
    expect(system).toContain("命盘=命盘事实ABC");
    expect(system).toContain("资料=【本机资料 · 本机笔记】");
    expect(system).toContain("历史=[user] 上一问");
    expect(system).toContain("系统=你是玄语");
    expect(context.template?.variablesUsed.slice().sort()).toEqual([...TEMPLATE_VARIABLES].sort());
    expect(context.messages[context.messages.length - 1]).toEqual({ role: "user", content: "本轮问题" });
  });

  it("模版非法变量与非法语法都显式抛错，不静默回落原文", () => {
    expect(renderPromptTemplate("{{ user_prompt }}", { user_prompt: "可渲染" }).text).toBe("可渲染");
    expect(() => renderPromptTemplate("{{ unknown_variable }}", TEMPLATE_SAMPLE_VALUES)).toThrow(/模版变量不受支持/);
    expect(() => renderPromptTemplate("{{user_prompt", TEMPLATE_SAMPLE_VALUES)).toThrow(/未闭合/);
    expect(() => renderPromptTemplate("hello }}", TEMPLATE_SAMPLE_VALUES)).toThrow(/多余/);
    expect(() => renderPromptTemplate("{{}}", TEMPLATE_SAMPLE_VALUES)).toThrow(/空的/);
    expect(() => renderPromptTemplate("{{{{user_prompt}}}}", TEMPLATE_SAMPLE_VALUES)).toThrow(/不能再包含花括号/);
  });

  it("进阶设置真实改变请求 payload：预算、资料份数、历史条数、命盘开关", () => {
    const first = material("资料甲", "甲".repeat(120)), second = material("资料乙", "乙".repeat(120));
    const history = Array.from({ length: 10 }, (_, index) => message(`h${index}`, index % 2 === 0 ? "user" : "assistant", `历史${index}`));
    const defaultContext = buildAiSendContext({ userPrompt: "当前问题", techniqueText: "命盘事实XYZ", materials: [first, second], template: null, conversationMessages: history, settings: { ...DEFAULT_ADVANCED_SETTINGS } });
    expect(defaultContext.messages).toHaveLength(9);
    expect(defaultContext.material.injectedCount).toBe(2);

    const tightContext = buildAiSendContext({
      userPrompt: "当前问题", techniqueText: "命盘事实XYZ", materials: [first, second], template: null, conversationMessages: history,
      settings: { ...DEFAULT_ADVANCED_SETTINGS, historyMessageLimit: 2, maxMaterialsPerSend: 1, materialBudgetChars: 120, sourceContextInjectionEnabled: false },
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
    const template = createTemplateRecord({ name: "持久模版", content: "{{user_prompt}}" });
    expect(saveTemplates([template])).toBe(true);
    expect(loadTemplates()[0].name).toBe("持久模版");
    expect(saveActiveTemplateId(template.id)).toBe(true);
    expect(loadActiveTemplateId()).toBe(template.id);
    expect(saveActiveTemplateId(null)).toBe(true);
    expect(loadActiveTemplateId()).toBeNull();
    saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, materialBudgetChars: 999_999, historyMessageLimit: 0, maxMaterialsPerSend: 999 });
    const loaded = loadAdvancedSettings();
    expect(loaded.materialBudgetChars).toBe(AI_WORKSPACE_LIMITS.materialBudgetChars.max);
    expect(loaded.historyMessageLimit).toBe(AI_WORKSPACE_LIMITS.historyMessageLimit.min);
    expect(loaded.maxMaterialsPerSend).toBe(AI_WORKSPACE_LIMITS.maxMaterialsPerSend.max);
    expect(AI_WORKSPACE_STORAGE_KEYS.materials).toBe("xuanyu.ai.materials.v1");
    expect(AI_WORKSPACE_STORAGE_KEYS.templates).toBe("xuanyu.ai.templates.v1");
    expect(AI_WORKSPACE_STORAGE_KEYS.advanced).toBe("xuanyu.ai.advanced.v1");
  });

  it("模版变量构建器输出与预览一致的本轮账", () => {
    const note = material("预算资料", "内容".repeat(30));
    const built = buildPromptTemplateVariables({ userPrompt: "预览问题", techniqueText: "技法上下文", materials: [note], conversationMessages: [message("p1", "user", "前文")], settings: { ...DEFAULT_ADVANCED_SETTINGS, materialBudgetChars: 150 } });
    expect(built.values.user_prompt).toBe("预览问题");
    expect(built.values.source_context).toBe("技法上下文");
    expect(built.values.system_prompt).toContain("玄语");
    expect(built.values.conversation_history).toContain("[user] 前文");
    expect(built.material.injectedChars).toBeLessThanOrEqual(150);
    expect(built.values.retrieved_context).toBe(built.material.text);
  });
});

describe("外部 MCP 与搜索工具配置校验", () => {
  it("limits a loopback MCP session to advertised read-only tools and sends only approved arguments", async () => {
    const calls: any[] = [];
    let repeatCursor = false;
    await withLoopbackServer(async (request, response) => {
      const body = await readJsonBody(request);
      calls.push(body);
      if (body.method === "notifications/initialized") { response.writeHead(202).end(); return; }
      const result = body.method === "initialize" ? { protocolVersion: "2025-03-26", capabilities: { tools: {} } }
        : body.method === "tools/list" && body.params.cursor === "next-page"
          ? { tools: [{ name: "second", inputSchema: { type: "object" }, annotations: { readOnlyHint: true } }], ...(repeatCursor ? { nextCursor: "next-page" } : {}) }
          : body.method === "tools/list" ? { tools: [{ name: "lookup", description: "只读示例", inputSchema: { type: "object" }, annotations: { readOnlyHint: true } }, { name: "update", annotations: { readOnlyHint: false } }], nextCursor: "next-page" }
            : { content: [{ type: "text", text: "合成结果" }] };
      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result }));
    }, async baseUrl => {
      const config = { ...EMPTY_EXTERNAL_TOOLS, mcpEnabled: true, mcpUrl: `${baseUrl}/mcp` };
      const [list, read] = createExternalPiTools(config, fetch);
      const signal = new AbortController().signal;
      expect(calls).toHaveLength(0);
      const catalogue = await list.prepare({}, signal, "list", 1);
      expect(catalogue.content).toContain("lookup");
      expect(catalogue.content).toContain("second");
      expect(calls.filter(call => call.method === "tools/list").map(call => call.params)).toEqual([{}, { cursor: "next-page" }]);
      expect(catalogue.content).not.toContain("update");
      await expect(read.prepare({ tool: "update", arguments: {} }, signal, "denied", 2)).rejects.toThrow();
      const args = { tool: "lookup", arguments: { query: "合成输入" } };
      expect(read.authorize?.(args)).toContain("合成输入");
      expect((await read.prepare(args, signal, "read", 2)).content).toContain("合成结果");
      expect(calls.filter(call => call.method === "tools/call").map(call => call.params)).toEqual([{ name: "lookup", arguments: { query: "合成输入" } }]);
      repeatCursor = true;
      await expect(list.prepare({}, signal, "list-invalid", 3)).rejects.toThrow("分页游标无效");
      expect(() => read.authorize?.(args)).toThrow("先读取已准入的 MCP 工具清单");
      expect(createExternalPiTools({ ...config, mcpEnabled: false })).toEqual([]);
    });
  });

  it("sends public search or read parameters to the configured provider and reports request failure", async () => {
    const calls: { path: string; body: unknown }[] = [];
    await withLoopbackServer(async (request, response) => {
      calls.push({ path: request.url!, body: await readJsonBody(request) });
      if (request.url === "/extract") { response.writeHead(502).end(); return; }
      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify({ results: [{ title: "合成搜索结果" }] }));
    }, async baseUrl => {
      const config = { ...EMPTY_EXTERNAL_TOOLS, webSearchEnabled: true, webReadEnabled: true, webUrl: baseUrl };
      const [search, read] = createExternalPiTools(config, fetch);
      const signal = new AbortController().signal;
      const query = { query: "合成星历说明" };
      expect(search.authorize?.(query)).toContain(query.query);
      expect((await search.prepare(query, signal, "search", 1)).content).toContain("合成搜索结果");
      expect(() => read.authorize?.({ url: "http://localhost/document" })).toThrow();
      await expect(read.prepare({ url: "https://example.test/document" }, signal, "read", 1)).rejects.toThrow("502");
      expect(calls).toEqual([{ path: "/search", body: { query: query.query, max_results: 5 } }, { path: "/extract", body: { urls: ["https://example.test/document"] } }]);
    });
  });

  it("rejects redirects and bounds or cancels responses on the configured loopback search transport", async () => {
    const calls: string[] = [];
    await withLoopbackServer(async (request, response) => {
      calls.push(request.url!);
      if (request.url === "/redirect-target") { response.writeHead(500).end(); return; }
      const { query } = await readJsonBody(request);
      if (query === "redirect") { response.writeHead(302, { Location: "/redirect-target" }).end(); return; }
      response.setHeader("Content-Type", "application/json");
      if (query === "oversize") { response.end(JSON.stringify({ text: "x".repeat(128 * 1024) })); return; }
      response.write('{"data":"');
    }, async baseUrl => {
      const [search] = createExternalPiTools({ ...EMPTY_EXTERNAL_TOOLS, webSearchEnabled: true, webUrl: baseUrl }, fetch);
      const controller = new AbortController();
      const prepare = (query: string) => search.prepare({ query }, controller.signal, query, 1);
      await expect(prepare("redirect")).rejects.toThrow();
      expect(calls).toEqual(["/search"]);
      await expect(prepare("oversize")).rejects.toThrow("响应超过大小限制");
      const canceled = expect(prepare("cancel")).rejects.toMatchObject({ name: "AbortError" });
      await vi.waitFor(() => expect(calls).toHaveLength(3));
      controller.abort();
      await canceled;
      await expect(prepare("already-canceled")).rejects.toMatchObject({ name: "AbortError" });
      expect(calls).toEqual(["/search", "/search", "/search"]);
    }, true);
  });

  it("keeps search provider credentials separate from each other and from Tavily extraction", async () => {
    const calls: unknown[] = [];
    try {
      await withLoopbackServer(async (request, response) => {
        const body = await readJsonBody(request);
        calls.push({ method: request.method, path: request.url, body, brave: request.headers["x-subscription-token"], exa: request.headers["x-api-key"], bearer: request.headers.authorization });
        const results = [{ title: "合成结果", url: "https://example.test/planet", description: "已返回" }];
        response.setHeader("Content-Type", "application/json");
        response.end(JSON.stringify(request.url?.startsWith("/brave") ? { web: { results } } : { results }));
      }, async base => {
        const settings = {
          ...EMPTY_EXTERNAL_TOOLS, webSearchEnabled: true, webReadEnabled: true, webUrl: `${base}/tavily`, webToken: "extract-secret",
          searchProfiles: {
            brave: { url: `${base}/brave`, token: "brave-secret" }, exa: { url: `${base}/exa`, token: "exa-secret" },
            searxng: { url: `${base}/searxng`, token: "" }, custom: { url: `${base}/custom/query`, token: "custom-secret" },
          },
        };
        const signal = new AbortController().signal;
        for (const searchProvider of ["brave", "exa", "searxng", "custom"] as const) {
          saveAiExternalTools({ ...settings, searchProvider });
          const config = readAiExternalTools();
          expect(config.searchProvider).toBe(searchProvider);
          expect(config.searchProfiles).toEqual(settings.searchProfiles);
          const [search, read] = createExternalPiTools(config, fetch);
          expect(search.authorize?.({ query: "合成 1" })).toContain("合成 1");
          expect((await search.prepare({ query: "合成 1" }, signal, searchProvider, 1)).content).toContain("https://example.test/planet");
          if (searchProvider === "brave") await read.prepare({ url: "https://example.test/planet" }, signal, "read", 1);
        }
        expect(calls).toEqual([
          { method: "GET", path: "/brave/res/v1/web/search?q=%E5%90%88%E6%88%90+1&count=5", body: null, brave: "brave-secret" },
          { method: "POST", path: "/tavily/extract", body: { urls: ["https://example.test/planet"] }, bearer: "Bearer extract-secret" },
          { method: "POST", path: "/exa/search", body: { query: "合成 1", numResults: 5, contents: { text: true } }, exa: "exa-secret" },
          { method: "GET", path: "/searxng/search?q=%E5%90%88%E6%88%90+1&format=json", body: null },
          { method: "POST", path: "/custom/query", body: { query: "合成 1", maxResults: 5 }, bearer: "Bearer custom-secret" },
        ]);
        expect(createExternalPiTools({ ...settings, webSearchEnabled: false, webReadEnabled: false })).toEqual([]);
        expect(() => saveAiExternalTools({ ...settings, searchProvider: "exa", searchProfiles: {} })).toThrow("密钥");
      });
    } finally { localStorage.clear(); }
  });
});

describe("v3.12 按双盘来源分别重算", () => {
  const self = { id: "a", kind: "astrology", name: "张三", coreVersion: "test", params: { date: "1990-05-18", time: "10:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, gender: "male", options: { timeAlg: 1 } }, result: { objects: {} } };
  const partner = { ...self, id: "b", name: "李四", params: { ...self.params, date: "1992-03-07", time: "08:30:00", gender: "female" } };

  it("缺省西方宫制与参考端相同，显式整宫制仍保留", async () => {
    const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: syntheticAstrology(params) }));
    const other = { ...partner, params: { ...partner.params, hsys: 0 } };
    const computed = await preparePairTechniqueResults(self, other, ["natal"], { calculate });
    expect(computed.self.natal?.status).toBe("ready");
    expect(computed.partner.natal?.status).toBe("ready");
    expect(calculate.mock.calls.map(([, params]) => params.hsys)).toEqual([1, 0]);
  });

  it("印度盘重算西方本命失败时保持 missing，不回退原有恒星黄道星位", async () => {
    const india = { ...self, kind: "india", result: { chart: { objects: [{ id: "Sun", sign: "Aries", lon: 10 }] } } };
    const other = { ...india, id: "b", name: "李四" };
    const computed = await preparePairTechniqueResults(india, other, ["natal"], { calculate: async () => { throw Error("西方本命核心暂不可用"); } });
    const context = buildPairTechniqueContext(india, other, ["natal"], { computed });
    expect(context.layers.filter((layer) => layer.key.startsWith("technique:")).map((layer) => layer.status)).toEqual(["missing", "missing"]);
    expect(context.missingTechniques).toHaveLength(2);
    expect(context.fullText).toContain("西方本命核心暂不可用");
    expect(context.fullText).not.toContain("白羊座");
  });

  it("显式重算失败不会被旧直接结果覆盖", async () => {
    const chart = { ...self, result: { objects: { Sun: { sign: "Aries", lon: 10 } } } };
    const other = { ...chart, id: "b", name: "李四" };
    const computed = await preparePairTechniqueResults(chart, other, ["natal"], { calculate: async () => { throw Error("重新计算失败"); } });
    const context = buildPairTechniqueContext(chart, other, ["natal"], { computed });
    expect(context.techniquesUsed).toEqual([]);
    expect(context.missingTechniques).toHaveLength(2);
    expect(context.fullText).toContain("重新计算失败");
  });

  it("默认星盘通道只提交 PC 允许字段并保留本盘计算设置", async () => {
    const operation = vi.spyOn(api, "pcOperation").mockImplementation(async (request) => {
      validatePcOperation(request);
      return { ...pcFixture.result.primary, input: request.params, response: { ...pcFixture.result.primary.response, Result: syntheticAstrology(request.params) } } as any;
    });
    try {
      const calculated = await preparePairTechniqueResults(self, partner, ["natal"]);
      expect(calculated.self.natal?.status).toBe("ready");
      expect(calculated.partner.natal?.status).toBe("ready");
      expect(operation.mock.calls[0]?.[0].params).toMatchObject({ date: "1990/05/18", time: "10:00:00", lat: "39.9", lon: "116.4" });
      expect(operation.mock.calls[0]?.[0].params).not.toHaveProperty("latitude");
    } finally { operation.mockRestore(); }
  });

  it("历史纪年经默认 PC 通道分发时保留 BCE 负号和儒略历闰日", async () => {
    const operation = vi.spyOn(api, "pcOperation").mockImplementation(async (request) => {
      validatePcOperation(request);
      return { ...pcFixture.result.primary, input: request.params, response: { ...pcFixture.result.primary.response, Result: syntheticAstrology(request.params) } } as any;
    });
    try {
      const a = { ...self, params: { ...self.params, date: "-0300-07-05" } }, b = { ...partner, params: { ...partner.params, date: "1500-02-29" } };
      const computed = await preparePairTechniqueResults(a, b, ["natal"]);
      expect(computed.self.natal?.status).toBe("ready");
      expect(computed.partner.natal?.status).toBe("ready");
      expect(operation.mock.calls.map(([request]) => request.params.date)).toEqual(["-300/07/05", "1500/02/29"]);
      const stored = await preparePairTechniqueResults({ ...a, params: { ...a.params, date: "-300/07/05" } }, b, ["natal"]);
      expect(stored.self.natal?.status).toBe("ready");
      expect(operation.mock.calls.at(-2)?.[0].params.date).toBe("-300/07/05");
    } finally { operation.mockRestore(); }
  });

  it("零年、改历空档和实际不存在的日期不提交重算", async () => {
    for (const date of ["0000-01-01", "-0000-01-01", "1582-10-10", "1900-02-29"]) {
      const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: syntheticAstrology(params) }));
      const computed = await preparePairTechniqueResults({ ...self, params: { ...self.params, date } }, partner, ["natal"], { calculate });
      expect(computed.self.natal?.status, date).toBe("missing");
      expect(computed.partner.natal?.status, date).toBe("ready");
      expect(calculate, date).toHaveBeenCalledTimes(1);
      expect(calculate.mock.calls[0]?.[1].date, date).toBe(partner.params.date);
    }
  });

  it("AI validates and forwards positive and negative five-digit civil years intact", async () => {
    const operation = vi.spyOn(api, "pcOperation").mockImplementation(async request => {
      validatePcOperation(request);
      return { ...pcFixture.result.primary, input: request.params, response: { ...pcFixture.result.primary.response, Result: syntheticAstrology(request.params) } } as any;
    });
    try {
      const result = await preparePairTechniqueResults({ ...self, params: { ...self.params, date: "10001-03-15" } }, { ...partner, params: { ...partner.params, date: "-12000-01-01" } }, ["natal"]);
      expect(result.self.natal?.status).toBe("ready");
      expect(result.partner.natal?.status).toBe("ready");
      expect(operation.mock.calls.map(([request]) => request.params.date)).toEqual(["10001/03/15", "-12000/01/01"]);
    } finally { operation.mockRestore(); }
  });

  it("完整 PC 存档保留真实出生参数，可参与双盘技法重算", async () => {
    const pc = pairSourceChart({ ...pcFixture, id: "pc", name: "PC 本人" });
    expect(pc.kind).toBe("astrology");
    expect(pc.params.time).toBe(pcFixture.params.time);
    expect(pc.result).toEqual(pcFixture.result.primary.response.Result);
    const computed = await preparePairTechniqueResults(pc, partner, ["bazi"]);
    expect(computed.self.bazi?.status).toBe("ready");
    expect(computed.relationships[0]?.status).toBe("ready");
  });

  it("无需先打开技法页即取得两人八字/紫微和真实中式关系事实", async () => {
    const computed = await preparePairTechniqueResults(self, partner, ["bazi", "ziwei"], { calculate: syntheticZiweiContract });
    const context = buildPairTechniqueContext(self, partner, ["bazi", "ziwei"], { computed });
    const mine = context.layers.find((layer) => layer.key === "technique:bazi")!;
    const theirs = context.layers.find((layer) => layer.key === "technique:bazi@partner")!;
    expect(mine.status).toBe("ready"); expect(theirs.status).toBe("ready");
    expect(mine.content).toContain("1990"); expect(mine.content).not.toContain("1992-03-07");
    expect(theirs.content).toContain("1992"); expect(theirs.content).not.toContain("1990-05-18");
    expect(context.layers.find((layer) => layer.key === "technique:ziwei")?.status).toBe("ready");
    expect(context.layers.find((layer) => layer.key === "relationship:bazi")?.content).toContain("四柱逐柱对照");
    expect(context.layers.find((layer) => layer.key === "relationship:ziwei")?.content).toContain("四化入本人宫位");
    expect(context.fullText).not.toMatch(/undefined|NaN/);
    expect(context.fullText.length).toBeLessThanOrEqual(24000);
  });

  it("保存流派参与计算，改时刻后不会复用上一份双盘结果", async () => {
    const withSchool = { ...self, settings: { bazi: { school: "tiaohou", timeAlg: 1 } } };
    const computed = await preparePairTechniqueResults(withSchool, partner, ["bazi"]);
    const context = buildPairTechniqueContext(withSchool, partner, ["bazi"], { computed });
    expect(context.layers.find((layer) => layer.key === "relationship:bazi")?.content).toContain("本人调候派");
    const changed = { ...withSchool, params: { ...withSchool.params, time: "11:30:00" } };
    const stale = buildPairTechniqueContext(changed, partner, ["bazi"], { computed });
    expect(stale.layers.find((layer) => layer.key === "technique:bazi")?.status).toBe("missing");
    expect(stale.layers.some((layer) => layer.key === "relationship:bazi")).toBe(false);
  });

  it("比较盘请求带入两人各自日期时刻；真实相位进入独立关系层", async () => {
    const relative = await import("../src/ai/relativeMountComputation");
    const calculate = vi.spyOn(relative, "computeRelativeMount").mockResolvedValue({
      content: "Sun / Moon 120˚ 1.25", missing: [],
      sections: [{ name: "比较盘", status: "ready", content: "Sun / Moon 120˚ 1.25" }],
    });
    try {
      const computed = await preparePairTechniqueResults(self, partner, ["relative"]);
      expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ date: self.params.date, time: self.params.time, hsys: 1 }),
        expect.objectContaining({ date: partner.params.date, time: partner.params.time }), "relative", expect.anything());
      const context = buildPairTechniqueContext(self, partner, ["relative"], { computed });
      expect(context.layers.find((layer) => layer.key === "relationship:relative")?.content).toContain("120˚");
      expect(context.fullText).toContain("1.25");
      expect(context.fullText).not.toMatch(/undefined|NaN/);
    } finally { calculate.mockRestore(); }
  });

  it("吠陀子技法共用本盘真实计算，派生盘不会误用本命盘", async () => {
    const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: syntheticIndia(params) }));
    const divisional = vi.spyOn(await import("../src/ai/divisionalMountComputation"), "computeDivisionalMount").mockResolvedValue("独立十三分盘");
    try {
      const computed = await preparePairTechniqueResults(self, partner, ["nakshatra", "dasha", "hellenastro"], { calculate });
      expect(calculate.mock.calls.map(([kind]) => kind)).toEqual(["india", "india"]);
      expect(computed.self.nakshatra?.status).toBe("ready");
      expect(computed.partner.dasha?.status).toBe("ready");
      expect(computed.self.hellenastro?.content).toBe("独立十三分盘");
      expect(divisional).toHaveBeenCalledTimes(2);
    } finally { divisional.mockRestore(); }
  });

  it("印度盘已存分盘口径同时影响计算和文本标签", async () => {
    const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: syntheticIndia(params) }));
    const computed = await preparePairTechniqueResults({ ...self, settings: { india: { chartnum: 9, indiaAyanamsa: "raman", indiaHsys: 7 } } }, partner, ["vedic"], { calculate });
    expect(calculate.mock.calls[0]?.[1].chartnum).toBe(9);
    expect(computed.self.vedic?.content).toContain("分盘：D9");
    expect(computed.self.vedic?.content).toContain("Raman");
    expect(computed.self.vedic?.content).toContain("Sripati");
  });

  it("参数缺失和单个计算失败显式缺失，不回退无归属快照", async () => {
    const broken = { ...self, params: { date: "1990-05-18", time: "10:00:00" } };
    const computed = await preparePairTechniqueResults(broken, partner, ["bazi", "relative"], { calculate: async () => { throw Error("核心暂不可用"); } });
    const context = buildPairTechniqueContext(broken, partner, ["bazi", "relative"], { computed });
    expect(context.layers.find((layer) => layer.key === "technique:bazi")?.status).toBe("missing");
    expect(context.layers.find((layer) => layer.key === "technique:bazi@partner")?.status).toBe("ready");
    expect(context.fullText).toContain("缺少");
    expect(context.layers.some((layer) => layer.key === "relationship:bazi" && layer.status === "ready")).toBe(false);
  });
});
