import { webcrypto } from "node:crypto";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AIPanel } from "../src/AIPanel";
import { getDefaultCustomConfig, saveChatSessions, streamChatCompletion } from "../src/aiModelService";
import { readModelRouting, saveModelProfile, updateModelRoute } from "../src/ai/modelRouting";
import { pairComputationSignature } from "../src/ai/pairContext";
import { goalTaskStore } from "../src/ai/goalTaskStore";
import { setSession } from "../src/api";
import type { Session } from "../src/types";
import type { OrchestrationData } from "../src/ai/orchestration";
import { openAiHistory, openAiTaskCenter } from "./helpers/aiWorkspaceNavigation";

vi.mock("../src/archive/repository", () => ({ archiveRepository: { listLocal: vi.fn(async () => []), getLocal: vi.fn() } }));
vi.mock("../src/aiModelService", async original => ({ ...(await original<typeof import("../src/aiModelService")>()), streamChatCompletion: vi.fn() }));
vi.mock("../src/ai/pairComputation", async original => ({
  ...(await original<typeof import("../src/ai/pairComputation")>()),
  prepareSingleTechniqueResults: async (source: any, keys: string[]) => ({
    signature: pairComputationSignature(source, null, keys),
    self: Object.fromEntries(keys.map(key => [key, key === "natal"
      ? { status: "ready", content: "合成本命结果：白羊座" }
      : key === "bazi" ? { status: "ready", content: "合成八字结果：庚辰" }
        : { status: "missing", content: "未提供：合成测试" }])),
    partner: {}, relationships: [],
  }),
}));
vi.mock("../src/ai/goalTaskStore", async original => {
  const actual = await original<typeof import("../src/ai/goalTaskStore")>();
  const { IDBFactory } = await import("fake-indexeddb");
  return { ...actual, goalTaskStore: new actual.GoalTaskStore(new IDBFactory(), "goal-command-ui") };
});

const input = () => screen.getByRole("textbox", { name: "输入研判问题" });
const send = (text: string) => {
  fireEvent.change(input(), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "发送消息" }));
};
const sendWhenReady = async (text: string) => {
  fireEvent.change(input(), { target: { value: text } });
  await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "发送消息" })));
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.clearAllMocks();
  localStorage.setItem("xuanyu.ai.mode", "custom");
  localStorage.setItem("xuanyu.ai.custom_config", JSON.stringify({ ...getDefaultCustomConfig(), endpoint: "https://example.test/v1", model: "test-model" }));
});
afterEach(() => {
  cleanup();
  setSession(null);
  delete (navigator as any).locks;
  vi.unstubAllGlobals();
});

describe("AI 诊断命令与隐私脱敏", () => {
  beforeEach(() => {
    localStorage.setItem("xuanyu.ai.custom_config", JSON.stringify({
      ...getDefaultCustomConfig(),
      endpoint: "https://alice:password@model.example.test/private-path?token=query-secret",
      model: "base-model", apiKey: "sk-example-private-secret",
    }));
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn().mockResolvedValue(undefined) } });
  });

  it("诊断只复制可确认的状态，不包含密钥、地址路径和对话正文", async () => {
    updateModelRoute("final", { model: "stable-model" });
    saveChatSessions([{ id: "old", title: "私密会话标题", createdAt: 1, updatedAt: 1, messages: [{ id: "one", role: "user", content: "不可外发的对话正文", createdAt: 1 }] }]);
    render(<AIPanel currentChart={null} />);
    send("/doctor");
    const dialog = await screen.findByRole("dialog", { name: "诊断" });
    for (const s of ["自定义 API", "stable-model", "https://model.example.test", "只读计划与逐轮工具可在进阶设置中开启", "目标任务与定时任务可在任务中心使用", "仅本机"]) {
      expect(dialog).toHaveTextContent(s);
    }
    expect(dialog).not.toHaveTextContent("对话工具规划与调用尚未接入");
    const secrets = ["alice", "password", "private-path", "query-secret", "sk-example-private-secret", "私密会话标题", "不可外发的对话正文"];
    for (const secret of secrets) expect(dialog).not.toHaveTextContent(secret);
    fireEvent.click(within(dialog).getByRole("button", { name: "复制诊断" }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1));
    const copied = vi.mocked(navigator.clipboard.writeText).mock.calls[0][0];
    expect(copied).toContain("stable-model");
    for (const secret of secrets) expect(copied).not.toContain(secret);
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });

  it("生成过程中可打开诊断，原回答继续完成", async () => {
    let finish!: (text: string) => void;
    vi.mocked(streamChatCompletion).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    render(<AIPanel currentChart={null} />);
    send("正在生成的提问");
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
    send("/诊断");
    const dialog = await screen.findByRole("dialog", { name: "诊断" });
    expect(streamChatCompletion).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "关闭诊断" }));
    await act(async () => finish("原回答完成"));
    expect(await screen.findByText("原回答完成")).toBeVisible();
  });
});

