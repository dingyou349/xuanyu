import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AIPanel } from "../src/AIPanel";
import { api, apiV2Stream, setSession } from "../src/api";
import { openAiHistory } from "./helpers/aiWorkspaceNavigation";
import { updateModelRoute } from "../src/ai/modelRouting";
import { listCaseReports, reportExportText, reviseCaseReport, saveAnswerReport } from "../src/ai/caseReports";
import { getChatSessions, getDefaultCustomConfig, saveChatSessions, streamChatCompletion, type ChatSession } from "../src/aiModelService";
import { chooseSelectValue } from "./helpers/select";

vi.mock("../src/api", async original => ({
  ...(await original<typeof import("../src/api")>()),
  api: vi.fn(async () => []),
  apiV2: vi.fn(async (path: string) => {
    if (path === "/ai/mode") return { mode: "legacy", paused: false };
    throw new Error(`Unexpected v2 request: ${path}`);
  }),
  apiV2Stream: vi.fn(async () =>
    new Response('data: {"choices":[{"delta":{"content":"试用回复"}}]}\n\ndata: [DONE]\n\n', { status: 200 }),
  ),
}));
vi.mock("../src/aiModelService", async original => ({
  ...(await original<typeof import("../src/aiModelService")>()),
  streamChatCompletion: vi.fn(),
}));
vi.mock("../src/ai/TrialChallenge", () => ({
  TrialChallenge: ({ onToken }: { onToken: (token: string | null) => void }) => (
    <button type="button" onClick={() => onToken("synthetic-challenge")}>完成测试验证</button>
  ),
}));

