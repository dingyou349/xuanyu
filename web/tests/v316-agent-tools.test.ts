import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AYAN_MAX_SLOTS,
  CUSTOM_AYAN_STORAGE_KEY,
  CUSTOM_TERMS_STORAGE_KEY,
  SAVE_ZERI_SCHEME_MAX_CHARS,
  ZERI_SCHEME_MAX,
  ZERI_SCHEME_SCHOOLS,
  createV316PiTools,
  executeListAssistantConfig,
  executeListZeriSchemes,
  executeSaveCustomCalibre,
  executeSaveZeriCase,
  executeSaveZeriScheme,
  executeStartConversation,
  jdOfYear,
  listConfiguredModels,
  minuteTextOf,
  pickTextOf,
  termsTableProblem,
  undoCustomCalibre,
} from "../src/ai/v316AgentTools";
import { createPiRun } from "../src/ai/piAgentRuntime";
import { noteProgressTool } from "../src/ai/noteProgressTool";
import type { AiAgentActivity } from "../src/ai/AiAgentRun";
import { createPiTools } from "../src/ai/piToolCatalog";
import {
  CUSTOM_PROFILES_STORAGE_KEY,
  getChatSessions,
  SESSIONS_STORAGE_KEY,
} from "../src/aiModelService";
import {
  AI_WORKSPACE_STORAGE_KEYS,
  DEFAULT_ADVANCED_SETTINGS,
  saveActiveTemplateId,
  saveBundles,
  saveTemplates,
} from "../src/ai/aiWorkspaceStore";
import { savePersonalStyle } from "../src/ai/personalStyle";
import { savePersonalStyleLayer } from "../src/ai/personalStyleLayers";
import { saveSkillPack } from "../src/ai/skillPacks";
import { saveModelProfile, updateModelRoute } from "../src/ai/modelRouting";
import { saveDeniedTools } from "../src/ai/taskSchedule";
import { createArchiveRecord, summarize, type ArchiveRecord, type ArchiveSummary } from "../src/archive/types";

describe("note_progress", () => {
  it("matches the reference runner for normalization and rejected arguments", async () => {
    const run = async (items: unknown[]) => JSON.parse((await noteProgressTool.prepare(
      { items }, new AbortController().signal, "note", 1,
    )).content);
    expect(await run([{ text: "先看八字", status: "done" }, { text: " 再看紫微 ", status: "doing" }, { text: "综合" }]))
      .toEqual({ ok: true, data: { items: [
        { text: "先看八字", status: "done" }, { text: "再看紫微", status: "doing" }, { text: "综合", status: "todo" },
      ], done: 1, total: 3 }, summary: "进度 1/3:再看紫微" });
    expect(await run(Array.from({ length: 21 }, (_, index) => ({ text: String(index) }))))
      .toEqual({ ok: false, code: "E_ARGS_INVALID" });
    expect(await run([{ text: "x", status: "nope" }])).toEqual({ ok: false, code: "E_ARGS_INVALID" });
  });

  it("replaces the live checklist across tool rounds without a review prompt", async () => {
    const activities: AiAgentActivity[] = [];
    let round = 0;
    const run = createPiRun({
      messages: [{ role: "user", content: "比较两个口径" }],
      signal: new AbortController().signal,
      tools: [noteProgressTool],
      onActivity: (activity) => activities.push(activity),
      async generate(request) {
        request.beforeDispatch();
        round += 1;
        if (round > 2) return { text: "查询完成。", toolCalls: [] };
        return { text: "", toolCalls: [{
          id: `progress-${round}`,
          name: "note_progress",
          arguments: { items: round === 1
            ? [{ text: "确认输入", status: "doing" }, { text: "对照" }]
            : [{ text: "对照", status: "doing" }, { text: "归纳", status: "done" }] },
        }] };
      },
    });
    expect((await run.answer).status).toBe("complete");
    expect(activities.some(({ progress }) => progress?.summary === "进度 0/2:确认输入")).toBe(true);
    expect(activities.at(-1)?.progress).toEqual({
      summary: "进度 1/2:对照", items: [{ text: "对照", status: "doing" }, { text: "归纳", status: "done" }],
    });
    expect(activities.some(({ phase }) => phase === "approval")).toBe(false);
  });

  it("keeps the last accepted checklist when the next progress report is denied", async () => {
    const activities: AiAgentActivity[] = [];
    let round = 0;
    const run = createPiRun({
      messages: [{ role: "user", content: "比较两个口径" }],
      signal: new AbortController().signal,
      tools: [noteProgressTool],
      reviewToolResults: true,
      onActivity: (activity) => activities.push(activity),
      async generate(request) {
        request.beforeDispatch();
        round += 1;
        if (round > 2) return { text: "查询完成。", toolCalls: [] };
        return { text: "", toolCalls: [{
          id: `review-progress-${round}`,
          name: "note_progress",
          arguments: { items: [{ text: round === 1 ? "已接受" : "被拒绝" }] },
        }] };
      },
    });
    const pending = () => activities.at(-1)?.steps.find(({ state }) => state === "approval");
    await vi.waitFor(() => expect(pending()?.id).toBe("review-progress-1"));
    expect(activities.at(-1)?.progress).toBeUndefined();
    expect(run.decide("review-progress-1", true)).toBe(true);
    await vi.waitFor(() => expect(pending()?.id).toBe("review-progress-2"));
    expect(activities.at(-1)?.progress?.items).toEqual([{ text: "已接受", status: "todo" }]);
    expect(run.decide("review-progress-2", false)).toBe(true);
    expect((await run.answer).status).toBe("complete");
    expect(activities.at(-1)?.progress?.items).toEqual([{ text: "已接受", status: "todo" }]);
    expect(activities.some(({ progress }) => progress?.items.some(({ text }) => text === "被拒绝"))).toBe(false);
  });
});