describe("AI 目标命令与任务创建", () => {
  beforeEach(() => {
    vi.stubGlobal("crypto", webcrypto);
    Object.defineProperty(navigator, "locks", { value: { request: vi.fn() }, configurable: true });
  });

  it("目标命令只预填任务，关闭保留原输入，实际创建后才清空原命令", async () => {
    render(<AIPanel currentChart={null} />);
    const textbox = input();
    fireEvent.change(textbox, { target: { value: "/goal 整理三条合成事实" } });
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }));
    let panel = await screen.findByRole("dialog", { name: "任务中心" });
    expect(within(panel).getByLabelText("目标")).toHaveValue("整理三条合成事实");
    expect(panel).toHaveTextContent("不能修改档案或执行外部操作");
    expect(await goalTaskStore.list("anonymous")).toHaveLength(0);
    expect(streamChatCompletion).not.toHaveBeenCalled();
    fireEvent.click(within(panel).getByRole("button", { name: "关闭任务中心" }));
    expect(textbox).toHaveValue("/goal 整理三条合成事实");
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }));
    panel = await screen.findByRole("dialog", { name: "任务中心" });
    fireEvent.click(within(panel).getByRole("button", { name: "开始目标任务" }));
    await waitFor(async () => expect((await goalTaskStore.list("anonymous"))[0]).toMatchObject({ goal: "整理三条合成事实", status: "queued" }));
    await waitFor(() => expect(textbox).toHaveValue(""));
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });
});

describe("AI 多技法编排界面流程", () => {
  const chart: any = {
    id: "fixture", name: "示例命盘", kind: "astrology", params: { date: "2000-01-01", time: "12:00" },
    result: { objects: { Sun: { sign: "Aries", signLon: 1 } }, fourColumns: { year: { ganzi: "庚辰" }, month: { ganzi: "己卯" } } },
  };
  const fakeModel = () => {
    vi.mocked(streamChatCompletion).mockImplementation(async options => {
      if (options.task === "planner") return JSON.stringify({ subtasks: [{ technique: "natal", question: "本命问题", why: "依据" }, { technique: "bazi", question: "八字问题", why: "依据" }], note: "拆分" });
      if (options.task === "subagent") return options.messages[0].content.includes("庚辰") ? "八字分析" : "本命分析";
      return JSON.stringify({ answer: "综合分析", confidence: "medium", disagreements: [] });
    });
  };
  beforeEach(() => {
    localStorage.setItem("xuanyu.ai.custom_config", JSON.stringify({ endpoint: "https://example.test/v1", model: "test-model", apiKey: "", temperature: 0.7, maxTokens: 1024 }));
  });

  it("确认后按技法分开发送并保存综合，后续对话只携带综合稿", async () => {
    fakeModel(); render(<AIPanel currentChart={chart} />);
    await sendWhenReady("/编排 请分析");
    expect(streamChatCompletion).not.toHaveBeenCalled();
    expect(screen.getByText(/最多 4 次模型请求/)).toBeVisible();
    expect(screen.getByText(/不发送资料、历史和个人口径/)).toBeVisible();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "发送消息" })));
    const region = await screen.findByRole("region", { name: "多技法分工" });
    expect(await within(region).findByText("八字分析")).toBeVisible();
    expect(await screen.findByText("综合分析")).toBeVisible();
    const requests = vi.mocked(streamChatCompletion).mock.calls.map(call => call[0]);
    expect(requests.map(item => item.task)).toEqual(["planner", "subagent", "subagent", "final"]);
    const natal = requests[1].messages[0].content, bazi = requests[2].messages[0].content;
    expect(natal).toContain("白羊座"); expect(natal).not.toContain("庚辰");
    expect(bazi).toContain("庚辰"); expect(bazi).not.toContain("白羊座");
    expect(requests[0].messages.map(item => item.content).join("")).not.toContain("庚辰");
    expect(JSON.parse(localStorage.getItem("xuanyu.ai.sessions.v2")!)[0].messages.find((m: any) => m.orchestration)?.content).toBe("综合分析");
    vi.mocked(streamChatCompletion).mockResolvedValueOnce("后续回答");
    await sendWhenReady("继续");
    const next = vi.mocked(streamChatCompletion).mock.calls[4][0].messages.map(item => item.content).join("\n");
    expect(next).toContain("综合分析"); expect(next).not.toContain("八字分析");
  });

  it("停止时保存部分内容，迟到的结果不进入新会话", async () => {
    const late: Array<() => void> = [];
    vi.mocked(streamChatCompletion).mockImplementation(options => {
      if (options.task === "planner") return Promise.resolve(JSON.stringify({ subtasks: [{ technique: "natal", question: "问题" }] }));
      return new Promise(resolve => { options.onChunk("部分分析"); late.push(() => resolve("迟到的结果")); });
    });
    render(<AIPanel currentChart={chart} />);
    await sendWhenReady("/编排 问题");
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }));
    await screen.findByText("部分分析");
    fireEvent.click(screen.getByRole("button", { name: "停止生成" }));
    expect(await screen.findByText("已停止")).toBeVisible();
    expect(JSON.parse(localStorage.getItem("xuanyu.ai.sessions.v2")!)[0].messages.find((m: any) => m.orchestration).orchestration.subtasks[0].text).toBe("部分分析");
    fireEvent.click(screen.getAllByRole("button", { name: "新对话" })[0]);
    await act(async () => late.forEach(done => done()));
    expect(screen.queryByText("迟到的结果")).not.toBeInTheDocument();
  });

  it("确认前模型方案变化时停止发送并保留问题", async () => {
    fakeModel(); render(<AIPanel currentChart={chart} />);
    await sendWhenReady("/编排 检查路由变更");
    act(() => updateModelRoute("planner", { model: "other-model" }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "发送消息" })));
    expect(await screen.findByText(/命盘、技法或模型配置已变化/)).toBeVisible();
    expect(input()).toHaveValue("检查路由变更");
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });

  it("预览后把问题改得过长时不会发生截断后继续发送", async () => {
    fakeModel(); render(<AIPanel currentChart={chart} />);
    await sendWhenReady("/编排 准备问题");
    await sendWhenReady("甲".repeat(2001));
    expect(await screen.findByText(/编排问题超过 2000 字/)).toBeVisible();
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });
});

