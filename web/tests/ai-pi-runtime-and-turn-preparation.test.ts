import { describe, expect, it, vi } from "vitest";
import { spawnSync } from "node:child_process";
import { createPiRun, type PiRunOptions, type PiTool } from "../src/ai/piAgentRuntime";
import type { AiAgentActivity } from "../src/ai/AiAgentRun";
import { AiOutcomeUncertainError, type ChatMessage } from "../src/aiModelService";
import type { CaseTurn } from "../src/ai/caseConversation";
import { BUILTIN_BRIEF_PROMPT } from "../src/ai/commands";
import { dispatchSlashCommand } from "../src/ai/turn/slashCommandRouter";
import {
  applyToolDispatchToCaseTurn, buildAssistantTurnMessage, buildUserTurnMessage,
  formatMentionFocusedPrompt, recordMountedCaseFromText, resolveRequestedModelName,
  resolveTurnInterruptionState, validateRetrySendGuard,
} from "../src/ai/turn/turnPreparation";
import type { UseAiStreamTurnDeps } from "../src/ai/turn/turnTypes";
import type { Chart } from "../src/types";

describe("问策 Pi 工具回合", () => {
  const facts = "【太阳返照 · 2026】上升处女";
  const tool: PiTool = {
    name: "calculate_technique", label: "补算太阳返照", description: "计算当前命盘的太阳返照",
    parameters: { type: "object", properties: { key: { const: "solarreturn" } }, required: ["key"], additionalProperties: false },
    prepare: async () => ({ content: facts }),
  };

  function setup(overrides: Partial<PiRunOptions> = {}) {
    const controller = new AbortController();
    const activity: AiAgentActivity[] = [];
    const seen = vi.fn();
    const generate: PiRunOptions["generate"] = async (request) => {
      request.beforeDispatch();
      seen(request.messages, request.tools);
      if (seen.mock.calls.length === 1) return { text: "", toolCalls: [{ id: "step-1", name: tool.name, arguments: { key: "solarreturn" } }] };
      request.onChunk("以返照为依据", "核对");
      return { text: "以返照为依据。", toolCalls: [] };
    };
    const run = createPiRun({
      messages: [{ role: "system", content: "依据已确认的资料。" }, { role: "user", content: "看这一年" }],
      signal: controller.signal, generate, tools: [tool], ...overrides,
      onActivity: state => { activity.push(state); overrides.onActivity?.(state); },
    });
    return { run, controller, activity, seen };
  }

  async function atApproval(activity: AiAgentActivity[]) {
    await vi.waitFor(() => expect(activity.at(-1)?.phase).toBe("approval"));
    return activity.at(-1)!.steps.at(-1)!;
  }

  it("旧 Android WebView 缺弱引用 API 时仍能验证工具参数，且不会保留正则缓存", () => {
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", `
      import assert from 'node:assert/strict';
      const agent = import.meta.resolve('@earendil-works/pi-agent-core');
      delete globalThis.WeakRef;
      delete globalThis.FinalizationRegistry;
      const schema = await import(new URL('../../pi-schema/dist/shared.js', agent));
      assert.equal(schema.sharedRegex('^甲+$').test('甲甲'), true);
      assert.equal(schema.sharedRegex('^甲+$').test('乙'), false);
      assert.equal(schema.sharedRegex('\\\\-').test('-'), true);
      assert.equal(schema.sharedRegexCount(), 0);
    `], { cwd: process.cwd(), encoding: "utf8", timeout: 5000 });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it("工具前置规则在授权和执行之前拒绝，失败结果不会发出工具完成事件", async () => {
    const authorize = vi.fn(() => "对外参数"), prepare = vi.fn(async () => ({ content: facts })), after = vi.fn();
    const { run, seen } = setup({ tools: [{ ...tool, authorize, prepare }], denyTool: name => name === tool.name, onToolCompleted: after });
    await expect(run.answer).resolves.toMatchObject({ status: "complete", steps: [{ state: "denied" }] });
    expect(authorize).not.toHaveBeenCalled();
    expect(prepare).not.toHaveBeenCalled();
    expect(after).not.toHaveBeenCalled();
    expect(seen.mock.calls[1][0]).toContainEqual(expect.objectContaining({ isError: true }));
  });

  it("对外发送前单独确认，允许出站后仍按设置审核待纳入模型的结果", async () => {
    const authorize = vi.fn(() => "对外请求参数"), prepare = vi.fn(async () => ({ content: facts })), after = vi.fn();
    const { run, activity, seen } = setup({ tools: [{ ...tool, authorize, prepare }], reviewToolResults: true, onToolCompleted: after });
    const outbound = await atApproval(activity);
    expect(outbound).toMatchObject({ external: true, preview: "对外请求参数" });
    expect(prepare).not.toHaveBeenCalled();
    run.decide(outbound.id, true);
    await vi.waitFor(() => expect(activity.at(-1)?.steps.at(-1)).toMatchObject({ state: "approval", preview: facts }));
    expect(seen).toHaveBeenCalledOnce();
    run.decide(outbound.id, false);
    expect((await run.answer).status).toBe("complete");
    expect(prepare).toHaveBeenCalledOnce();
    expect(after).not.toHaveBeenCalled();
    expect(JSON.stringify(seen.mock.calls[1][0])).not.toContain(facts);
  });

  it("关闭当前外部连接后，批准也不会发出请求", async () => {
    let current = true;
    const prepare = vi.fn(async () => ({ content: facts }));
    const { run, activity } = setup({ tools: [{ ...tool, authorize: () => "参数", prepare }], isCurrent: () => current });
    const approval = await atApproval(activity);
    current = false;
    run.decide(approval.id, true);
    await run.answer;
    expect(prepare).not.toHaveBeenCalled();
  });

  it("默认将校验通过的工具结果纳入下一次请求，工具步骤仅显示状态", async () => {
    const order: string[] = [];
    const generate = vi.fn<PiRunOptions["generate"]>()
      .mockResolvedValueOnce({ text: "", toolCalls: [{ id: "step-1", name: tool.name, arguments: { key: "solarreturn" } }] })
      .mockImplementationOnce(async request => { order.push("请求"); request.beforeDispatch(); return { text: "以返照为依据。", toolCalls: [] }; });
    const { run, activity, controller } = setup({
      generate,
      onActivity: state => { if (state.steps.some(step => step.state === "sent") && !order.includes("已纳入请求")) order.push("已纳入请求"); },
    });
    try {
      await vi.waitFor(() => expect(generate).toHaveBeenCalledTimes(2), { timeout: 1_000 });
      await expect(run.answer).resolves.toMatchObject({ status: "complete", steps: [{ id: "step-1", label: tool.label, state: "sent" }] });
      expect(generate.mock.calls[1][0].messages).toContainEqual(expect.objectContaining({ role: "tool", content: facts, callId: "step-1" }));
      expect(order).toEqual(["请求", "已纳入请求"]);
      expect(activity.every(state => state.phase !== "approval" && state.steps.every(step => step.preview === undefined))).toBe(true);
    } finally { controller.abort(); await run.answer; }
  });

  it("自动发送前来源变化时，中止后续请求并将步骤标为未发送", async () => {
    let current = true;
    const { run, activity, controller, seen } = setup({
      isCurrent: () => current,
      onActivity: state => { if (state.steps.some(step => step.state === "ready")) current = false; },
    });
    try {
      await vi.waitFor(() => expect(activity.at(-1)?.phase).toBe("error"), { timeout: 1_000 });
      await expect(run.answer).resolves.toMatchObject({ status: "failed", steps: [{ id: "step-1", label: tool.label, state: "error", detail: "未发送" }] });
      expect(seen).toHaveBeenCalledOnce();
      expect(activity.every(state => state.steps.every(step => step.state !== "sent" && step.preview === undefined))).toBe(true);
    } finally { controller.abort(); await run.answer; }
  });

  it("只在批准后发送预览的原文，并在下一次模型请求加入附加要求", async () => {
    const after = vi.fn();
    const { run, activity, seen } = setup({ reviewToolResults: true, onToolCompleted: after });
    const approval = await atApproval(activity);
    expect(approval.preview).toBe(facts);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(run.steer("只看下半年")).toBe(true);
    expect(run.decide(approval.id, true)).toBe(true);
    expect(run.decide(approval.id, true)).toBe(false);
    await expect(run.answer).resolves.toMatchObject({ status: "complete", text: "以返照为依据。", reasoning: "核对", steering: [{ content: "只看下半年" }] });
    expect(seen.mock.calls[1][0]).toEqual(expect.arrayContaining([
      expect.objectContaining({ role: "tool", content: facts, callId: "step-1" }),
      expect.objectContaining({ role: "user", content: "只看下半年" }),
    ]));
    expect(activity.at(-1)?.steps.at(-1)?.state).toBe("approved");
    expect(after.mock.calls).toEqual([[tool.name]]);
  });

  it("拒绝后可继续回答，工具结果不会包含预览内容", async () => {
    const { run, activity, seen } = setup({ reviewToolResults: true });
    const approval = await atApproval(activity);
    run.decide(approval.id, false);
    expect((await run.answer).status).toBe("complete");
    expect(JSON.stringify(seen.mock.calls[1][0])).not.toContain(facts);
    expect(activity.at(-1)?.steps.at(-1)?.state).toBe("denied");
    expect(activity.at(-1)?.steps.at(-1)).not.toHaveProperty("preview");
  });

  it("批准等待时停止，延迟点击无法发出旧盘资料", async () => {
    const { run, activity, controller, seen } = setup({ reviewToolResults: true });
    const approval = await atApproval(activity);
    controller.abort();
    expect(run.decide(approval.id, true)).toBe(false);
    expect((await run.answer).status).toBe("aborted");
    expect(seen).toHaveBeenCalledTimes(1);
    expect(activity.at(-1)?.phase).toBe("stopped");
  });

  it("停止不响应取消的本机工具，也不采用稍后返回的内容", async () => {
    const preparing = vi.fn();
    const { run, activity, controller, seen } = setup({ tools: [{ ...tool, prepare: () => { preparing(); return new Promise(() => {}); } }] });
    await vi.waitFor(() => expect(preparing).toHaveBeenCalledOnce());
    controller.abort();
    await expect(run.answer).resolves.toMatchObject({ status: "aborted", steps: [{ state: "error", detail: "已停止" }] });
    expect(activity.at(-1)?.phase).toBe("stopped");
    expect(seen).toHaveBeenCalledTimes(1);
  }, 2_000);

  it("来源变更后，即使按下批准也不会发送已准备的旧内容", async () => {
    let current = true;
    const { run, activity, seen } = setup({ reviewToolResults: true, isCurrent: () => current });
    const approval = await atApproval(activity);
    current = false;
    expect(run.decide(approval.id, true)).toBe(false);
    await expect(run.answer).resolves.toMatchObject({ status: "failed", error: expect.any(Error) });
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it("保留普通对话中先显示的文本与原始失败", async () => {
    const failure = new Error("request uncertain");
    const { run } = setup({ tools: [], generate: async ({ onChunk }) => { onChunk("读到的内容", "推理"); throw failure; } });
    await expect(run.answer).resolves.toMatchObject({ status: "failed", text: "读到的内容", reasoning: "推理", error: failure });
  });

  it("后续模型请求在开始输出前失败时，仍返回之前可见的正文", async () => {
    const failure = new Error("continuation interrupted");
    const generate = vi.fn<PiRunOptions["generate"]>()
      .mockImplementationOnce(async ({ onChunk }) => {
        onChunk("我会先读取返照。", "准备计算");
        return { text: "我会先读取返照。", toolCalls: [{ id: "step-1", name: tool.name, arguments: { key: "solarreturn" } }] };
      })
      .mockRejectedValueOnce(failure);
    const { run } = setup({ generate });
    await expect(run.answer).resolves.toMatchObject({ status: "failed", text: "我会先读取返照。", reasoning: "准备计算", error: failure });
  });

  it("停止不响应取消的模型请求并丢弃随后到达的增量", async () => {
    const started = vi.fn(), onText = vi.fn();
    let emitLate: (() => void) | undefined;
    const { run, controller } = setup({ tools: [], onText, generate: ({ onChunk }) => { emitLate = () => onChunk("旧回答"); started(); return new Promise(() => {}); } });
    await vi.waitFor(() => expect(started).toHaveBeenCalledOnce());
    controller.abort();
    await expect(run.answer).resolves.toEqual({ status: "aborted" });
    emitLate?.();
    expect(onText).not.toHaveBeenCalledWith("旧回答", "");
  }, 2_000);
});

describe("AI turn pure TypeScript preparation engine", () => {
  const sampleChart: Chart = { id: "chart-1", name: "张三", kind: "bazi", recordType: "chart", aiSource: { namespace: "local", id: "chart-1" }, params: { date: "1995-06-15", time: "10:30" } } as unknown as Chart;
  const partnerChart: Chart = { id: "chart-2", name: "李四", kind: "bazi", recordType: "chart", aiSource: { namespace: "local", id: "chart-2" }, params: { date: "1996-08-20", time: "14:00" } } as unknown as Chart;

  it("enforces retry send guards across uncertain, altered, and annual interruption states", () => {
    const userMsg: ChatMessage = { id: "u1", role: "user", content: "今年事业运如何？", createdAt: 1 };
    const retryableAnswer: ChatMessage = { id: "a1", role: "assistant", content: "", createdAt: 2, interruption: { userId: "u1", state: "failed", askMode: "chat" } };
    const uncertainAnswer: ChatMessage = { id: "a2", role: "assistant", content: "", createdAt: 2, interruption: { userId: "u1", state: "uncertain", askMode: "chat" } };

    expect(validateRetrySendGuard({ retryAnswer: retryableAnswer, retryUser: userMsg, confirmedRetry: undefined, question: userMsg.content, hasActiveAnnual: false }))
      .toEqual({ ok: false, error: "请核对发送预览并确认重试，或取消本轮重试。" });
    expect(validateRetrySendGuard({ retryAnswer: uncertainAnswer, retryUser: userMsg, confirmedRetry: "a2", question: userMsg.content, hasActiveAnnual: false }))
      .toEqual({ ok: false, error: "请核对发送预览并确认重试，或取消本轮重试。" });
    expect(validateRetrySendGuard({ retryAnswer: retryableAnswer, retryUser: userMsg, confirmedRetry: "a1", question: "改了个问题", hasActiveAnnual: false }))
      .toEqual({ ok: false, error: "本轮重试沿用原问题。可取消重试后另发新问题。" });
    expect(validateRetrySendGuard({ retryAnswer: { ...retryableAnswer, interruption: { userId: "u1", state: "failed", askMode: "chat", annualYear: 2026 } }, retryUser: userMsg, confirmedRetry: "a1", question: userMsg.content, hasActiveAnnual: false }))
      .toEqual({ ok: false, error: "请先重新准备该年的流年结果。" });
    expect(validateRetrySendGuard({ retryAnswer: retryableAnswer, retryUser: userMsg, confirmedRetry: "a1", question: userMsg.content, hasActiveAnnual: false }))
      .toEqual({ ok: true });
  });

  it("formats mention-focused prompts and slash brief fallbacks deterministically", () => {
    expect(formatMentionFocusedPrompt("  /简评 ", null, true)).toBe(BUILTIN_BRIEF_PROMPT);
    expect(formatMentionFocusedPrompt("  请问事业走势  ", null, false)).toBe("请问事业走势");
    expect(formatMentionFocusedPrompt("看 @[八字:大运] 走势", {
      cleanedPrompt: "看大运走势",
      focusedSections: [
        { key: "bazi", techniqueLabel: "八字", section: "大运", excerpt: "甲子大运" },
        { key: "ziwei", techniqueLabel: "紫微斗数", section: "官禄宫", excerpt: "" },
      ],
      techniqueKeysToMount: ["bazi"], warnings: [],
    }, false)).toBe("看大运走势\n\n【本轮指定重点分段】\n— 八字 / 大运\n甲子大运\n\n— 紫微斗数 / 官禄宫");
  });

  it("resolves requested model names and interruption states accurately", () => {
    expect(resolveRequestedModelName("platform", "srv-1", undefined, { model: "c-1" })).toBe("本机规则引擎");
    expect(resolveRequestedModelName("server", "deepseek-reasoner", undefined, { model: "c-1" })).toBe("deepseek-reasoner");
    expect(resolveRequestedModelName("custom", "", { model: "claude-sonnet", profileId: "p1" } as never, { model: "c-1" })).toBe("claude-sonnet");
    expect(resolveRequestedModelName("custom", "", undefined, { model: "  " })).toBe("deepseek-chat");

    expect(resolveTurnInterruptionState({ error: new AiOutcomeUncertainError(), aborted: false, remotePending: false, stopped: false, partialText: "" })).toEqual({ uncertain: true, state: "uncertain" });
    expect(resolveTurnInterruptionState({ error: new DOMException("aborted", "AbortError"), aborted: true, remotePending: true, stopped: true, partialText: "partial" })).toEqual({ uncertain: true, state: "uncertain" });
    expect(resolveTurnInterruptionState({ error: new DOMException("aborted", "AbortError"), aborted: true, remotePending: false, stopped: true, partialText: "" })).toEqual({ uncertain: false, state: "stopped" });
    expect(resolveTurnInterruptionState({ error: new Error("timeout"), aborted: false, remotePending: false, stopped: false, partialText: "已有半段正文" })).toEqual({ uncertain: false, state: "partial" });
    expect(resolveTurnInterruptionState({ error: new Error("500"), aborted: false, remotePending: false, stopped: false, partialText: "   " })).toEqual({ uncertain: false, state: "failed" });
  });

  it("records mounted charts, techniques, and Pi Agent tool material citations without crashing on malformed JSON", () => {
    const caseTurn: CaseTurn = { sources: [], techniques: [], materialIds: [] };
    const recorded = recordMountedCaseFromText(caseTurn, "【八字】\n甲子...\n【紫微斗数】\n紫微...", {
      activeChart: sampleChart, partnerChart, mountedCase: { origin: "local", kind: "chart", id: "chart-1", name: "张三" },
      annualForSend: false, selectedTechniques: ["bazi", "ziwei"],
      techniqueSource: { layers: [{ key: "bazi", title: "八字" }, { key: "ziwei", title: "紫微斗数" }] },
      techniquesUsed: ["八字"],
    });
    expect(recorded).toBe(true);
    expect(caseTurn.paired).toBe(true);
    expect(caseTurn.sources).toHaveLength(2);
    expect(caseTurn.techniques).toEqual(["bazi"]);

    applyToolDispatchToCaseTurn(caseTurn, "read_enabled_materials", "【本机资料 · 滴天髓摘录】\n正文", {
      planMaterialItems: [{ id: "mat-1", name: "滴天髓摘录", injectedChars: 120 } as never, { id: "mat-2", name: "未注入", injectedChars: 0 } as never],
      recordMounted: () => false,
    });
    applyToolDispatchToCaseTurn(caseTurn, "search_materials", JSON.stringify({ hits: [{ materialId: "mat-3" }, { materialId: 42 }] }), { planMaterialItems: [], recordMounted: () => false });
    applyToolDispatchToCaseTurn(caseTurn, "search_materials", "{truncated-json", { planMaterialItems: [], recordMounted: () => false });
    expect(caseTurn.materialIds).toEqual(["mat-1", "mat-3"]);
  });

  it("builds user and assistant turn messages with mountedSources, turnContext, and interruption metadata", () => {
    const userMsg = buildUserTurnMessage({
      textToSend: "解析此造格局", structuredMode: false, activeChart: sampleChart, partnerChart,
      annualForSend: false, sourceContextInjectionEnabled: true, now: 1700000000000, createId: () => "u-fixed",
    });
    expect(userMsg).toEqual({ id: "u-fixed", role: "user", content: "解析此造格局", createdAt: 1700000000000, mountedSources: { self: "张三", partner: "李四" } });

    const assistantMsg = buildAssistantTurnMessage({
      answerId: "a-fixed", content: "格局清纯", reasoning: "先看月令", modelInfo: { provider: "server", model: "deepseek-reasoner" },
      steps: [], usedChart: true, activeChart: sampleChart,
      caseTurn: { sources: [{ origin: "local", kind: "chart", id: "chart-1", name: "张三" }], techniques: ["bazi"], materialIds: [] },
      annualYear: 2026, userMsgId: "u-fixed", piMode: "analysis", interruption: "partial", now: 1700000001000,
    });
    expect(assistantMsg.partial).toBe(true);
    expect(assistantMsg.interruption).toEqual({ userId: "u-fixed", state: "partial", askMode: "analysis", annualYear: 2026 });
    expect(assistantMsg.turnContext?.kind).toBe("chart");
    expect(assistantMsg.turnContext?.annualYear).toBe(2026);
    expect(assistantMsg.turnContext?.techniques?.length).toBe(1);
  });

  it("routes slash commands through dispatchSlashCommand with pure injected deps", async () => {
    let helpArg: string | null = null, statusOpen = false, doctorOpen = false, resumeOpen = false, sideArg: string | null = null, forkedId = "", lastError = "", lastQuestion = "pending";
    const deps = {
      commandContext: { skills: [], hasChart: true, hasPartner: false, messageCount: 2, canCompact: true, canPlan: true, canTools: true, canCompare: true, canOrchestrate: true, hasAssistantAnswer: true },
      conversationMessages: [], chatMessages: [{ id: "m-last", role: "assistant", content: "ok", createdAt: 1 }],
      setError: (v: string) => { lastError = v; }, setPendingComparison: () => {}, setPendingOrchestration: () => {}, setPendingSkill: () => {},
      setCommandHelp: (v: string | null) => { helpArg = v; }, setShowConversationStatus: (v: boolean) => { statusOpen = v; },
      setIsDoctorOpen: (v: boolean) => { doctorOpen = v; }, setIsResumeOpen: (v: boolean) => { resumeOpen = v; },
      setSideQuestion: (v: string | null) => { sideArg = v; }, setQuestion: (v: string) => { lastQuestion = v; },
      branchConversation: (id: string) => { forkedId = id; return true; },
    } as unknown as UseAiStreamTurnDeps;

    expect(await dispatchSlashCommand(deps, { name: "help", argsText: "流年", raw: "/help 流年" }, "/help 流年")).toBe("handled");
    expect(helpArg).toBe("流年");
    expect(lastQuestion).toBe("");
    expect(await dispatchSlashCommand(deps, { name: "status", argsText: "", raw: "/status" }, "/status")).toBe("handled");
    expect(statusOpen).toBe(true);
    expect(await dispatchSlashCommand(deps, { name: "doctor", argsText: "", raw: "/doctor" }, "/doctor")).toBe("handled");
    expect(doctorOpen).toBe(true);
    expect(await dispatchSlashCommand(deps, { name: "resume", argsText: "", raw: "/resume" }, "/resume")).toBe("handled");
    expect(resumeOpen).toBe(true);
    expect(await dispatchSlashCommand(deps, { name: "side", argsText: "补问一句", raw: "/side 补问一句" }, "/side 补问一句")).toBe("handled");
    expect(sideArg).toBe("补问一句");
    expect(await dispatchSlashCommand(deps, { name: "fork", argsText: "", raw: "/fork" }, "/fork")).toBe("handled");
    expect(forkedId).toBe("m-last");
    expect(lastError).toBe("");
  });
});
