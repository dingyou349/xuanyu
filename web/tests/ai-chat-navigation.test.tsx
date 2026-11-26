import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AIPanel } from "../src/AIPanel";
import { AiChatStreamView } from "../src/ai/AiChatStreamView";
import { getChatSessions, saveChatSessions } from "../src/aiModelService";
import { RESPONSIVE_QUERIES } from "../src/design/breakpoints";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("问策主区仍可选择案例和打开技法设置", () => {
  render(<AIPanel session={null} currentChart={null} />);
  expect(screen.queryByRole("complementary", { name: "本轮分析上下文" })).toBeNull();
  const stage = screen.getByRole("region", { name: "对话分析工作台" });
  expect(within(stage).getByLabelText("选择案例")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "打开技法与命盘设置" }));
  expect(screen.getByRole("dialog", { name: "技法与排盘设置" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "完成" }));
  fireEvent.click(within(stage).getByRole("button", { name: /命盘与实况/ }));
  expect(within(stage).getByRole("region", { name: "双盘挂载" })).toBeVisible();
});

it("桌面折叠历史时保留草稿和筛选，刷新后记住折叠状态", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === RESPONSIVE_QUERIES.shellDesktop,
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  saveChatSessions([{ id: "recent", title: "已有对话", createdAt: 1, updatedAt: 1, messages: [] }]);
  const ui = render(<AIPanel session={null} currentChart={null} />);
  const history = screen.getByRole("navigation", { name: "本机对话历史" });
  const toggle = screen.getByRole("button", { name: "收起对话历史" });
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  fireEvent.change(within(history).getByRole("searchbox", { name: "搜索对话" }), { target: { value: "已有" } });
  fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: "草稿" } });
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(history).not.toBeVisible();
  expect(screen.getByRole("textbox", { name: "输入研判问题" })).toHaveValue("草稿");
  fireEvent.click(screen.getByRole("button", { name: "展开对话历史" }));
  expect(history).toBeVisible();
  expect(within(history).getByRole("searchbox", { name: "搜索对话" })).toHaveValue("已有");
  fireEvent.click(toggle);
  ui.unmount();
  render(<AIPanel session={null} currentChart={null} />);
  expect(screen.getByRole("button", { name: "展开对话历史" })).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("navigation", { name: "本机对话历史" })).toBeNull();
});

it("会话标题与辅助操作共用桌面页头，提问建议只预填输入", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === RESPONSIVE_QUERIES.shellDesktop,
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  render(<AIPanel session={null} currentChart={null} />);
  const header = screen.getByRole("group", { name: "当前问策会话" });
  expect(within(header).getByRole("heading", { name: "新对话" })).toBeVisible();
  expect(within(header).getByText("本机保存")).toBeVisible();
  const composer = screen.getByRole("textbox", { name: "输入研判问题" });
  fireEvent.click(within(screen.getByRole("region", { name: "提问建议" })).getAllByRole("button")[0]);
  expect(composer).not.toHaveValue("");
  expect(composer).toHaveFocus();

  fireEvent.click(screen.getByRole("button", { name: "更多问策操作" }));
  const actions = await screen.findByRole("dialog", { name: "问策操作" });
  fireEvent.click(within(actions).getByRole("button", { name: "放大对话字号" }));
  expect(document.querySelector(".ai-messages-scroll-area")).toHaveClass("font-size-large");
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
    expect(within(actions).getByRole("button", { name: "新对话" })).toBeVisible();
    expect(within(actions).getByRole("button", { name: "任务中心" })).toBeVisible();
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

  fireEvent.click(screen.getByRole("button", { name: "打开对话历史" }));
  const history = await screen.findByRole("dialog", { name: "对话历史" });
  fireEvent.click(within(history).getByRole("button", { name: "第二段对话" }));
  expect(await screen.findByText("第二段答案")).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "打开对话历史" }));
  fireEvent.click(within(await screen.findByRole("dialog", { name: "对话历史" })).getByRole("button", { name: "新对话" }));
  expect(screen.queryByText("第二段答案")).toBeNull();
  expect(getChatSessions().map((session) => session.id)).toEqual(["one", "two"]);

  fireEvent.click(screen.getByRole("button", { name: "打开对话历史" }));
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
