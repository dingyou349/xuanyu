import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AIPanel } from "../src/AIPanel";
import { AiChatStreamView } from "../src/ai/AiChatStreamView";
import { getChatSessions, saveChatSessions } from "../src/aiModelService";
import { RESPONSIVE_QUERIES } from "../src/design/breakpoints";
import { closeAiHistory, closeAiTechniqueDetails, openAiHistory, openAiTechniqueDetails } from "./helpers/aiWorkspaceNavigation";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("问策主区仍可选择命主档案、合盘对象和打开技法设置", async () => {
  render(<AIPanel session={null} currentChart={null} />);
  expect(screen.queryByRole("complementary", { name: "本轮分析上下文" })).toBeNull();
  const stage = screen.getByRole("region", { name: "灵枢智能体中枢" });
  expect(within(stage).getByRole("button", { name: "切换或编辑命主档案" })).toBeVisible();
  const dialog = await openAiTechniqueDetails();
  expect(dialog).toBeVisible();
  await closeAiTechniqueDetails();
  expect(within(stage).getByRole("button", { name: "选择合盘对象" })).toBeVisible();
});

it("历史抽屉搜索筛选时保留草稿并记住筛选操作", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === RESPONSIVE_QUERIES.shellDesktop,
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  saveChatSessions([{ id: "recent", title: "已有对话", createdAt: 1, updatedAt: 1, messages: [] }]);
  render(<AIPanel session={null} currentChart={null} />);
  fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: "草稿" } });
  const history = await openAiHistory();
  fireEvent.change(within(history).getByRole("searchbox", { name: "搜索对话" }), { target: { value: "已有" } });
  expect(within(history).getByRole("button", { name: "已有对话" })).toBeVisible();
  await closeAiHistory();
  expect(screen.getByRole("textbox", { name: "输入研判问题" })).toHaveValue("草稿");
  expect(await openAiHistory()).toBeVisible();
});

it("开场引导六大服务卡与输入舱共享同一布局，更多操作保留已有草稿", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === RESPONSIVE_QUERIES.shellDesktop,
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  render(<AIPanel session={null} currentChart={null} />);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/你想解哪方面的问题|今问何事/);
  const composer = screen.getByRole("textbox", { name: "输入研判问题" });
  const cards = screen.getByRole("group", { name: "六大多维命理服务入口" });
  expect(cards.compareDocumentPosition(composer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.change(composer, { target: { value: "已有输入草稿" } });
  fireEvent.click(screen.getByRole("button", { name: "更多问策操作" }));
  const actions = await screen.findByRole("dialog", { name: "问策操作" });
  expect(within(actions).getByRole("button", { name: "命令帮助" })).toBeVisible();
  expect(composer).toHaveValue("已有输入草稿");
});

it("手机更多操作保留草稿并可打开命令帮助", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  try {
    render(<AIPanel session={null} currentChart={null} />);
    const input = screen.getByRole("textbox", { name: "输入研判问题" });
    fireEvent.change(input, { target: { value: "未发送的问题" } });
    fireEvent.click(screen.getByRole("button", { name: "更多问策操作" }));
    const actions = screen.getByRole("dialog", { name: "问策操作" });
    expect(within(actions).getByRole("button", { name: "新对话" })).toBeInTheDocument();
    expect(within(actions).getByRole("button", { name: "任务中心" })).toBeInTheDocument();
    fireEvent.click(within(actions).getByRole("button", { name: "命令帮助" }));
    const help = screen.getByRole("region", { name: "斜杠命令帮助" });
    expect(help).toBeVisible();
    expect(screen.getByRole("textbox", { name: "输入研判问题" })).toHaveValue("未发送的问题");
    fireEvent.click(within(help).getByRole("button", { name: /^\/status/ }));
    expect(screen.queryByRole("region", { name: "斜杠命令帮助" })).toBeNull();
    expect(input).toHaveValue("/status");
    expect(input).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "更多问策操作" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "问策操作" })).getByRole("button", { name: "任务中心" }));
    const tasks = screen.getByRole("dialog", { name: "任务中心" });
    expect(tasks).toBeVisible();
    fireEvent.click(within(tasks).getByRole("button", { name: "关闭任务中心" }));
    expect(input).toHaveValue("/status");
  } finally {
    vi.unstubAllGlobals();
  }
});

it("通过对话历史切换并新建会话时保留以前的消息", async () => {
  saveChatSessions([
    { id: "one", title: "第一段对话", createdAt: 1, updatedAt: 2,
      messages: [{ id: "m1", role: "assistant", content: "第一段答案", createdAt: 1 }] },
    { id: "two", title: "第二段对话", createdAt: 1, updatedAt: 1,
      messages: [{ id: "m2", role: "assistant", content: "第二段答案", createdAt: 1 }] },
  ]);
  render(<AIPanel session={null} currentChart={null} />);

  await openAiHistory();
  const history = await screen.findByRole("dialog", { name: "对话历史" });
  fireEvent.click(within(history).getByRole("button", { name: "第二段对话" }));
  expect(await screen.findByText("第二段答案")).toBeVisible();

  await openAiHistory();
  fireEvent.click(within(await screen.findByRole("dialog", { name: "对话历史" })).getByRole("button", { name: "新对话" }));
  expect(screen.queryByText("第二段答案")).toBeNull();
  expect(getChatSessions().map((session) => session.id)).toEqual(["one", "two"]);

  await openAiHistory();
  fireEvent.click(within(await screen.findByRole("dialog", { name: "对话历史" })).getByRole("button", { name: "第一段对话" }));
  expect(await screen.findByText("第一段答案")).toBeVisible();
});

it("生成时阅读旧消息不会强制跳到底部，可主动回到最新消息", () => {
  const scrollTo = vi.fn();
  const originalScrollTo = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollTo");
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: scrollTo });
  try {
    const props = {
      chatMessages: [{ id: "1", role: "user" as const, content: "问题", createdAt: 0 }],
      isStreaming: true,
      streamingText: "第一段",
      streamingReasoning: "",
    };
    const view = render(<AiChatStreamView {...props} />);
    const area = view.container.querySelector(".ai-messages-scroll-area") as HTMLElement;
    Object.defineProperties(area, {
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 400 },
      scrollTop: { configurable: true, writable: true, value: 100 },
    });
    fireEvent.scroll(area);
    scrollTo.mockClear();
    view.rerender(<AiChatStreamView {...props} streamingText="第一段和第二段" />);
    expect(scrollTo).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "跳到最新消息" }));
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 1000, behavior: "smooth" });
  } finally {
    if (originalScrollTo) Object.defineProperty(HTMLElement.prototype, "scrollTo", originalScrollTo);
    else Reflect.deleteProperty(HTMLElement.prototype, "scrollTo");
  }
});

it("等待首段回复时显示消息流内的生成状态，收到正文后收起", () => {
  const props = {
    chatMessages: [{ id: "sent", role: "user" as const, content: "问题", createdAt: 1 }],
    isStreaming: true,
    streamingText: "",
    streamingReasoning: "",
  };
  const view = render(<AiChatStreamView {...props} />);
  expect(screen.getByRole("status")).toHaveTextContent("正在生成回答");
  view.rerender(<AiChatStreamView {...props} streamingText="正文" />);
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.getByText("正文")).toBeVisible();
});
