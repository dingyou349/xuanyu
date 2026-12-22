import { useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import App from "../src/App";
import { setSession } from "../src/api";
import { ToastNotice, AppToastProvider } from "../src/components/shared";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function NoticeProbe() {
  const [notice, setNotice] = useState("");
  return <AppToastProvider>
    <button onClick={() => setNotice("已切换档案")}>切换</button>
    <ToastNotice message={notice} onConsumed={() => setNotice("")} />
  </AppToastProvider>;
}

it("places action feedback outside the page and dismisses it after three seconds", () => {
  vi.useFakeTimers();
  const { container } = render(<NoticeProbe />);
  fireEvent.click(screen.getByRole("button", { name: "切换" }));
  const notice = screen.getByText("已切换档案");
  const stack = notice.closest(".xy-toast-stack");
  expect(stack?.parentElement).toBe(document.body);
  expect(container.contains(notice)).toBe(false);
  act(() => vi.advanceTimersByTime(2999));
  expect(screen.getByText("已切换档案")).toBeVisible();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.queryByText("已切换档案")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "切换" }));
  expect(screen.getByText("已切换档案")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "关闭提示" }));
  expect(screen.queryByText("已切换档案")).toBeNull();
});

it("uses floating feedback when the user signs out", async () => {
  setSession({
    accessToken: "opaque", refreshToken: "refresh", expiresIn: 900,
    user: { id: "u", email: "test@example.test", displayName: "甲", role: "USER", status: "ACTIVE" },
  });
  vi.stubGlobal("fetch", async () => Response.json({}));
  // 在桌面精度顶轨中点击「档案」进入个人中心并退出登录
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: q.includes("min-width: 1024px"),
    media: q,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: () => true,
  }));
  window.history.replaceState(null, "", "/home");
  const { container } = render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "档案" }));
  fireEvent.click(await screen.findByRole("tab", { name: "设置" }));
  fireEvent.click(await screen.findByRole("button", { name: "退出登录" }));
  fireEvent.click(await screen.findByRole("button", { name: "确认退出" }));
  const message = await screen.findByText("已退出登录");
  const stack = message.closest(".xy-toast-stack");
  expect(stack?.parentElement).toBe(document.body);
  expect(container.contains(message)).toBe(false);
});

it("uses floating feedback after selecting a profile", async () => {
  window.history.replaceState(null, "", "/chart/input/astrochart");
  vi.stubGlobal("fetch", async () => Response.json([]));
  const { container } = render(<App />);
  fireEvent.click(within(screen.getByTestId("topbar-actions")).getByRole("button", { name: "切换档案" }));
  const modal = await screen.findByRole("dialog", { name: /切换档案|档案管理/ });
  fireEvent.click(within(modal).getByText("我的命盘").closest('button, [role="listitem"]')!);
  const message = await screen.findByText("已切换至档案：我的命盘");
  expect(message.closest(".xy-toast-stack")?.parentElement).toBe(document.body);
  expect(container.contains(message)).toBe(false);
});
