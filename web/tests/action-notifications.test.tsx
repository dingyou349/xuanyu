import { useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import App from "../src/App";
import { setSession } from "../src/api";
import { XQToastNotice, XQToastProvider } from "../src/components/xq-ui";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function NoticeProbe() {
  const [notice, setNotice] = useState("");
  return <XQToastProvider>
    <button onClick={() => setNotice("已切换档案")}>切换</button>
    <XQToastNotice message={notice} onConsumed={() => setNotice("")} />
  </XQToastProvider>;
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
  // 排盘工作台是二级沉浸推栈，不渲染一级根底栏；从观象首页经「我的」进入。
  window.location.hash = "#home";
  const { container } = render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "我的" }));
  fireEvent.click(await screen.findByRole("button", { name: "退出登录" }));
  const message = await screen.findByText("已退出登录");
  const stack = message.closest(".xy-toast-stack");
  expect(stack?.parentElement).toBe(document.body);
  expect(container.contains(message)).toBe(false);
});

it("uses floating feedback after selecting a profile", async () => {
  window.location.hash = "#chart/input/astrochart";
  vi.stubGlobal("fetch", async () => Response.json([]));
  const { container } = render(<App />);
  fireEvent.click(within(screen.getByTestId("topbar-actions")).getByRole("button", { name: "切换档案" }));
  const modal = screen.getByRole("dialog", { name: /档案管理/ });
  fireEvent.click(within(modal).getByText("我的命盘").closest('[role="listitem"]')!);
  const message = await screen.findByText("已切换至档案：我的命盘");
  expect(message.closest(".xy-toast-stack")?.parentElement).toBe(document.body);
  expect(container.contains(message)).toBe(false);
});
