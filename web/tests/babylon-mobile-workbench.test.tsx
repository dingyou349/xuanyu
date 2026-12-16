import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { BabylonPanel } from "../src/renderers/babylon/BabylonPanel";
import { chooseSelectValue } from "./helpers/select";

const chart = { result: { params: { date: "1989/12/31", siderealAyanamsa: "aldebaran_15tau" }, chart: {
  zodiacal: "Sidereal", houses: [], objects: [
    ["Moon", 304.17], ["Sun", 255.85], ["Jupiter", 70.57], ["Venus", 281.64],
    ["Mercury", 271.14], ["Saturn", 261], ["Mars", 225.14],
  ].map(([id, lon]) => ({ id, lon })),
} } };

beforeEach(() => {
  localStorage.removeItem("horosa.babylon.settings.v1");
  sessionStorage.removeItem("xuanyu.babylon.tab.v1");
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.removeItem("horosa.babylon.settings.v1"); sessionStorage.removeItem("xuanyu.babylon.tab.v1"); });

it("手机先显示盘面，参数和判读使用同一份数据并保留选择", async () => {
  const view = render(<BabylonPanel chart={chart} referenceLayout />);
  expect(screen.getByRole("img", { name: /恒星黄道星盘/ })).toBeVisible();
  expect(screen.getByLabelText("巴比伦派系")).not.toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "巴比伦参数" }));
  let settings = await screen.findByRole("dialog", { name: "巴比伦参数" });
  chooseSelectValue("分至规范", "B8");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "巴比伦判读" }));
  let details = await screen.findByRole("dialog", { name: "巴比伦判读" });
  expect(within(details).getByText("出生历日（算术历）")).toBeVisible();
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));

  fireEvent.click(screen.getByRole("tab", { name: "微黄道" }));
  fireEvent.click(screen.getByTitle(/白羊第 1 段/));
  expect(screen.getByText(/^当前位置：/)).toHaveTextContent("白羊");
  fireEvent.click(screen.getByRole("button", { name: "巴比伦参数" }));
  settings = await screen.findByRole("dialog", { name: "巴比伦参数" });
  chooseSelectValue("十二分变体", "A");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "巴比伦判读" }));
  details = await screen.findByRole("dialog", { name: "巴比伦判读" });
  expect(within(details).getByText("三算法读出（变体 A）")).toBeVisible();
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  expect(screen.getByText(/^当前位置：/)).toHaveTextContent("白羊");

  view.rerender(<BabylonPanel chart={chart} referenceLayout active={false} />);
  expect(screen.queryByRole("button", { name: "巴比伦参数" })).not.toBeInTheDocument();
  view.rerender(<BabylonPanel chart={chart} referenceLayout active />);
  fireEvent.click(screen.getByRole("button", { name: "巴比伦参数" }));
  expect((await screen.findByRole("dialog", { name: "巴比伦参数" }))).toHaveTextContent("加于宫起点");
});

it("各文类的图表留在首屏，文字解释可通过判读入口查看", async () => {
  render(<BabylonPanel chart={chart} referenceLayout />);
  for (const [tab, chartName, explanation] of [
    ["数理星历", "会合弧阶梯函数", "周期关系"], ["图式天文", "三道星空", "ziqpu 距表出处"],
    ["医疗占星", "巴比伦医疗占星", "吉日链（与吉日历相接）"], ["天象预兆", "四国月食地理", "大预兆系列 · 四神分段"],
    ["年历预测", "目标年取数图", "目标年周期表"], ["吉日历", "出生月历", "逐日吉凶历"],
  ]) {
    fireEvent.click(screen.getByRole("tab", { name: tab }));
    expect(screen.getByLabelText(chartName)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "巴比伦判读" }));
    const details = await screen.findByRole("dialog", { name: "巴比伦判读" });
    expect(within(details).getByText(explanation)).toBeVisible();
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  }
});

it("文类页签支持方向键及首尾定位", async () => {
  render(<BabylonPanel chart={chart} referenceLayout />);
  const tabs = within(screen.getByRole("tablist", { name: "巴比伦文类子页签" })).getAllByRole("tab");
  for (const tab of tabs) {
    const panel = document.getElementById(tab.getAttribute("aria-controls") || "");
    expect(panel).toHaveAttribute("role", "tabpanel");
    expect(panel).toHaveAttribute("aria-labelledby", tab.id);
  }
  const first = screen.getByRole("tab", { name: "个人星盘" });
  first.focus();
  fireEvent.keyDown(first, { key: "End" });
  const last = screen.getByRole("tab", { name: "吉日历" });
  await waitFor(() => {
    expect(last).toHaveAttribute("aria-selected", "true");
    expect(last).toHaveFocus();
  });
  expect(document.getElementById(last.getAttribute("aria-controls") || "")).toHaveAttribute("aria-labelledby", last.id);
  expect(screen.getByLabelText("出生月历")).toBeVisible();
  fireEvent.keyDown(last, { key: "ArrowRight" });
  await waitFor(() => {
    expect(first).toHaveAttribute("aria-selected", "true");
    expect(first).toHaveFocus();
  });
});

it("桌面使用共享工作台导航，保留各文类内容", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: false,
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
  render(<BabylonPanel chart={chart} referenceLayout />);
  const tabs = screen.getByRole("tablist", { name: "巴比伦文类子页签" });
  expect(tabs).toHaveClass("xy-technique-tab-list");
  expect(screen.getByRole("img", { name: /恒星黄道星盘/ }).closest('[data-workbench-canvas="flow"]'))
    .toHaveAttribute("data-workbench-canvas", "flow");
  expect(screen.getByRole("img", { name: /恒星黄道星盘/ }).closest('[data-workbench-height="fill"]'))
    .toBeInTheDocument();
  fireEvent.click(within(tabs).getByRole("tab", { name: "吉日历" }));
  expect(screen.getByLabelText("出生月历")).toBeVisible();
});
