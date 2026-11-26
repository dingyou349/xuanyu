import { beforeEach, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AIPanel } from "../src/AIPanel";
import { DEFAULT_ADVANCED_SETTINGS, saveAdvancedSettings } from "../src/ai/aiWorkspaceStore";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

it("未选择命盘时不声称已经接入命盘事实", () => {
  render(<AIPanel session={null} currentChart={null} />);
  expect(screen.getByText(/当前为通用问答/)).toBeVisible();
  const preview = within(screen.getByTestId("ai-send-context-preview"));
  expect(preview.getByText("未挂载案例")).toBeVisible();
  expect(preview.queryByRole("button", { name: "查看命盘与技法全文" })).toBeNull();
  expect(screen.queryByText(/已为您接入/)).toBeNull();
});

it("关闭命盘上下文后，已选择的命盘不会被显示为已注入", () => {
  expect(saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, sourceContextInjectionEnabled: false })).toBe(true);
  const chart = { name: "测试命盘", kind: "astrology", params: { date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 }, result: {}, coreVersion: "v1", calculatedAt: "2026-10-01" };
  render(<AIPanel session={null} currentChart={chart as any} />);
  fireEvent.click(screen.getByRole("button", { name: /命盘与实况/ }));
  const status = screen.getByRole("region", { name: "AI命盘上下文状态" });
  expect(within(status).getByText(/命盘上下文注入已关闭/)).toBeVisible();
  expect(within(status).queryByText(/已注入命盘真值/)).toBeNull();
});
