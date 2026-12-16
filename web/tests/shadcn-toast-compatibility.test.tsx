import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AppToastProvider, useAppToast } from "../src/components/shared";

afterEach(() => vi.useRealTimers());

function Trigger() {
  const toast = useAppToast();
  return <>
    <button onClick={() => toast("已保存", "success")}>保存</button>
    <button onClick={() => toast("保存失败", "danger")}>失败</button>
  </>;
}

it("同时显示多条提示，单独关闭一条，离开通知区后按设定时间移除其余提示", () => {
  vi.useFakeTimers();
  render(<AppToastProvider duration={1200}><Trigger /></AppToastProvider>);
  fireEvent.click(screen.getByRole("button", { name: "保存" }));
  fireEvent.click(screen.getByRole("button", { name: "失败" }));
  const success = screen.getByRole("status");
  const danger = screen.getByRole("alert");
  expect(success).toHaveTextContent("已保存");
  expect(danger).toHaveTextContent("保存失败");
  fireEvent.click(within(danger).getByRole("button", { name: "关闭提示" }));
  expect(screen.queryByText("保存失败")).toBeNull();
  expect(screen.getByText("已保存")).toBeVisible();
  fireEvent.blur(screen.getByRole("region", { name: "Notifications" }), { relatedTarget: screen.getByRole("button", { name: "保存" }) });
  act(() => vi.advanceTimersByTime(1200));
  expect(screen.queryByText("已保存")).toBeNull();
});
