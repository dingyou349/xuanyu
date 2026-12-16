import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AIPanel } from "../src/AIPanel";
import { openAiHistory, openAiTaskCenter } from "./helpers/aiWorkspaceNavigation";
import { setSession } from "../src/api";
import { scheduledTaskStore } from "../src/ai/scheduledTaskStore";
import type { Session } from "../src/types";
import { getChatSessions, getDefaultCustomConfig, saveChatSessions, setStoredAiMode, streamChatCompletion, upsertChatSession } from "../src/aiModelService";
import { DEFAULT_ADVANCED_SETTINGS, sanitizeAdvancedSettings, saveAdvancedSettings } from "../src/ai/aiWorkspaceStore";
import { evaluateContextUsage, isAtAutoCompactThreshold, shouldAutoCompactContext } from "../src/ai/utilityTasks";

vi.mock("../src/aiModelService", async (importOriginal) => ({ ...await importOriginal<typeof import("../src/aiModelService")>(), streamChatCompletion: vi.fn(async () => "摘要结果") }));
vi.mock("../src/ai/scheduledTaskStore", async original => {
  const actual = await original<typeof import("../src/ai/scheduledTaskStore")>();
  const { IDBFactory } = await import("fake-indexeddb");
  return { ...actual, scheduledTaskStore: new actual.ScheduledTaskStore(new IDBFactory(), "scheduled-conversation-integration") };
});
vi.mock("../src/archive/repository", () => ({ archiveRepository: { listLocal: vi.fn(async () => []), getLocal: vi.fn() } }));

