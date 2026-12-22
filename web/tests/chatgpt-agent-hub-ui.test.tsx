import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { upsertChatSession } from "../src/aiModelService";
import { AgentHubWorkspace } from "../src/ai/hub/AgentHubWorkspace";
import { RESTORE_ORACLE_CHAT_EVENT, setOracleSidebarSessions } from "../src/mobile/mobileHomeBridge";
import { QuietStudySidebar } from "../src/shell/QuietStudySidebar";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setOracleSidebarSessions([], null);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("ChatGPT-style Agent Hub & Desktop Sidebar UI", () => {
  it("renders time-grouped recent conversations in desktop QuietStudySidebar and restores on click", () => {
    const now = Date.now();
    const yesterday = now - 86_400_000 - 3_600_000;
    const todaySession = {
      id: "chat-today-1",
      title: "帮我看下半年流年节奏",
      createdAt: now,
      updatedAt: now,
      messages: [
        { id: "m1", role: "user" as const, content: "帮我看下半年流年节奏", createdAt: now },
        { id: "m2", role: "assistant" as const, content: "下半年宜先稳后进。", createdAt: now },
      ],
    };
    const yesterdaySession = {
      id: "chat-yday-1",
      title: "感情相处怎么磨合",
      createdAt: yesterday,
      updatedAt: yesterday,
      messages: [
        { id: "m3", role: "user" as const, content: "感情相处怎么磨合", createdAt: yesterday },
        { id: "m4", role: "assistant" as const, content: "先对齐彼此沟通节奏。", createdAt: yesterday },
      ],
    };

    upsertChatSession(todaySession);
    upsertChatSession(yesterdaySession);
    setOracleSidebarSessions([todaySession, yesterdaySession], todaySession.id);

    const onNavigate = vi.fn();
    const restoreSpy = vi.fn();
    window.addEventListener(RESTORE_ORACLE_CHAT_EVENT, restoreSpy);

    try {
      render(
        <QuietStudySidebar
          page="home"
          collapsed={false}
          onToggleCollapse={vi.fn()}
          onNavigate={onNavigate}
          onOpenCommandPalette={vi.fn()}
        />,
      );

      expect(screen.getByRole("button", { name: "新对话" })).toBeVisible();
      const history = screen.getByRole("region", { name: "最近对话" });
      expect(within(history).getByText("今天")).toBeVisible();
      expect(within(history).getByText("昨天")).toBeVisible();

      const activeBtn = within(history).getByRole("button", { name: "帮我看下半年流年节奏" });
      expect(activeBtn).toHaveAttribute("aria-current", "true");

      const otherBtn = within(history).getByRole("button", { name: "感情相处怎么磨合" });
      fireEvent.click(otherBtn);

      expect(onNavigate).toHaveBeenCalledWith("home");
      expect(restoreSpy).toHaveBeenCalledTimes(1);
      const detail = (restoreSpy.mock.calls[0]?.[0] as CustomEvent<{ sessionId?: string }>).detail;
      expect(detail?.sessionId).toBe("chat-yday-1");
    } finally {
      window.removeEventListener(RESTORE_ORACLE_CHAT_EVENT, restoreSpy);
    }
  });

  it("mounts top-left model selector, floating capsule + tools menu, and on-demand opening pills", async () => {
    render(<AgentHubWorkspace visible embedded />);

    const header = screen.getByRole("banner", { name: "灵枢上下文与工具栏" });
    expect(within(header).getByRole("button", { name: "切换推演模型" })).toBeVisible();

    const plusBtn = screen.getByRole("button", { name: "添加文件或引用术数" });
    fireEvent.click(plusBtn);
    expect(await screen.findByRole("button", { name: "附加参考文本" })).toBeVisible();
    expect(screen.getByRole("button", { name: "引用术数" })).toBeVisible();

    const pills = screen.getByRole("group", { name: "快捷问策入口" });
    expect(within(pills).getAllByRole("button")).toHaveLength(5);
    expect(screen.queryByRole("button", { name: "收起今日一签" })).toBeNull();

    fireEvent.click(within(pills).getByRole("button", { name: "今日一签" }));
    expect(screen.getByRole("button", { name: "收起今日一签" })).toBeVisible();
  });
});
