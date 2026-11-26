import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TaiYiNativeBoard } from "../src/renderers/taiyi/TaiYiNativeBoard";
import { chooseSelectOption } from "./helpers/select";

const chart = { kind: "taiyi", params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00",
  latitude: 30, longitude: 120, style: 3, tn: 0, showBoardMark: false } };

function phone() {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.removeItem("horosa.taiyi.settings.v1"); });

it("手机先显示盘面，参数、宫位选择和判读页签保持联动", async () => {
  phone();
  render(<TaiYiNativeBoard chart={chart} />);
  const stage = await screen.findByTestId("taiyi-stage");
  expect(stage).toBeVisible();
  expect(screen.queryByRole("dialog", { name: "太乙参数" })).toBeNull();
  expect(screen.queryByRole("dialog", { name: "太乙判读" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "放大盘面" }));
  expect(screen.getByRole("button", { name: "适合屏幕" })).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "太乙参数" }));
  let settings = screen.getByRole("dialog", { name: "太乙参数" });
  chooseSelectOption("太乙盘面标注", "开(分野/高亮/连线/点击)");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  const palace = within(stage).getByRole("button", { name: "午宫" });
  palace.focus();
  fireEvent.keyDown(palace, { key: "Enter" });
  expect(palace).toHaveAttribute("aria-pressed", "true");
  const palaceDetails = screen.getByRole("dialog", { name: "太乙判读" });
  expect(within(palaceDetails).getByRole("tab", { name: "十六宫" })).toHaveAttribute("aria-selected", "true");
  expect(within(palaceDetails).getByRole("region", { name: "午宫 · 大威" })).toBeVisible();
  fireEvent.click(within(palaceDetails).getByRole("button", { name: "关闭" }));
  await waitFor(() => expect(palace).toHaveFocus());
  fireEvent.click(screen.getByRole("button", { name: "太乙参数" }));
  settings = screen.getByRole("dialog", { name: "太乙参数" });
  expect(within(settings).getByRole("combobox", { name: "太乙盘面标注" })).toHaveTextContent("开(增强)");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));

  fireEvent.click(screen.getByRole("button", { name: "太乙判读" }));
  let details = screen.getByRole("dialog", { name: "太乙判读" });
  fireEvent.click(within(details).getByRole("tab", { name: "十六宫" }));
  expect(within(details).getByRole("table", { name: "太乙十六宫" })).toBeVisible();
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "太乙判读" }));
  details = screen.getByRole("dialog", { name: "太乙判读" });
  const palacesTab = within(details).getByRole("tab", { name: "十六宫" });
  expect(palacesTab).toHaveAttribute("aria-selected", "true");
  palacesTab.focus();
  fireEvent.keyDown(palacesTab, { key: "ArrowRight" });
  const spiritsTab = within(details).getByRole("tab", { name: "神煞" });
  await waitFor(() => expect(spiritsTab).toHaveAttribute("aria-selected", "true"));
  expect(document.activeElement).toBe(spiritsTab);
  const spiritsPanel = document.getElementById(spiritsTab.getAttribute("aria-controls")!);
  expect(spiritsPanel).toHaveAttribute("role", "tabpanel");
  expect(spiritsPanel).toHaveAttribute("aria-labelledby", spiritsTab.id);
  fireEvent.keyDown(details, { key: "Escape" });
  expect(screen.queryByRole("dialog", { name: "太乙判读" })).toBeNull();
});

it("缺盘时显示错误并保留手机参数入口", async () => {
  phone();
  render(<TaiYiNativeBoard chart={{ kind: "taiyi", params: {} }} />);
  expect(await screen.findByRole("alert")).toHaveTextContent(/需要真实公历日期/);
  fireEvent.click(screen.getByRole("button", { name: "太乙参数" }));
  const settings = screen.getByRole("dialog", { name: "太乙参数" });
  expect(within(settings).getByText("当前盘未提供完整起课时间和时区。")).toBeVisible();
  expect(within(settings).getByRole("button", { name: "太乙选择地点" })).toBeVisible();
});