describe("对话压缩提醒与自动压缩", () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); vi.mocked(streamChatCompletion).mockReset().mockResolvedValue("摘要结果"); });

  const makeRepeatMessages = (char: string) =>
    Array.from({ length: 4 }, (_, i) => ({ id: `m${i}`, role: i % 2 ? "assistant" as const : "user" as const, content: char.repeat(1800), createdAt: i + 1 }));

  it("达到阈值只提醒，主动压缩时保留输入草稿", async () => {
    setStoredAiMode("custom");
    localStorage.setItem("xuanyu.ai.custom_config", JSON.stringify({ ...getDefaultCustomConfig(), utility: { model: "utility-model" } }));
    saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, historyMode: "all", compactReminderTokens: 2000 });
    upsertChatSession({ id: "compact-example", title: "测试会话", createdAt: 1, updatedAt: 1, messages: makeRepeatMessages("甲") });
    render(<AIPanel session={null} />);
    const action = await screen.findByRole("button", { name: "压缩当前对话" });
    expect(streamChatCompletion).not.toHaveBeenCalled();
    const input = screen.getByRole("textbox", { name: "输入研判问题" });
    fireEvent.change(input, { target: { value: "尚未发送的草稿" } });
    fireEvent.click(action);
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("button", { name: "压缩当前对话" })).toBeNull());
    expect(input).toHaveValue("尚未发送的草稿");
  });

  it("默认不提醒，关闭提醒只影响当前会话", async () => {
    const messages = makeRepeatMessages("乙");
    saveChatSessions([{ id: "one", title: "第一段", createdAt: 1, updatedAt: 2, messages }, { id: "two", title: "第二段", createdAt: 1, updatedAt: 1, messages }]);
    const first = render(<AIPanel session={null} />);
    expect(screen.queryByRole("button", { name: "压缩当前对话" })).toBeNull();
    first.unmount();
    saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, historyMode: "all", compactReminderTokens: 2000 });
    render(<AIPanel session={null} />);
    fireEvent.click(await screen.findByRole("button", { name: "关闭压缩提醒" }));
    expect(screen.queryByRole("button", { name: "压缩当前对话" })).toBeNull();
    const history = await openAiHistory();
    fireEvent.click(within(history).getByRole("button", { name: "第二段" }));
    expect(await screen.findByRole("button", { name: "压缩当前对话" })).toBeDisabled();
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });

  describe("模型上下文自动压缩（默认 90% 阈值）", () => {
    it("进阶设置默认启用自动压缩且阈值为 90%，旧配置自动迁移并限制范围", () => {
      expect(DEFAULT_ADVANCED_SETTINGS.autoCompactEnabled).toBe(true);
      expect(DEFAULT_ADVANCED_SETTINGS.autoCompactThresholdPercent).toBe(90);
      expect(sanitizeAdvancedSettings({})).toMatchObject({ autoCompactEnabled: true, autoCompactThresholdPercent: 90 });
      expect(sanitizeAdvancedSettings({ autoCompactEnabled: false, autoCompactThresholdPercent: 99 })).toMatchObject({ autoCompactEnabled: false, autoCompactThresholdPercent: 95 });
      expect(sanitizeAdvancedSettings({ autoCompactThresholdPercent: 20 })).toMatchObject({ autoCompactEnabled: true, autoCompactThresholdPercent: 50 });
    });

    it("纯阈值判定精确区分 90% 边界，并校验可压缩历史条数与选中历史", () => {
      expect(isAtAutoCompactThreshold(115_199, 128_000, 90)).toBe(false);
      expect(isAtAutoCompactThreshold(115_200, 128_000, 90)).toBe(true);
      expect(isAtAutoCompactThreshold(80_000, 100_000, 80)).toBe(true);
      expect(isAtAutoCompactThreshold(80_000, 0, 90)).toBe(false);
      const twoMessages = [{ id: "u1", role: "user" as const, content: "问题一", createdAt: 1 }, { id: "a1", role: "assistant" as const, content: "回答一", createdAt: 2 }];
      expect(shouldAutoCompactContext({ enabled: true, thresholdPercent: 90, usedTokens: 115_200, windowTokens: 128_000, conversationMessages: twoMessages, selectedHistoryCount: 2 })).toBe(true);
      expect(shouldAutoCompactContext({ enabled: false, thresholdPercent: 90, usedTokens: 120_000, windowTokens: 128_000, conversationMessages: twoMessages, selectedHistoryCount: 2 })).toBe(false);
      expect(shouldAutoCompactContext({ enabled: true, thresholdPercent: 90, usedTokens: 120_000, windowTokens: 128_000, conversationMessages: twoMessages, selectedHistoryCount: 0 })).toBe(false);
      expect(shouldAutoCompactContext({ enabled: true, thresholdPercent: 90, usedTokens: 120_000, windowTokens: 128_000, conversationMessages: [twoMessages[0]], selectedHistoryCount: 1 })).toBe(false);
      const usage = evaluateContextUsage({
        model: "custom-model", modelMeta: { id: "custom-model", contextLength: 64_000 }, draftText: "新问题",
        sendContext: { systemPrompt: "系统提示", history: { count: 2, chars: 20, limit: 8, mode: "fixed", droppedCount: 0, budget: null, estimatedTokens: 30 } },
        conversationMessages: [{ id: "u1", role: "user", content: "问", createdAt: 10 }, { id: "a1", role: "assistant", content: "答", createdAt: 20, modelInfo: { provider: "custom", promptTokens: 56_000, completionTokens: 2_000 } }],
      });
      expect(usage.windowTokens).toBe(64_000);
      expect(usage.windowSource).toBe("upstream");
      expect(usage.usageExact).toBe(true);
      expect(usage.usedTokens).toBeGreaterThanOrEqual(58_000);
      expect(usage.usagePercent).toBeGreaterThanOrEqual(90);
    });

    function setupHighUsageSession(promptTokens: number, completionTokens = 2_000) {
      setStoredAiMode("custom");
      localStorage.setItem("xuanyu.ai.custom_config", JSON.stringify({ ...getDefaultCustomConfig(), model: "gpt-4o", utility: { model: "utility-mini" } }));
      upsertChatSession({
        id: "auto-compact-chat", title: "长对话", createdAt: 1, updatedAt: 2,
        messages: [
          { id: "u1", role: "user", content: "旧历史独有提问内容", createdAt: 1 },
          { id: "a1", role: "assistant", content: "旧历史独有回答内容", createdAt: 2, modelInfo: { provider: "custom", model: "gpt-4o", promptTokens, completionTokens } },
        ],
      });
    }

    async function sendPrompt(prompt: string) {
      render(<AIPanel session={null} />);
      fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: prompt } });
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: "发送消息" })); });
    }

    it("达到上下文窗口 90% 时发送前自动压缩并携带摘要发送，同时保留完整历史", async () => {
      setupHighUsageSession(114_000, 2_000);
      vi.mocked(streamChatCompletion).mockResolvedValueOnce("自动压缩生成的摘要独有标记").mockResolvedValueOnce("压缩后的新回答");
      await sendPrompt("请继续看明年运势");
      await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(2));
      const [compactCall, mainCall] = vi.mocked(streamChatCompletion).mock.calls;
      expect(compactCall[0].task).toBe("utility");
      expect(mainCall[0].task).toBe("final");
      const mainPayload = JSON.stringify(mainCall[0].messages);
      expect(mainPayload).toContain("自动压缩生成的摘要独有标记");
      expect(mainPayload).not.toContain("旧历史独有提问内容");
      expect(mainPayload).not.toContain("旧历史独有回答内容");
      expect(mainPayload).toContain("请继续看明年运势");
      await waitFor(() => {
        const saved = getChatSessions().find((item) => item.id === "auto-compact-chat");
        expect(saved?.compact).toMatchObject({ summary: "自动压缩生成的摘要独有标记", throughId: "a1", coveredCount: 2, auto: true, model: "utility-mini" });
        expect(saved?.messages).toHaveLength(4);
      });
    });

    it("低于 90% 阈值时不触发自动压缩", async () => {
      setupHighUsageSession(112_000, 2_000);
      vi.mocked(streamChatCompletion).mockResolvedValueOnce("常规回答");
      await sendPrompt("普通追问");
      await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
      expect(vi.mocked(streamChatCompletion).mock.calls[0][0].task).toBe("final");
      expect(getChatSessions().find((item) => item.id === "auto-compact-chat")?.compact).toBeUndefined();
    });

    it("关闭自动压缩开关后达到 90% 也不自动压缩", async () => {
      setupHighUsageSession(116_000, 2_000);
      saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, autoCompactEnabled: false });
      vi.mocked(streamChatCompletion).mockResolvedValueOnce("不压缩直接回答");
      await sendPrompt("直接提问");
      await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
      expect(vi.mocked(streamChatCompletion).mock.calls[0][0].task).toBe("final");
      expect(JSON.stringify(vi.mocked(streamChatCompletion).mock.calls[0][0].messages)).toContain("旧历史独有提问内容");
    });

    it("自动压缩调用失败时优雅降级并按原上下文继续发送", async () => {
      setupHighUsageSession(116_000, 2_000);
      vi.mocked(streamChatCompletion).mockRejectedValueOnce(new Error("辅助模型暂时繁忙")).mockResolvedValueOnce("降级后正常回答");
      await sendPrompt("降级验证问题");
      await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(2));
      expect(vi.mocked(streamChatCompletion).mock.calls[0][0].task).toBe("utility");
      expect(vi.mocked(streamChatCompletion).mock.calls[1][0].task).toBe("final");
      expect(JSON.stringify(vi.mocked(streamChatCompletion).mock.calls[1][0].messages)).toContain("旧历史独有提问内容");
      const saved = getChatSessions().find((item) => item.id === "auto-compact-chat");
      expect(saved?.compact).toBeUndefined();
      expect(saved?.messages.at(-1)?.content).toBe("降级后正常回答");
    });

    it("自动压缩进行中可手动停止，且保留草稿不发送主请求", async () => {
      setupHighUsageSession(116_000, 2_000);
      vi.mocked(streamChatCompletion).mockImplementationOnce(({ signal }) => new Promise((_resolve, reject) => {
        signal?.addEventListener("abort", () => { reject(new DOMException("已停止", "AbortError")); });
      }));
      render(<AIPanel session={null} />);
      const input = screen.getByRole("textbox", { name: "输入研判问题" });
      fireEvent.change(input, { target: { value: "被取消的提问" } });
      fireEvent.click(screen.getByRole("button", { name: "发送消息" }));
      expect(await screen.findByText("正在精简较早对话…")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "停止生成" }));
      await waitFor(() => expect(screen.queryByText("正在精简较早对话…")).toBeNull());
      expect(streamChatCompletion).toHaveBeenCalledTimes(1);
      expect(input).toHaveValue("被取消的提问");
      const saved = getChatSessions().find((item) => item.id === "auto-compact-chat");
      expect(saved?.messages).toHaveLength(2);
      expect(saved?.compact).toBeUndefined();
    });
  });
});

