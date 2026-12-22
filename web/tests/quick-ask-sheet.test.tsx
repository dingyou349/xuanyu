import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { SESSIONS_STORAGE_KEY, setStoredAiMode, upsertChatSession } from "../src/aiModelService";

const streamMock = vi.hoisted(() => vi.fn());
vi.mock("../src/aiModelService", async (importOriginal) => {
  const mod = await importOriginal<typeof import("../src/aiModelService")>();
  return {
    ...mod,
    streamChatCompletion: (...args: any[]) => streamMock(...args),
  };
});

const webSrc = path.resolve(import.meta.dirname, "../src");

beforeEach(() => {
  localStorage.clear();
  streamMock.mockReset();
  window.history.replaceState(null, "", "/home");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Step 3 QuickAskSheet & center-orb long-press", () => {
  it("keeps AIPanel statically excluded from QuickAskSheet & AppShell chunks", () => {
    const appShellSrc = fs.readFileSync(path.join(webSrc, "shell/AppShell.tsx"), "utf8");
    const appSrc = fs.readFileSync(path.join(webSrc, "App.tsx"), "utf8");
    const appOverlaysSrc = fs.readFileSync(path.join(webSrc, "app/AppOverlays.tsx"), "utf8");
    expect(appShellSrc).toContain("onQuickAskAi");
    expect(appShellSrc).not.toContain("QuickAskSheet");
    expect(appShellSrc).not.toContain("AIPanel");
    expect(appSrc).not.toMatch(/import\s+.*QuickAskSheet/);
    expect(appOverlaysSrc).toMatch(/lazy\(\(\)\s*=>\s*import\(["']\.\.\/ai\/QuickAskSheet["']\)/);
  });

  it("long-pressing center orb from root opens lazy QuickAskSheet without glass blur and preserves lastAiRoute", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q.includes("max-width: 1023px") || q.includes("max-width: 767px"),
      media: q,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: () => true,
    }));

    render(<App />);
    const nav = screen.getByRole("navigation", { name: "主导航" });
    const orb = nav.querySelector(".xy-tabbar-item-center") as HTMLElement;
    expect(orb).not.toBeNull();

    vi.useFakeTimers();
    fireEvent.pointerDown(orb, { button: 0, pointerType: "touch" });
    act(() => {
      vi.advanceTimersByTime(450);
    });
    vi.useRealTimers();

    const title = await screen.findByText("灵枢问策");
    expect(title).toBeInTheDocument();
    const popup = title.closest('[data-slot="drawer-popup"]') as HTMLElement;
    expect(popup).not.toBeNull();
    expect(popup.style.backdropFilter).toBe("none");

    // 仍在根页，不覆盖 #home 路由
    expect(window.location.pathname).toBe("/home");
    fireEvent.click(screen.getByRole("button", { name: "关闭灵枢问策" }));
    await waitFor(() => {
      expect(screen.queryByText("灵枢问策")).toBeNull();
    });
  });

  it("binds sourceSignature session, guards streaming promotion, and promotes chatId + draft cleanly", async () => {
    const { default: QuickAskSheet } = await import("../src/ai/QuickAskSheet");
    setStoredAiMode("platform");
    upsertChatSession({
      id: "chat-sig-1",
      title: "甲木命盘讨论",
      createdAt: 1000,
      updatedAt: 2000,
      sourceSignature: "sig-chart-abc",
      messages: [{ id: "m1", role: "assistant", content: "既有判读要点", createdAt: 1500 }],
    });

    let resolveStream!: (value: string) => void;
    streamMock.mockImplementationOnce(
      ({ onChunk }: { onChunk: (d: string) => void }) =>
        new Promise<string>((resolve) => {
          onChunk("正在推演…");
          resolveStream = resolve;
        }),
    );

    const onExpand = vi.fn();
    const onClose = vi.fn();
    render(
      <QuickAskSheet
        open
        onClose={onClose}
        onExpandFullScreen={onExpand}
        contextKind="chart"
        contextLabel="八字 · 测试盘"
        sourceSignature="sig-chart-abc"
        currentChart={{ name: "测试盘", kind: "bazi", params: {} } as any}
        session={{ user: { id: "u1", displayName: "测试" }, accessToken: "tok" } as any}
        onLogin={vi.fn()}
      />,
    );

    expect(screen.getByText("当前盘 · 八字 · 测试盘")).toBeInTheDocument();
    expect(screen.getByText("既有判读要点")).toBeInTheDocument();

    const textarea = screen.getByRole("textbox");
    fireEvent.change(textarea, { target: { value: "流年走势如何？" } });
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }));

    await waitFor(() => {
      expect(screen.getByText(/正在推演/)).toBeInTheDocument();
    });

    // 流式输出中点击展开全屏应提示等待或先停止再升格
    fireEvent.click(screen.getByRole("button", { name: "展开全屏" }));
    expect(onExpand).not.toHaveBeenCalled();
    expect(screen.getByText(/请先点击停止/)).toBeInTheDocument();

    await act(async () => {
      resolveStream("正在推演…完整结论");
    });

    // 待流结束后输入草稿再展开全屏：带着 active chatId 与草稿升格
    await waitFor(() => {
      expect(screen.getByText(/完整结论/)).toBeInTheDocument();
    });
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "继续深挖" } });
    fireEvent.click(screen.getByRole("button", { name: "展开全屏" }));

    expect(onExpand).toHaveBeenCalledWith(
      expect.objectContaining({
        chatId: "chat-sig-1",
        draft: "继续深挖",
        sourceSignature: "sig-chart-abc",
      }),
    );

    const stored = JSON.parse(localStorage.getItem(SESSIONS_STORAGE_KEY) || "[]");
    expect(stored[0].messages.some((m: any) => m.content.includes("完整结论"))).toBe(true);
  });

  it("renders Arc-style swipe handle, >=44px prompt chips, and sends chip prompts cleanly", async () => {
    const { default: QuickAskSheet } = await import("../src/ai/QuickAskSheet");
    setStoredAiMode("platform");
    streamMock.mockResolvedValueOnce("格局清奇，宜顺势而为。");

    render(
      <QuickAskSheet
        open
        onClose={vi.fn()}
        onExpandFullScreen={vi.fn()}
        contextKind="chart"
        contextLabel="八字 · 快捷提问"
        session={{ user: { id: "u1", displayName: "测试" }, accessToken: "tok" } as any}
      />,
    );

    const popup = screen.getByText("灵枢问策").closest('[data-slot="drawer-popup"]') as HTMLElement;
    expect(popup).not.toBeNull();
    expect(popup.style.backdropFilter).toBe("none");
    const swipeHandle = popup.querySelector('[data-slot="drawer-swipe-handle"]');
    expect(swipeHandle).not.toBeNull();
    expect(swipeHandle).toHaveAttribute("aria-hidden", "true");

    const chip = screen.getByRole("button", { name: "核心格局如何看？" });
    expect(chip.className).toContain("min-h-(--xy-touch)");
    expect(chip.closest(".xy-quick-ask-chips")).toHaveAttribute("data-base-ui-swipe-ignore");

    fireEvent.click(chip);
    await waitFor(() => {
      expect(screen.getByText("格局清奇，宜顺势而为。")).toBeInTheDocument();
    });
  });
});