const send = (value: string) => {
  fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "发送消息" }));
};
const enter = async (text: string) => {
  fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: text } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "发送消息" })));
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setSession(null);
  vi.mocked(streamChatCompletion).mockReset();
  vi.mocked(api).mockClear();
  vi.mocked(apiV2Stream).mockClear();
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("AI 回答审阅、批注重写与分支报告", () => {
  const source: ChatSession = {
    id: "review-session", title: "审阅测试", createdAt: 1, updatedAt: 2,
    messages: [{ id: "u1", role: "user", content: "我的问题", createdAt: 1 }, { id: "a1", role: "assistant", content: "原始回答", createdAt: 2 }],
  };
  const review = JSON.stringify({ verdict: "issues", summary: "依据不足", issues: [{ kind: "ungrounded", quote: "原始回答", reason: "需要补充依据", severity: 2 }] });

  beforeEach(() => {
    localStorage.setItem("xuanyu.ai.mode", "custom");
    localStorage.setItem("xuanyu.ai.custom_config", JSON.stringify({ ...getDefaultCustomConfig(), endpoint: "https://example.test/v1", model: "main", utility: { model: "review-model" } }));
    saveChatSessions([source]);
  });

  it("审阅上一条回答，保留原文并显示模型与数据范围", async () => {
    vi.mocked(streamChatCompletion).mockResolvedValueOnce(review);
    render(<AIPanel currentChart={null} />);
    send("/review");
    const notes = await screen.findByRole("region", { name: "回答审阅" });
    expect(within(notes).getByText("需要补充依据")).toBeVisible();
    expect(within(notes).getByText(/review-model/)).toBeVisible();
    expect(within(notes).getByText(/未附排盘数据/)).toBeVisible();
    const call = vi.mocked(streamChatCompletion).mock.calls[0][0];
    expect(call.task).toBe("review");
    expect(call.messages[1].content).toContain("我的问题"); expect(call.messages[1].content).toContain("原始回答");
    expect(getChatSessions()[0].messages[1]).toMatchObject({ content: "原始回答", review: { verdict: "issues" } });
  });

  it("审阅结果标注实际配置的审阅槽模型", async () => {
    updateModelRoute("review", { model: "dedicated-review" });
    vi.mocked(streamChatCompletion).mockResolvedValueOnce(review);
    render(<AIPanel currentChart={null} />);
    send("/审阅");
    expect(within(await screen.findByRole("region", { name: "回答审阅" })).getByText(/dedicated-review/)).toBeVisible();
    expect(vi.mocked(streamChatCompletion).mock.calls[0][0].task).toBe("review");
  });

  it("按批注重写保留原回答，后续上下文只带重写稿", async () => {
    vi.mocked(streamChatCompletion).mockResolvedValueOnce(review)
      .mockImplementationOnce(async options => { options.onChunk("修订回答"); return "修订回答"; })
      .mockResolvedValueOnce("后续回答");
    render(<AIPanel currentChart={null} />);
    send("/审阅");
    fireEvent.click(within(await screen.findByRole("region", { name: "回答审阅" })).getByRole("button", { name: "按批注重写" }));
    await waitFor(() => expect(getChatSessions()[0].messages.some(item => item.rewriteOf === "a1")).toBe(true));
    expect(screen.getByText("修订回答")).toBeVisible();
    const messages = getChatSessions()[0].messages, original = messages.find(item => item.id === "a1")!, revised = messages.find(item => item.rewriteOf === "a1")!;
    expect(original.content).toBe("原始回答"); expect(original.supersededBy).toBe(revised.id); expect(revised.content).toBe("修订回答");
    const rewriteCall = vi.mocked(streamChatCompletion).mock.calls[1][0];
    expect(rewriteCall.messages[0].content).toContain("需要补充依据");
    expect(rewriteCall.messages.some(item => item.content === "原始回答")).toBe(false);
    send("接下来呢");
    await screen.findByText("后续回答");
    const nextCall = vi.mocked(streamChatCompletion).mock.calls[2][0];
    expect(nextCall.messages.some(item => item.content === "修订回答")).toBe(true);
    expect(nextCall.messages.some(item => item.content === "原始回答")).toBe(false);
  });

  it("无效审阅结果不修改原回答，停止重写后不会提交迟到的内容", async () => {
    vi.mocked(streamChatCompletion).mockResolvedValueOnce("不是 JSON").mockResolvedValueOnce(review);
    render(<AIPanel currentChart={null} />);
    send("/审阅");
    expect(await screen.findByText(/审阅结果格式无效/)).toBeVisible();
    expect(getChatSessions()[0]).toEqual(source);
    send("/审阅");
    const notes = await screen.findByRole("region", { name: "回答审阅" });
    let finish!: (text: string) => void;
    vi.mocked(streamChatCompletion).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    fireEvent.click(within(notes).getByRole("button", { name: "按批注重写" }));
    await waitFor(() => expect(vi.mocked(streamChatCompletion)).toHaveBeenCalledTimes(3));
    fireEvent.click(screen.getByRole("button", { name: "停止生成" }));
    await act(async () => { finish("迟到的重写"); });
    expect(getChatSessions()[0].messages).toHaveLength(2);
    expect(screen.queryByText("迟到的重写")).toBeNull();
  });

  it("截取旧消息创建分支时保留可用的主线，完整分支会重映射重写关联", async () => {
    vi.mocked(streamChatCompletion).mockResolvedValueOnce(review).mockResolvedValueOnce("修订回答");
    render(<AIPanel currentChart={null} />);
    send("/审阅");
    fireEvent.click(within(await screen.findByRole("region", { name: "回答审阅" })).getByRole("button", { name: "按批注重写" }));
    await waitFor(() => expect(getChatSessions()[0].messages.some(item => item.rewriteOf === "a1")).toBe(true));
    fireEvent.click(screen.getAllByRole("button", { name: "从此消息创建分支" })[0]);
    const partial = getChatSessions().find(item => item.parentConversationId === source.id)!;
    expect(partial.messages).toHaveLength(2); expect(partial.messages[1].supersededBy).toBeUndefined();

    await openAiHistory();
    fireEvent.click(within(await screen.findByRole("dialog", { name: "对话历史" })).getByRole("button", { name: source.title }));
    fireEvent.click(screen.getAllByRole("button", { name: "从此消息创建分支" }).at(-1)!);
    const full = getChatSessions().find(item => item.parentConversationId === source.id && item.messages.length === 3)!;
    expect(full.messages[1].supersededBy).toBe(full.messages[2].id); expect(full.messages[2].rewriteOf).toBe(full.messages[1].id);
  });

  it("审阅期间其他标签更新时保留两份对话", async () => {
    let finish!: (text: string) => void;
    vi.mocked(streamChatCompletion).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<AIPanel currentChart={null} />);
    send("/审阅");
    await waitFor(() => expect(vi.mocked(streamChatCompletion)).toHaveBeenCalledTimes(1));
    const external = { ...source, updatedAt: 3, messages: [...source.messages, { id: "outside", role: "user" as const, content: "另一标签的新消息", createdAt: 3 }] };
    saveChatSessions([external]);
    await act(async () => { finish(review); });
    await waitFor(() => expect(getChatSessions()).toHaveLength(2));
    expect(getChatSessions().find(item => item.id === source.id)).toEqual(external);
    expect(getChatSessions().find(item => item.id !== source.id)?.messages[1].review?.summary).toBe("依据不足");
  });

  it("回退不会留下指向被删除重写稿的关联，备份保留完整关联", async () => {
    saveChatSessions([{ ...source, messages: [{ ...source.messages[0] }, { ...source.messages[1], supersededBy: "rewrite" }, { id: "u2", role: "user", content: "后续问题", createdAt: 3 }, { id: "rewrite", role: "assistant", content: "修订回答", createdAt: 4, rewriteOf: "a1" }] }]);
    render(<AIPanel currentChart={null} />);
    fireEvent.click(screen.getAllByRole("button", { name: "回退到此消息" })[1]);
    fireEvent.click(within(await screen.findByRole("dialog", { name: "回退到这一轮" })).getByRole("button", { name: "确认回退" }));
    const main = getChatSessions().find(item => item.id === source.id)!, backup = getChatSessions().find(item => item.id !== source.id)!;
    expect(main.messages[1].supersededBy).toBeUndefined();
    expect(backup.messages[1].supersededBy).toBe(backup.messages[3].id); expect(backup.messages[3].rewriteOf).toBe(backup.messages[1].id);
  });

  it("报告草稿的历史原文和本轮依据可以复核，修订导出使用当前版本", async () => {
    const refSource = { origin: "local", kind: "chart", id: "report-fixture", name: "合成命盘" } as const;
    const entry = { id: "abcdef123456-1", kind: "chart", label: "八字流年", text: "目标年：2027", selectedExcerpt: false } as const;
    const saved = await saveAnswerReport("report-owner", refSource, "年度研判", "conversation-1", "answer-1", { id: "answer-1", role: "assistant", content: "## 初稿\n\n待核对【本机依据:abcdef123456-1】", partial: true, createdAt: 1 }, () => true);
    const initial = saved.versions[0], revised = await reviseCaseReport("report-owner", saved, initial, "## 修订\n\n已确认【本机依据:abcdef123456-1】", false, () => true), revision = revised.versions[1];
    expect(reportExportText(initial, [entry])).toContain("未完成 · 案例报告草稿");
    expect(reportExportText(revision, [entry])).toContain("已确认[依据 1]"); expect(reportExportText(revision, [entry])).toContain("目标年：2027");
    expect(listCaseReports("different-owner", refSource).reports).toEqual([]);
    await expect(reviseCaseReport("report-owner", saved, initial, "迟到更新", false, () => true)).rejects.toThrow("已有新版本");
  });
});

