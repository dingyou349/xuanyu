import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { HuangliZeriWorkspace } from "../src/renderers/zeri/HuangliZeriWorkspace";
import { RESPONSIVE_QUERIES } from "../src/design/breakpoints";
import { chooseSelectValue } from "./helpers/select";

vi.mock("../src/renderers/zeri/HuangliZeriPanel", () => ({
  HuangliZeriPanel: () => <label>找局草稿<input defaultValue="初始" /></label>,
}));

let phone: boolean;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-07T02:00:00Z"));
  phone = true;
  vi.stubGlobal("matchMedia", (media: string) => ({
    media, get matches() { return media === RESPONSIVE_QUERIES.workbenchPhone && phone; },
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it("手机先显示月历，日期、日课和找局保持联动并可切回桌面", async () => {
  const chart = { params: { zone: "+08:00", latitude: 30, longitude: 120 } };
  render(<HuangliZeriWorkspace chart={chart} zone="+08:00" />);
  const grid = screen.getByRole("grid", { name: "老黄历月历" });
  expect(grid).toBeVisible();
  expect(screen.getByLabelText("黄历设置")).not.toBeVisible();
  expect(screen.getByLabelText("当日日课")).not.toBeVisible();

  fireEvent.click(within(grid).getByRole("gridcell", { name: "2026-11-10" }));
  fireEvent.click(screen.getByRole("button", { name: "黄历择日日课" }));
  let details = screen.getByRole("dialog", { name: "黄历择日日课" });
  expect(within(details).getByText(/2026-11-10 · 星期/)).toBeVisible();
  expect(within(details).getByRole("table", { name: "时辰吉凶" })).toBeVisible();
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));

  fireEvent.click(screen.getByRole("button", { name: "黄历择日参数" }));
  let settings = screen.getByRole("dialog", { name: "黄历择日参数" });
  expect(within(settings).getByRole("combobox", { name: "黄历日" })).toHaveAttribute("data-value", "10");
  fireEvent.click(within(settings).getByRole("button", { name: "黄历择日…" }));
  let search = await screen.findByRole("dialog", { name: "黄历择日·择吉工作台" });
  fireEvent.change(within(search).getByLabelText("找局草稿"), { target: { value: "保留" } });
  fireEvent.click(within(search).getByRole("button", { name: "关闭" }));
  settings = await screen.findByRole("dialog", { name: "黄历择日参数" });
  fireEvent.click(within(settings).getByRole("button", { name: "黄历择日…" }));
  search = await screen.findByRole("dialog", { name: "黄历择日·择吉工作台" });
  expect(within(search).getByLabelText("找局草稿")).toHaveValue("保留");
  fireEvent.click(within(search).getByRole("button", { name: "关闭" }));
  settings = await screen.findByRole("dialog", { name: "黄历择日参数" });
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));

  act(() => { phone = false; window.dispatchEvent(new Event("resize")); });
  expect(screen.getByRole("grid", { name: "老黄历月历" })).toBe(grid);
  await waitFor(() => expect(screen.getByText(/2026-11-10 · 星期/)).toBeVisible());
  expect(screen.getByLabelText("黄历设置")).toBeVisible();
});

it("年度吉凶榜可从手机进入并选择日期返回月历", async () => {
  render(<HuangliZeriWorkspace chart={{ params: { latitude: 30, longitude: 120 } }} zone="+08:00" />);
  fireEvent.click(screen.getByRole("button", { name: "黄历择日参数" }));
  chooseSelectValue("黄历视图", "year");
  fireEvent.click(screen.getByRole("button", { name: "关闭" }));
  const table = await screen.findByRole("table", { name: "年度吉凶榜" });
  const date = within(table).getAllByRole("button")[0];
  const selected = date.textContent;
  fireEvent.click(date);
  const grid = screen.getByRole("grid", { name: "老黄历月历" });
  expect(within(grid).getByRole("gridcell", { name: selected || "" })).toHaveAttribute("aria-selected", "true");
});