describe("AI 模型方案切换命令", () => {
  beforeEach(() => {
    localStorage.setItem("xuanyu.ai.custom_config", JSON.stringify(getDefaultCustomConfig()));
    vi.mocked(streamChatCompletion).mockResolvedValue("完成");
    updateModelRoute("final", { model: "model-a" }); saveModelProfile("审慎");
    updateModelRoute("final", { model: "model-b" }); saveModelProfile("快速");
  });

  it("命令切换与退出方案标记，普通回答走终稿槽", async () => {
    render(<AIPanel currentChart={null} />);
    fireEvent.change(input(), { target: { value: "/profile 审" } });
    expect(screen.getByRole("listbox", { name: "斜杠命令与参数补全" })).toHaveTextContent("审慎");
    send("/profile 审慎");
    await waitFor(() => expect(readModelRouting().state).toMatchObject({ active: "审慎", routes: { final: { model: "model-a" } } }));
    expect(streamChatCompletion).not.toHaveBeenCalled();
    send("/profile 现状");
    await waitFor(() => expect(readModelRouting().state.active).toBe(""));
    expect(readModelRouting().state.routes.final?.model).toBe("model-a");
    send("普通问题");
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
    expect(vi.mocked(streamChatCompletion).mock.calls[0][0].task).toBe("final");
  });

  it("未知方案保留输入，不触发模型请求", async () => {
    render(<AIPanel currentChart={null} />);
    send("/profile 不存在");
    await screen.findByText(/没有.*不存在/);
    expect(input()).toHaveValue("/profile 不存在");
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });
});

