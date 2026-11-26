import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { SanShiUnitedPanel } from "../src/renderers/sanshi/SanShiUnitedPanel";
import { chooseSelectOption } from "./helpers/select";

vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative: vi.fn().mockRejectedValue(new Error("offline")) }));
vi.mock("../src/platform/qimen/qimenWorkspace", () => ({
  resolveQimenCalendar: vi.fn().mockRejectedValue(new Error("offline")), requestQimenWorkspacePan: vi.fn(),
}));
vi.mock("../src/platform/sanshi/compute", () => ({ computeSanshiUnited: () => ({
  ok: true, snapshot: "【概览】\n联合盘\n【太乙】\n太乙概览\n【太乙十六宫】\n十六宫内容",
  unavailable: [], yuejiangSource: "zhongqi", taiyiSource: "local",
}) }));
vi.mock("../src/renderers/horary/DivinationTimeField", () => ({ DivinationTimeField: () => null }));
vi.mock("../src/components/CityPickerModal", () => ({ CityPickerModal: ({ onConfirm }: any) =>
  <button type="button" onClick={() => onConfirm({ latitude: 31, longitude: 121, zone: "+08:00", fullName: "上海" })}>确认测试地点</button> }));

const chart = { kind: "sanshi", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00",
  latitude: 30, longitude: 120, gender: "male", options: {} }, result: {} };

afterEach(() => {
  cleanup();
  localStorage.removeItem("horosa.sidebar.collapse.v1");
  vi.unstubAllGlobals();
});

it("手机先显示联合盘，参数与判读抽屉保留当前状态", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const onOptionsChange = vi.fn(), onWorkspaceChange = vi.fn();
  render(<SanShiUnitedPanel chart={chart} dateStr="1990-01-01" timeStr="12:00:00" zone="+08:00" lon={120} lat={30}
    onOptionsChange={onOptionsChange} onWorkspaceChange={onWorkspaceChange} />);

  expect(screen.getByTestId("sanshi-stage")).toHaveAttribute("aria-busy", "true");
  expect(await screen.findByLabelText("三式合一盘面")).toBeVisible();
  expect(screen.queryByRole("dialog", { name: "三式合一参数" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "放大盘面" }));
  expect(screen.getByRole("button", { name: "适合屏幕" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "三式合一参数" }));
  let settings = screen.getByRole("dialog", { name: "三式合一参数" });
  const skyOptions = within(settings).getByRole("button", { name: "星盘显示" });
  expect(skyOptions).toHaveAttribute("aria-expanded", "false");
  expect(skyOptions).toHaveTextContent("回归黄道");
  expect(within(settings).queryByRole("combobox", { name: "三式黄道" })).toBeNull();
  fireEvent.click(skyOptions);
  expect(within(settings).getByRole("combobox", { name: "三式黄道" })).toBeVisible();
  chooseSelectOption("三式性别", "女");
  await waitFor(() => expect(onOptionsChange).toHaveBeenLastCalledWith(chart, expect.objectContaining({ sex: 0 })));
  fireEvent.click(within(settings).getByRole("button", { name: "三式选择地点" }));
  fireEvent.click(screen.getByRole("button", { name: "确认测试地点" }));
  expect(onWorkspaceChange).toHaveBeenLastCalledWith(chart, expect.objectContaining({ cityName: "上海", latitude: 31 }));
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "三式合一参数" }));
  settings = screen.getByRole("dialog", { name: "三式合一参数" });
  expect(within(settings).getByRole("button", { name: "星盘显示" })).toHaveAttribute("aria-expanded", "true");
  expect(within(settings).getByRole("combobox", { name: "三式性别" })).toHaveTextContent("女");
  const location = within(settings).getByRole("button", { name: "三式选择地点" });
  expect(location).toBeVisible();
  expect(location).toHaveTextContent("上海");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));

  fireEvent.click(screen.getByRole("button", { name: "三式合一判读" }));
  let details = screen.getByRole("dialog", { name: "三式合一判读" });
  fireEvent.click(within(details).getByRole("tab", { name: "太乙" }));
  fireEvent.click(within(details).getByRole("tab", { name: "十六宫" }));
  expect(await within(details).findByText("十六宫内容")).toBeVisible();
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "三式合一判读" }));
  details = screen.getByRole("dialog", { name: "三式合一判读" });
  expect(within(details).getByRole("tab", { name: "十六宫" })).toHaveAttribute("aria-selected", "true");
  fireEvent.keyDown(details, { key: "Escape" });
  expect(screen.queryByRole("dialog", { name: "三式合一判读" })).toBeNull();
});
