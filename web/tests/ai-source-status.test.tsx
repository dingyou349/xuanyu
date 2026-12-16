import { beforeEach, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AIPanel } from "../src/AIPanel";
import { DEFAULT_ADVANCED_SETTINGS, saveAdvancedSettings } from "../src/ai/aiWorkspaceStore";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

it("来源失效时显示通用开场题并提示先选择案例", () => {
  const chart = { name: "已失效的盘面", kind: "astrology", params: { date: "2000-01-01" }, result: {} };
  render(<AIPanel session={null} currentChart={chart as any} requiredSourceSignature="另一盘指纹" />);
  expect(screen.getByRole("button", { name: /先帮我说明问策的用法/ })).toBeVisible();
  const input = screen.getByRole("textbox", { name: "输入研判问题" });
  fireEvent.change(input, { target: { value: '分析这张命盘的财运' } });
  fireEvent.click(screen.getByRole("button", { name: "发送消息" }));
  expect(input).toHaveValue('分析这张命盘的财运');
  expect(screen.getByText(/当前盘面不可用/)).toBeInTheDocument();
  expect(screen.getByRole("group", { name: "六大多维命理服务入口" })).toBeVisible();
});

it("未选择命盘时不声称已经接入命盘事实", () => {
  render(<AIPanel session={null} currentChart={null} />);
  expect(screen.getByRole("button", { name: /先帮我说明问策的用法/ })).toBeVisible();
  const cards = within(screen.getByRole("group", { name: "六大多维命理服务入口" }));
  expect(cards.getAllByRole("button")).toHaveLength(6);
  const preview = within(screen.getByTestId("ai-send-context-preview"));
  expect(preview.getByText("未关联案例")).toBeVisible();
  expect(preview.queryByRole("button", { name: "查看命盘与技法全文" })).toBeNull();
  expect(screen.queryByText(/已为您接入/)).toBeNull();
});

it("关闭命盘上下文后，已选择的命盘不会被显示为已注入", () => {
  expect(saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, sourceContextInjectionEnabled: false })).toBe(true);
  const chart = { name: "测试命盘", kind: "astrology", params: { date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 }, result: {}, coreVersion: "v1", calculatedAt: "2026-10-01" };
  render(<AIPanel session={null} currentChart={chart as any} />);
  const preview = within(screen.getByTestId("ai-send-context-preview"));
  expect(preview.getByText(/已关闭自动附带命盘与技法/)).toBeVisible();
  expect(preview.queryByText(/已注入命盘真值/)).toBeNull();
});