const EGYPT_TERMS = [
  [["jupiter", 6], ["venus", 6], ["mercury", 8], ["mars", 5], ["saturn", 5]],
  [["venus", 8], ["mercury", 6], ["jupiter", 8], ["saturn", 5], ["mars", 3]],
  [["mercury", 6], ["jupiter", 6], ["venus", 5], ["mars", 7], ["saturn", 6]],
  [["mars", 7], ["venus", 6], ["mercury", 6], ["jupiter", 7], ["saturn", 4]],
  [["jupiter", 6], ["venus", 5], ["saturn", 7], ["mercury", 6], ["mars", 6]],
  [["mercury", 7], ["venus", 10], ["jupiter", 4], ["mars", 7], ["saturn", 2]],
  [["saturn", 6], ["mercury", 8], ["jupiter", 7], ["venus", 7], ["mars", 2]],
  [["mars", 7], ["venus", 4], ["mercury", 8], ["jupiter", 5], ["saturn", 6]],
  [["jupiter", 12], ["venus", 5], ["mercury", 4], ["saturn", 5], ["mars", 4]],
  [["mercury", 7], ["jupiter", 7], ["venus", 8], ["saturn", 4], ["mars", 4]],
  [["mercury", 7], ["venus", 6], ["jupiter", 7], ["mars", 5], ["saturn", 5]],
  [["venus", 12], ["jupiter", 4], ["mercury", 3], ["mars", 9], ["saturn", 2]],
];

beforeEach(() => {
  localStorage.clear();
});