describe("AI 多模型对比界面", () => {
  const fakeAnswers = () => {
    vi.mocked(streamChatCompletion).mockImplementation(async options => {
      const system = options.messages[0].content;
      const answer = system.includes("经典派") ? "经典候选答案" : system.includes("审慎派") ? "审慎候选答案" : "后续答案";
      options.onChunk(answer); return answer;
    });
  };
  beforeEach(() => {
    localStorage.setItem("xuanyu.ai.mode", "custom");
    localStorage.setItem("xuanyu.ai.custom_config", JSON.stringify({ endpoint: "https://model.example.test/v1", model: "main-model", apiKey: "", temperature: 0.7, maxTokens: 1024 }));
  });

  it("多视角需要用户确认后才发两次，采用的回答进入后续历史并可恢复", async () => {
    fakeAnswers(); render(<AIPanel currentChart={null} />);
    await enter("/多模型 比较一个普通问题");
    expect(vi.mocked(streamChatCompletion)).not.toHaveBeenCalled();
    expect(screen.getByText(/将发起 2 次模型请求/)).toBeVisible();
    expect(screen.getByRole("textbox", { name: "输入研判问题" })).toHaveValue("比较一个普通问题");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "发送消息" })));
    await screen.findByText("经典候选答案"); await screen.findByText("审慎候选答案");
    expect(vi.mocked(streamChatCompletion)).toHaveBeenCalledTimes(2);
    fireEvent.click(within(screen.getByRole("region", { name: "多模型对比" })).getByRole("button", { name: "采用 审慎派" }));
    await enter("继续解释");
    const history = vi.mocked(streamChatCompletion).mock.calls[2][0].messages.map(m => m.content).join("\n");
    expect(history).toContain("审慎候选答案"); expect(history).not.toContain("经典候选答案");
    expect(JSON.parse(localStorage.getItem("xuanyu.ai.sessions.v2")!)[0].messages.find((m: any) => m.comparison)?.comparison.candidates).toHaveLength(2);
  });

  it("评审与合并只在用户点击后调用，并保留候选", async () => {
    fakeAnswers(); render(<AIPanel currentChart={null} />);
    await enter("/多模型 一道问题");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "发送消息" })));
    const card = await screen.findByRole("region", { name: "多模型对比" });
    await screen.findByText("审慎候选答案");
    vi.mocked(streamChatCompletion).mockResolvedValueOnce('{"best":"c2","ranking":["c2","c1"],"reasons":[{"id":"c2","score":9,"reason":"依据清晰"}]}');
    await act(async () => fireEvent.click(within(card).getByRole("button", { name: "判官打分" })));
    expect(await within(card).findByText(/依据清晰/)).toBeVisible();
    expect(vi.mocked(streamChatCompletion).mock.calls[2][0].task).toBe("judge");
    vi.mocked(streamChatCompletion).mockResolvedValueOnce("合并后的稿件");
    await act(async () => fireEvent.click(within(card).getByRole("button", { name: "合并为一稿" })));
    expect(await within(card).findByText("合并后的稿件")).toBeVisible();
    expect(vi.mocked(streamChatCompletion).mock.calls[3][0].task).toBe("final");
    expect(vi.mocked(streamChatCompletion)).toHaveBeenCalledTimes(4);
  });

  it("停止比较会保留已返回的部分结果，旧请求结束后不污染新对话", async () => {
    const late: Array<() => void> = [];
    vi.mocked(streamChatCompletion).mockImplementation(options => new Promise(resolve => {
      options.onChunk(options.messages[0].content.includes("经典派") ? "经典部分" : "审慎部分");
      late.push(() => { options.onChunk("迟到的内容"); resolve("迟到的内容"); });
    }));
    render(<AIPanel currentChart={null} />);
    await enter("/多模型 可以停止的问题");
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }));
    await screen.findByText("经典部分");
    fireEvent.click(screen.getByRole("button", { name: "停止生成" }));
    expect((await screen.findAllByText("已停止")).length).toBe(2);
    expect(JSON.parse(localStorage.getItem("xuanyu.ai.sessions.v2")!)[0].messages.some((m: any) => m.comparison?.candidates.some((c: any) => c.text === "经典部分"))).toBe(true);
    fireEvent.click(screen.getAllByRole("button", { name: "新对话" })[0]);
    await act(async () => late.forEach(done => done()));
    expect(screen.queryByText("迟到的内容")).not.toBeInTheDocument();
  });

  it("一个候选失败时保留可用答案，并阻止不足两份时调用判官", async () => {
    vi.mocked(streamChatCompletion).mockImplementation(async options => {
      if (options.messages[0].content.includes("审慎派")) throw Error("provider error");
      return "可用的经典答案";
    });
    render(<AIPanel currentChart={null} />);
    await enter("/多模型 部分失败测试");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "发送消息" })));
    const card = await screen.findByRole("region", { name: "多模型对比" });
    expect(await within(card).findByText("可用的经典答案")).toBeVisible();
    expect(await within(card).findByText(/该候选请求失败/)).toBeVisible();
    expect(within(card).getByRole("button", { name: "判官打分" })).toBeDisabled();
    expect(vi.mocked(streamChatCompletion)).toHaveBeenCalledTimes(2);
  });
});