describe("定时任务结果加入账号对话同步", () => {
  const account = (id: string): Session => ({ accessToken: id, refreshToken: `refresh-${id}`, expiresIn: 900, user: { id, email: `${id}@example.test`, displayName: id, role: "USER", status: "ACTIVE" } });
  afterEach(() => { setSession(null); vi.unstubAllGlobals(); });

  it("将任务结果加入当前账号对话同步，切换账号后不会显示旧任务", async () => {
    localStorage.clear(); sessionStorage.clear(); setSession(account("A"));
    const now = Date.now();
    await scheduledTaskStore.create({ id: "integration-job", owner: "account:A", title: "定时样例", prompt: "样例问题", schedule: { type: "once", at: now + 1000 }, missedPolicy: "catch-up", notify: false, mode: "server", modelIdentity: "hash" }, now);
    await scheduledTaskStore.setEnabled("account:A", true, now);
    await scheduledTaskStore.claimDue("account:A", now + 1000, "run");
    await scheduledTaskStore.finish("account:A", "integration-job", "run", { ok: true, text: "样例回答" }, now + 1001);
    await scheduledTaskStore.setEnabled("account:A", false, now + 1002);
    const saved: any[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url.endsWith("/ai/status")) return Response.json({ configured: false });
      if (url.endsWith("/ai/conversations")) return Response.json([]);
      if (url.includes("/ai/conversations/") && init?.method === "POST") {
        const body = JSON.parse(String(init.body)); saved.push(body.session);
        return Response.json({ revision: body.expectedRevision + 1, session: body.session });
      }
      return Response.json([]);
    });
    const view = render(<AIPanel session={account("A")} currentChart={null} />);
    const panel = await openAiTaskCenter();
    fireEvent.click(await within(panel).findByRole("button", { name: "保存 定时样例 为对话" }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].messages.map((message: any) => message.content)).toEqual(["样例问题", "样例回答"]);
    setSession(account("B"));
    view.rerender(<AIPanel session={account("B")} currentChart={null} />);
    expect(await openAiTaskCenter()).not.toHaveTextContent("定时样例");
    expect(saved).toHaveLength(1);
  });
});