describe("AI 任务中心管理与账号隔离", () => {
  const chart: any = { id: "fixture", name: "示例命盘", kind: "astrology", params: { date: "2000-01-01", time: "12:00" }, result: { objects: { Sun: { sign: "Aries", signLon: 1 } } } };
  const orchestration: OrchestrationData = { question: "旧的分工问题", status: "done", plan: null, subtasks: [], synthesis: null, content: "旧综合" };
  const account = (id: string): Session => ({ accessToken: id, refreshToken: `refresh-${id}`, expiresIn: 900, user: { id, email: `${id}@example.test`, displayName: id, role: "USER", status: "ACTIVE" } });
  const serverJob = (question: string) => ({ id: "job-1", question, status: "SUCCEEDED", sourceChartIds: [], sourceSummaries: [], template: "general", providerLabel: "test", model: "test-model", promptVersion: "v1", output: "分析结果", createdAt: "2026-01-01T00:00:00Z" });

  it("任务中心能通过命令打开并回到已保存的分工，匿名时不把服务端任务显示为空", async () => {
    saveChatSessions([{ id: "old", title: "旧对话", createdAt: 1, updatedAt: 1, messages: [{ id: "m1", role: "assistant", createdAt: 1, content: "旧综合", orchestration }] }]);
    render(<AIPanel currentChart={chart} />);
    send("/任务");
    const panel = await screen.findByRole("dialog", { name: "任务中心" });
    expect(panel).toHaveTextContent("旧的分工问题"); expect(panel).toHaveTextContent("已完成"); expect(panel).toHaveTextContent("登录后查看云端分析任务");
    expect(streamChatCompletion).not.toHaveBeenCalled();
    fireEvent.click(within(panel).getByRole("button", { name: "打开分工 旧的分工问题" }));
    expect(await screen.findByText("旧综合")).toBeVisible();
    expect(screen.queryByRole("dialog", { name: "任务中心" })).not.toBeInTheDocument();
  });

  it("打开任务中心不会停止运行中的分工；用户可停止并保留已有结果", async () => {
    let finish!: (text: string) => void;
    vi.mocked(streamChatCompletion).mockImplementation(options => {
      if (options.task === "planner") return Promise.resolve(JSON.stringify({ subtasks: [{ technique: "natal", question: "本命问题" }] }));
      return new Promise(resolve => { options.onChunk("已收到部分结果"); finish = resolve; });
    });
    render(<AIPanel currentChart={chart} />);
    await sendWhenReady("/编排 测试分工");
    expect(await screen.findByLabelText("多技法发送预览")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }));
    await screen.findByText("已收到部分结果");
    send("/任务");
    const panel = await screen.findByRole("dialog", { name: "任务中心" });
    expect(panel).toHaveTextContent("测试分工"); expect(panel).toHaveTextContent("运行中");
    expect(vi.mocked(streamChatCompletion).mock.calls[1][0].signal?.aborted).toBe(false);
    fireEvent.click(within(panel).getByRole("button", { name: "停止分工 测试分工" }));
    expect(panel).toHaveTextContent("已停止");
    await act(async () => finish("迟到结果"));
    expect(screen.queryByText("迟到结果")).not.toBeInTheDocument();
    await waitFor(() => expect(JSON.parse(localStorage.getItem("xuanyu.ai.sessions.v2")!)[0].messages.find((item: any) => item.orchestration).orchestration.subtasks[0].text).toBe("已收到部分结果"));
  });

  it("只把当前执行的分工标为运行中，旧的未完成记录显示为中断", async () => {
    saveChatSessions([{ id: "old", title: "旧对话", createdAt: 1, updatedAt: 1, messages: [{ id: "stale", role: "assistant", createdAt: 1, content: "", orchestration: { ...orchestration, question: "旧未完成分工", status: "running" } }] }]);
    let finish!: (text: string) => void;
    vi.mocked(streamChatCompletion).mockImplementation(options => {
      if (options.task === "planner") return Promise.resolve(JSON.stringify({ subtasks: [{ technique: "natal", question: "本命问题" }] }));
      return new Promise(resolve => { options.onChunk("当前结果"); finish = resolve; });
    });
    render(<AIPanel currentChart={chart} />);
    await openAiHistory();
    fireEvent.click(screen.getByRole("button", { name: "旧对话" }));
    await sendWhenReady("/编排 新分工");
    expect(await screen.findByLabelText("多技法发送预览")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }));
    await screen.findByText("当前结果");
    const panel = await openAiTaskCenter();
    expect(within(panel).getByRole("region", { name: "进行中的任务" })).toHaveTextContent("新分工");
    expect(within(panel).getByRole("region", { name: "分工历史" })).toHaveTextContent("旧未完成分工");
    expect(within(panel).getByRole("region", { name: "分工历史" })).toHaveTextContent("已中断");
    expect(within(panel).getAllByRole("button", { name: /停止分工/ })).toHaveLength(1);
    fireEvent.click(within(panel).getByRole("button", { name: "停止分工 新分工" }));
    await act(async () => finish("迟到结果"));
  });

  it("登录后读取服务端分析任务并能打开真实详情", async () => {
    setSession(account("A"));
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.endsWith("/ai/analyses/job-1")) return Response.json(serverJob("服务端分析"));
      if (url.endsWith("/ai/analyses")) return Response.json([serverJob("服务端分析")]);
      if (url.endsWith("/ai/status")) return Response.json({ configured: false });
      return Response.json([]);
    });
    render(<AIPanel session={account("A")} currentChart={null} />);
    const panel = await openAiTaskCenter();
    fireEvent.click(await within(panel).findByRole("button", { name: "查看分析 服务端分析" }));
    const detail = await screen.findByRole("dialog", { name: "技法与排盘设置" });
    expect(within(detail).getByText("任务详情：服务端分析")).toBeVisible();
    expect(within(detail).getByText("分析结果")).toBeVisible();
  });

  it("切换账号后忽略旧账号迟到的任务列表", async () => {
    let finishOld!: (response: Response) => void, aLists = 0;
    setSession(account("A"));
    vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
      if (url.endsWith("/ai/analyses")) {
        const auth = (init.headers as Record<string, string>).Authorization;
        if (auth === "Bearer A" && ++aLists > 1) return new Promise<Response>(resolve => { finishOld = resolve; });
        return Promise.resolve(Response.json(auth === "Bearer B" ? [serverJob("账号 B 任务")] : []));
      }
      if (url.endsWith("/ai/status")) return Promise.resolve(Response.json({ configured: false }));
      return Promise.resolve(Response.json([]));
    });
    const view = render(<AIPanel session={account("A")} currentChart={null} />);
    await waitFor(() => expect(aLists).toBe(1));
    await openAiTaskCenter();
    await waitFor(() => expect(finishOld).toBeDefined());
    setSession(account("B"));
    view.rerender(<AIPanel session={account("B")} currentChart={null} />);
    const panel = await openAiTaskCenter();
    expect(await within(panel).findByText("账号 B 任务")).toBeVisible();
    await act(async () => finishOld(Response.json([serverJob("账号 A 旧任务")])));
    expect(panel).not.toHaveTextContent("账号 A 旧任务");
  });

  it("旧的初始请求迟到时不会覆盖任务中心刚取得的列表", async () => {
    let finishInitial!: (response: Response) => void, lists = 0;
    setSession(account("A"));
    vi.stubGlobal("fetch", (url: string) => {
      if (url.endsWith("/ai/analyses")) return ++lists === 1 ? new Promise<Response>(resolve => { finishInitial = resolve; }) : Promise.resolve(Response.json([serverJob("最新任务")]));
      if (url.endsWith("/ai/status")) return Promise.resolve(Response.json({ configured: false }));
      return Promise.resolve(Response.json([]));
    });
    render(<AIPanel session={account("A")} currentChart={null} />);
    await waitFor(() => expect(finishInitial).toBeDefined());
    const panel = await openAiTaskCenter();
    expect(await within(panel).findByText("最新任务")).toBeVisible();
    await act(async () => finishInitial(Response.json([serverJob("旧列表任务")])));
    expect(panel).toHaveTextContent("最新任务"); expect(panel).not.toHaveTextContent("旧列表任务");
  });

  it("任务中心可打开真实外部提案审批入口，未主动读取前不发请求", async () => {
    const proposal = { id: "task-center-proposal", status: "pending", recordId: "record-1", recordName: "合成案例", reason: "合成提案", createdAt: "2026-01-01T00:00:00Z", beforeRevision: 1, acceptedFields: [], fields: [{ key: "name", label: "姓名", before: "旧名", after: "新名", accepted: false }] };
    const fetcher = vi.fn(async (url: string) => {
      if (url.endsWith("/admin/proposals")) return Response.json({ ok: true, data: { proposals: [proposal] } });
      if (url.endsWith("/admin/actions")) return Response.json({ ok: true, data: { actions: [] } });
      return Response.json([]);
    });
    vi.stubGlobal("fetch", fetcher);
    render(<AIPanel currentChart={null} />);
    const panel = await openAiTaskCenter();
    fireEvent.click(within(panel).getByText("外部提案与操作记录"));
    const external = within(panel).getByRole("region", { name: "外部 REST 与终端连接" });
    expect(fetcher.mock.calls.filter(([url]) => url.includes("/admin/"))).toHaveLength(0);
    fireEvent.change(within(external).getByLabelText("服务端账号访问令牌"), { target: { value: "test-account-token" } });
    fireEvent.click(within(external).getByRole("button", { name: "管理提案与撤销" }));
    fireEvent.change(within(external).getByLabelText("本机审批口令"), { target: { value: "test-human-token" } });
    fireEvent.click(within(external).getByRole("button", { name: "读取提案与操作记录" }));
    expect(await within(external).findByText("合成提案")).toBeVisible();
    expect(within(external).getByText("旧名")).toBeVisible();
    expect(within(external).getByText("新名")).toBeVisible();
  });
});