describe("AI 免登录试用验证与访客额度", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_TRIAL_SITEKEY", "synthetic-site-key");
    vi.mocked(streamChatCompletion).mockResolvedValue("试用回复");
  });

  it("does not mount Turnstile on initial load or call /ai/status when signed out, and mounts on input interaction", async () => {
    const view = render(<AIPanel session={null} currentChart={null} />);
    await act(async () => {});
    expect(screen.queryByRole("button", { name: "完成测试验证" })).toBeNull();
    expect(vi.mocked(api)).not.toHaveBeenCalledWith("/ai/status");
    expect(vi.mocked(api)).not.toHaveBeenCalledWith(expect.stringMatching(/^\/ai\/status/));
    fireEvent.focus(screen.getByRole("textbox", { name: "输入研判问题" }));
    expect(await screen.findByRole("button", { name: "完成测试验证" })).toBeInTheDocument();
    expect(vi.mocked(api)).not.toHaveBeenCalledWith(expect.stringMatching(/^\/ai\/status/));
    view.unmount();
  });

  it("requires verification for every anonymous send and uses the server trial request", async () => {
    const view = render(<AIPanel session={null} currentChart={null} />);
    fireEvent.click(screen.getByRole("button", { name: "切换推演模型" }));
    fireEvent.click(screen.getByRole("button", { name: "免登录试用" }));
    expect(screen.getByRole("button", { name: "切换推演模型" })).toHaveTextContent("免登录试用");
    expect(screen.queryByRole("button", { name: "启用 AI 例题" })).toBeNull();
    expect(screen.getByRole("button", { name: /先帮我说明问策的用法/ })).toBeVisible();
    expect(apiV2Stream).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: "测试试用" } });
    expect(screen.getByRole("button", { name: "发送消息" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "完成测试验证" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "发送消息" })));
    await waitFor(() => expect(apiV2Stream).toHaveBeenCalledOnce());
    expect(vi.mocked(apiV2Stream).mock.calls[0]?.[0]).toBe("/ai/agent/turn");
    expect(vi.mocked(apiV2Stream).mock.calls[0]?.[2]?.trial).toMatchObject({ device: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/), token: "synthetic-challenge" });
    fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: "第二次" } });
    expect(screen.getByRole("button", { name: "发送消息" })).toBeDisabled();
    view.unmount();
  });

  it("keeps an oversized trial prompt and its verification available for correction", async () => {
    const view = render(<AIPanel session={null} currentChart={null} />);
    fireEvent.click(screen.getByRole("button", { name: "切换推演模型" }));
    fireEvent.click(screen.getByRole("button", { name: "免登录试用" }));
    fireEvent.click(screen.getByRole("button", { name: "完成测试验证" }));
    const promptInput = screen.getByRole("textbox", { name: "输入研判问题" }), longPrompt = "长".repeat(64_001);
    fireEvent.change(promptInput, { target: { value: longPrompt } });
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "发送消息" })));
    expect(apiV2Stream).not.toHaveBeenCalled();
    expect(screen.getByText(/试用单次发送内容不能超过 64000 个字符/)).toBeInTheDocument();
    expect(promptInput).toHaveValue(longPrompt);
    fireEvent.change(promptInput, { target: { value: "较短的问题" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "发送消息" })));
    await waitFor(() => expect(apiV2Stream).toHaveBeenCalledOnce());
    view.unmount();
  });

  it("allows immediate guest chat in commerce points mode when server advertises daily guest quota without Turnstile", async () => {
    vi.stubEnv("VITE_TRIAL_SITEKEY", "");
    const apiMod = await import("../src/api");
    vi.mocked(apiMod.apiV2).mockImplementation(async (path: string) => {
      if (path === "/ai/mode") return { mode: "commerce", paused: false, guestTrial: { enabled: true, dailyLimit: 50, requireTurnstile: false } };
      throw new Error(`Unexpected v2 request: ${path}`);
    });
    const view = render(<AIPanel session={null} currentChart={null} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "切换推演模型" })).toHaveTextContent("免登录试用"));
    await enter("未登录积分模式测试");
    await waitFor(() => expect(apiV2Stream).toHaveBeenCalledOnce());
    expect(vi.mocked(apiV2Stream).mock.calls[0]?.[0]).toBe("/ai/agent/turn");
    expect(vi.mocked(apiV2Stream).mock.calls[0]?.[2]?.trial).toMatchObject({ device: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/) });
    view.unmount();
  });
});
