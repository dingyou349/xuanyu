import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { Chart } from "../src/types";
import { ShenYiShuBoard } from "../src/renderers/mundane/ShenYiShuBoard";
import { chooseSelectOption } from "./helpers/select";

vi.mock("../src/components/result/ManticResultSnapshotSink", () => ({ ManticResultSnapshotSink: () => null }));
vi.mock("../src/renderers/liuyao/LiuYaoTimePlace", () => ({
  liuyaoCoordinate: (value: unknown) => typeof value === "number" ? value : undefined,
  LiuYaoTimePlace: () => <div>占时时地</div>,
}));

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("手机显示真实盘面并保留参数和判读页签", () => {
  const result = { hour: 12, season: "冬", shenyishu: { total: 199, pillars: [{ label: "年", ganzhi: "己巳", wuxing: "木" }],
    lianshan: "乾", guicang: "山", jixiong: { level: "平", detail: "吉凶参半" }, zhuke: { 結論: "主客相持" } },
    sections: [{ title: "起盘", rows: [{ label: "总数", value: 199 }] }] };
  const chart = { kind: "shenyishu", name: "手机样本", calculatedAt: "2026-01-01", coreVersion: "test",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, options: {} }, result } as Chart;
  const request = vi.fn();
  render(<ShenYiShuBoard chart={chart} result={result} onRecalculate={request} />);
  expect(screen.getByRole("main", { name: "神易数盘面" })).toHaveTextContent("199");
  expect(screen.queryByRole("complementary", { name: "神易数设置" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "神易数参数" }));
  let settings = screen.getByRole("dialog", { name: "神易数参数" });
  expect(within(settings).queryByLabelText("手动小时")).toBeNull();
  expect(within(settings).queryByRole("combobox", { name: "手动季令" })).toBeNull();
  chooseSelectOption("入式小时", "手动指定小时");
  fireEvent.change(within(settings).getByLabelText("手动小时"), { target: { value: "7" } });
  expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ options: expect.objectContaining({ hourSource: "manual", manualHour: 7 }) }));
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "神易数参数" }));
  settings = screen.getByRole("dialog", { name: "神易数参数" });
  expect(within(settings).getByLabelText("手动小时")).toHaveValue(7);
  chooseSelectOption("五行季令", "手动指定季令");
  chooseSelectOption("手动季令", "冬");
  expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ options: expect.objectContaining({ seasonSource: "manual", manualSeason: "冬" }) }));
  request.mockClear();
  fireEvent.change(within(settings).getByLabelText("手动小时"), { target: { value: "" } });
  expect(within(settings).getByRole("alert")).toHaveTextContent("手动小时须为 0 至 23 的整数");
  expect(request).not.toHaveBeenCalled();
  chooseSelectOption("入式小时", "自动取时间小时");
  expect(within(settings).queryByLabelText("手动小时")).toBeNull();
  expect(within(settings).queryByRole("alert")).toBeNull();
  expect(request).toHaveBeenCalledWith(expect.objectContaining({ options: expect.objectContaining({ hourSource: "auto", manualHour: 12 }) }));
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "神易数判读" }));
  let details = screen.getByRole("dialog", { name: "神易数判读" });
  fireEvent.click(within(details).getByRole("tab", { name: "兵占" }));
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "神易数判读" }));
  details = screen.getByRole("dialog", { name: "神易数判读" });
  expect(within(details).getByRole("tab", { name: "兵占" })).toHaveAttribute("aria-selected", "true");
});