describe("XingQue v3.16.0 agent tools (non-dianji)", () => {
  describe("1. list_models & start_conversation", () => {
    it("lists configured models without ever leaking API keys or custom headers", () => {
      localStorage.setItem(
        CUSTOM_PROFILES_STORAGE_KEY,
        JSON.stringify({
          version: 2,
          selection: { providerId: "ds", modelId: "deepseek-reasoner" },
          profiles: [
            {
              id: "ds",
              name: "DeepSeek 主力",
              models: ["deepseek-chat", "deepseek-reasoner"],
              config: {
                providerPreset: "deepseek",
                endpoint: "https://api.deepseek.com/v1",
                apiKey: "sk-TOP-SECRET-KEY-999",
                model: "deepseek-chat",
                temperature: 0.7,
                maxTokens: 4096,
                extraHeadersJson: JSON.stringify({ "X-Private-Secret": "super-secret-header" }),
              },
            },
          ],
        }),
      );

      const res = listConfiguredModels({ activeServerModel: "xuanyu-pro" });
      const serialized = JSON.stringify(res);
      expect(serialized).not.toContain("sk-TOP-SECRET-KEY-999");
      expect(serialized).not.toContain("super-secret-header");
      expect(res.items.map((x) => x.selection)).toEqual([
        "server::xuanyu-pro",
        "ds::deepseek-chat",
        "ds::deepseek-reasoner",
      ]);
      expect(res.items.find((x) => x.selection === "ds::deepseek-reasoner")?.current).toBe(true);
    });

    it("creates and persists a new conversation with combo/template and rejects unknown model", () => {
      saveTemplates([
        { id: "tpl-1", name: "简明断语", content: "先结论后依据", createdAt: 1, updatedAt: 2 },
      ]);
      saveBundles([
        {
          id: "combo-1",
          name: "流年组合",
          materialIds: ["mat-a"],
          templateId: "tpl-1",
          techniqueKeys: ["bazi", "ziwei"],
          mode: "custom",
          systemPrompt: "遵循古典口径",
          settings: DEFAULT_ADVANCED_SETTINGS,
          createdAt: 10,
        },
      ]);

      expect(() =>
        executeStartConversation({ question: "测明年运势", model: "nonexistent::m" }),
      ).toThrow("没有这个模型");

      const created = executeStartConversation({
        question: "请结合八字与紫微看 2027 年事业变动",
        title: "2027事业推演",
        recordId: "local:abc123",
        comboId: "combo-1",
        templateId: "tpl-1",
      });

      expect(created.title).toBe("2027事业推演");
      expect(created.mounted.recordId).toBe("local:abc123");
      expect(created.mounted.techniques).toEqual(["bazi", "ziwei"]);
      expect(created.mounted.materialIds).toEqual(["mat-a"]);

      const sessions = getChatSessions();
      expect(sessions).toHaveLength(1);
      expect(sessions[0].id).toBe(created.conversationId);
      expect(sessions[0].messages[0].content).toContain("2027 年事业变动");
      expect(sessions[0].sessionSystemPrompt).toContain("遵循古典口径");
      expect(sessions[0].sessionSystemPrompt).toContain("先结论后依据");
    });
  });

  describe("2. list_assistant_config", () => {
    it("reads templates, skills, combos, persona, modelRoutes, and automationRules safely", async () => {
      saveTemplates([
        { id: "tpl-1", name: "事业模版", content: "按官禄宫与财帛宫拆解", createdAt: 1, updatedAt: 100 },
        { id: "tpl-2", name: "婚恋模版", content: "看夫妻宫与桃花", createdAt: 2, updatedAt: 200 },
      ]);
      saveActiveTemplateId("tpl-2");
      saveSkillPack(
        {
          id: "skill_career",
          name: "事业专题技能",
          history: [],
          systemPrompt: "严谨求证",
          skill: {
            version: 1,
            triggers: ["career_check"],
            requires: "chart",
            techniqueKeys: ["bazi"],
            promptTemplate: "分析 {{source}} 事业",
            argsSpec: [],
            outputFormat: "三段式",
            schoolNote: "子平口径",
            description: "事业专项诊断",
          },
        },
        new Set(["bazi"]),
      );
      saveBundles([
        {
          id: "combo-a",
          name: "奇门断事套装",
          materialIds: ["m1"],
          templateId: null,
          techniqueKeys: ["qimen"],
          mode: "platform",
          systemPrompt: "以值符值使为纲",
          settings: DEFAULT_ADVANCED_SETTINGS,
          createdAt: 50,
        },
      ]);
      savePersonalStyle({ text: "先断吉凶再述应期", enabled: true });
      savePersonalStyleLayer("technique", "qimen", "重门迫击刑");
      updateModelRoute("final", { model: "deepseek-reasoner", temperature: 0.4 });
      saveModelProfile("严谨档");
      saveDeniedTools("owner-1", "search_web");

      const tpls = await executeListAssistantConfig({ kind: "templates", query: "事业" });
      expect(tpls.total).toBe(1);
      expect((tpls.items as Array<{ id: string }>)[0].id).toBe("tpl-1");

      const tplDetail = await executeListAssistantConfig({ kind: "templates", id: "tpl-2" });
      expect((tplDetail.item as { text: string }).text).toContain("夫妻宫");

      const skills = await executeListAssistantConfig({ kind: "skills" });
      expect(skills.total).toBe(1);
      expect((skills.items as Array<{ id: string }>)[0].id).toBe("skill_career");

      const combos = await executeListAssistantConfig({ kind: "combos", id: "combo-a" });
      expect((combos.item as { systemPrompt: string }).systemPrompt).toContain("值符值使");

      const persona = await executeListAssistantConfig({ kind: "persona" });
      expect((persona.item as { enabled: boolean; techniqueLayerCount: number; text: string })).toMatchObject({
        enabled: true,
        techniqueLayerCount: 1,
        text: "先断吉凶再述应期",
      });

      const routes = await executeListAssistantConfig({ kind: "modelRoutes" });
      expect(routes.activeProfile).toBe("严谨档");
      expect((routes.items as Array<{ slot: string; model: string }>).find((s) => s.slot === "final")?.model).toBe(
        "deepseek-reasoner",
      );

      const rules = await executeListAssistantConfig(
        { kind: "automationRules" },
        {
          owner: "owner-1",
          listScheduledTasks: async () => [
            { id: "sched-1", title: "每日晨报", status: "scheduled", schedule: { type: "daily", time: "08:00" }, kind: "daily-brief" },
          ],
        },
      );
      expect(rules.total).toBe(1);
      expect(rules.deniedTools).toEqual(["search_web"]);
    });
  });

  describe("3. list_zeri_schemes & save_zeri_scheme", () => {
    it("supports all 10 schools, additive-only saving, duplicate rejection, and capacity guard", async () => {
      expect(ZERI_SCHEME_SCHOOLS).toHaveLength(10);
      const tree = { type: "week_day", params: { values: ["六", "日"] } };
      const saved = await executeSaveZeriScheme({
        school: "huangli",
        name: "周末吉日",
        conditions: tree,
        calibre: { startDate: "2026-10-01", endDate: "2026-10-31", zone: "+08:00" },
      });
      expect(saved.school).toBe("huangli");
      expect(saved.total).toBe(1);

      // Duplicate name rejected without overwriting
      await expect(
        executeSaveZeriScheme({ school: "huangli", name: "  周末吉日 ", conditions: tree }),
      ).rejects.toThrow("已有同名方案");

      // Size limit rejected
      await expect(
        executeSaveZeriScheme({
          school: "huangli",
          name: "超大方案",
          conditions: { type: "week_day", params: { pad: "x".repeat(SAVE_ZERI_SCHEME_MAX_CHARS + 10) } },
        }),
      ).rejects.toThrow("方案太大");

      const listed = await executeListZeriSchemes({ school: "huangli", history: true });
      expect(listed.total).toBe(1);
      expect((listed.schemes as Array<{ name: string; calibre: { zone: string } }>)[0]).toMatchObject({
        name: "周末吉日",
        calibre: { zone: "+08:00" },
      });

      // Capacity guard at ZERI_SCHEME_MAX (60)
      localStorage.setItem(
        "horosa.zeri.qimen.schemes.v1",
        JSON.stringify({
          version: 1,
          schemes: Array.from({ length: ZERI_SCHEME_MAX }, (_, i) => ({
            id: `s_${i}`,
            name: `方案${i}`,
            savedAt: "2026-01-01T00:00:00.000Z",
            config: {},
            tree: {},
          })),
          history: [],
        }),
      );
      await expect(
        executeSaveZeriScheme({ school: "qimen", name: "第61个", conditions: { type: "test" } }),
      ).rejects.toThrow(`已达上限（${ZERI_SCHEME_MAX} 个）`);
    });
  });

  describe("4. save_zeri_case", () => {
    it("formats signed years, runs huangli scan, saves archive case, deduplicates, and notifies callback", async () => {
      expect(pickTextOf({ start: "-0200-05-01" })).toBe("-0200-05-01 12:00:00");
      expect(minuteTextOf("-0200-05-01 12:00:00")).toBe("-0200-05-01 12:00");

      const stored: ArchiveRecord[] = [];
      const mockRepo = {
        async listLocal(): Promise<ArchiveSummary[]> {
          return stored.map((rec) => summarize(rec));
        },
        async saveLocal(chart: any, metadata: any): Promise<ArchiveRecord> {
          const rec = createArchiveRecord(chart, metadata);
          stored.push(rec);
          return rec;
        },
        async updateLocal(id: string, changes: { tags?: string[] }): Promise<ArchiveRecord> {
          const idx = stored.findIndex((item) => item.id === id);
          if (idx < 0) throw new Error("not found");
          stored[idx] = { ...stored[idx], ...(changes.tags ? { tags: changes.tags } : {}) };
          return stored[idx];
        },
      };
      const onWritten = vi.fn();

      const args = {
        school: "huangli",
        start: "2026-10-17",
        end: "2026-10-23",
        conditions: { type: "week_day", params: { values: ["六", "日"] } },
        pick: 1,
        event: "周末搬家择吉",
        question: "选周末入宅",
        tags: ["入宅"],
      };

      const first = await executeSaveZeriCase(args, { archiveRepo: mockRepo, onLocalArchiveWritten: onWritten });
      expect(first.created).toBe(true);
      expect(first.duplicate).toBe(false);
      expect(first.pick).toBe("2026-10-17 12:00:00");
      expect(onWritten).toHaveBeenCalledOnce();
      expect(stored).toHaveLength(1);
      expect(stored[0].settings).toMatchObject({ schema: "zeri-huangli-v1", module: "huanglizeri" });

      // Deduplicated when invoked again with identical inputs
      const second = await executeSaveZeriCase(args, { archiveRepo: mockRepo, onLocalArchiveWritten: onWritten });
      expect(second.created).toBe(false);
      expect(second.duplicate).toBe(true);
      expect(second.cid).toBe(first.cid);
      expect(stored).toHaveLength(1);

      // Explicit allowDuplicate creates a second copy
      const third = await executeSaveZeriCase(
        { ...args, allowDuplicate: true },
        { archiveRepo: mockRepo, onLocalArchiveWritten: onWritten },
      );
      expect(third.created).toBe(true);
      expect(stored).toHaveLength(2);
    });
  });

  describe("5. save_custom_calibre", () => {
    it("validates, persists, detects no-op, and safely undoes custom terms", () => {
      expect(termsTableProblem(EGYPT_TERMS, "昼表")).toBe("");
      const badSum = EGYPT_TERMS.map((row, idx) =>
        idx === 0 ? [["jupiter", 6], ["venus", 6], ["mercury", 8], ["mars", 5], ["saturn", 4]] : row,
      );
      expect(termsTableProblem(badSum, "昼表")).toContain("恰好 30");

      const dupStar = EGYPT_TERMS.map((row, idx) =>
        idx === 0 ? [["jupiter", 6], ["jupiter", 6], ["mercury", 8], ["mars", 5], ["saturn", 5]] : row,
      );
      expect(termsTableProblem(dupStar, "昼表")).toContain("五星要各占一段");

      const written = executeSaveCustomCalibre({ kind: "terms", day: EGYPT_TERMS });
      expect(written.hadTable).toBe(false);
      expect(localStorage.getItem(CUSTOM_TERMS_STORAGE_KEY)).toBeTruthy();

      // Identical table rejected as no-op
      expect(() => executeSaveCustomCalibre({ kind: "terms", day: EGYPT_TERMS })).toThrow("完全相同");

      // Undo restores empty state
      expect(undoCustomCalibre(written.undo.payload)).toEqual({ ok: true });
      expect(localStorage.getItem(CUSTOM_TERMS_STORAGE_KEY)).toBeNull();
    });

    it("validates, persists, caps, and safely undoes custom ayanamsa slots", () => {
      expect(jdOfYear(2000)).toBe(2451545.0);
      expect(() => executeSaveCustomCalibre({ kind: "ayanamsa", name: "缺历元", deg: 23.85 })).toThrow("其中之一");
      expect(() =>
        executeSaveCustomCalibre({ kind: "ayanamsa", name: "双历元", epochYear: 2000, epochJd: 2451545, deg: 23.85 }),
      ).toThrow("其中之一");

      const saved = executeSaveCustomCalibre({
        kind: "ayanamsa",
        name: "自定义拉希里",
        epochYear: 2000,
        deg: 23.856,
        select: true,
      });
      expect(saved.slotIndex).toBe(0);
      expect(saved.selected).toBe(true);

      // Duplicate name rejected
      expect(() =>
        executeSaveCustomCalibre({ kind: "ayanamsa", name: "自定义拉希里", epochYear: 2000, deg: 23.856 }),
      ).toThrow("已有同名槽位");

      // Undo removes the slot cleanly
      expect(undoCustomCalibre(saved.undo.payload)).toEqual({ ok: true });
      expect(JSON.parse(localStorage.getItem(CUSTOM_AYAN_STORAGE_KEY) || "{}").slots).toEqual([]);

      // 10-slot limit rejected
      localStorage.setItem(
        CUSTOM_AYAN_STORAGE_KEY,
        JSON.stringify({
          slots: Array.from({ length: AYAN_MAX_SLOTS }, (_, i) => ({ name: `槽${i}`, t0: 2451545, deg: i })),
          current: 0,
        }),
      );
      expect(() =>
        executeSaveCustomCalibre({ kind: "ayanamsa", name: "第11个", epochJd: 2451545, deg: 24 }),
      ).toThrow(`已满 ${AYAN_MAX_SLOTS} 个槽位`);
    });
  });

  describe("6. Pi runtime wiring & approval gate", () => {
    it("exposes scoped non-dianji tools and excludes Stage-2 dianji tools", () => {
      const dummyOptions = {
        source: { sourceText: "", sourceEnabled: false, materialsText: "", materialsEnabled: false, records: [] },
        contextBlocked: false,
        isCurrent: () => true,
        chartBudgetChars: 8000,
      };
      const allNames = new Set([
        ...createPiTools("analysis", dummyOptions, null).map((t) => t.name),
        ...createPiTools("reference", dummyOptions, null).map((t) => t.name),
        ...createPiTools("archives", dummyOptions, null).map((t) => t.name),
      ]);
      for (const expected of [
        "list_models",
        "list_assistant_config",
        "start_conversation",
        "list_zeri_schemes",
        "save_zeri_scheme",
        "save_zeri_case",
        "save_custom_calibre",
      ]) {
        expect(allNames.has(expected)).toBe(true);
      }
      // Stage 2 dianji tools MUST NOT be present yet
      expect(allNames.has("list_books")).toBe(false);
      expect(allNames.has("search_dianji")).toBe(false);
      expect(allNames.has("read_dianji")).toBe(false);
    });

    it("gates local write tools behind explicit user approval and never mutates storage when denied", async () => {
      const tools = createV316PiTools("analysis");
      const saveCalibre = tools.find((t) => t.name === "save_custom_calibre")!;
      expect(saveCalibre.authorizationScope).toBe("local");

      const controller = new AbortController();
      const activities: any[] = [];
      let round = 0;
      const run = createPiRun({
        messages: [{ role: "user", content: "新增自定义岁差槽" }],
        signal: controller.signal,
        tools: [saveCalibre],
        onActivity: (a) => activities.push(a),
        generate: async (req) => {
          req.beforeDispatch();
          round += 1;
          if (round === 1) {
            return {
              text: "",
              toolCalls: [
                {
                  id: "call-1",
                  name: "save_custom_calibre",
                  arguments: { kind: "ayanamsa", name: "待确认槽", epochYear: 2000, deg: 24.0, select: true },
                },
              ],
            };
          }
          return { text: "已按您的选择取消写入。", toolCalls: [] };
        },
      });

      await vi.waitFor(() => expect(activities.at(-1)?.phase).toBe("approval"));
      const pendingStep = activities.at(-1).steps.at(-1);
      expect(pendingStep.localWrite).toBe(true);
      expect(pendingStep.preview).toContain("待确认槽");
      // Before decision, storage is completely untouched
      expect(localStorage.getItem(CUSTOM_AYAN_STORAGE_KEY)).toBeNull();

      // Deny the write
      run.decide(pendingStep.id, false);
      const outcome = await run.answer;
      expect(outcome.status).toBe("complete");
      expect(localStorage.getItem(CUSTOM_AYAN_STORAGE_KEY)).toBeNull();
      expect(localStorage.getItem(SESSIONS_STORAGE_KEY)).toBeNull();
      expect(localStorage.getItem(AI_WORKSPACE_STORAGE_KEYS.templates)).toBeNull();
    });
  });
});
