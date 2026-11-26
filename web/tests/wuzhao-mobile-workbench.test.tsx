import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { WuZhaoBoard } from "../src/renderers/mundane/WuZhaoBoard";
import { chooseSelectValue } from "./helpers/select";

vi.mock("../src/components/result/ManticResultSnapshotSink", () => ({ ManticResultSnapshotSink: () => null }));
vi.mock("../src/renderers/liuyao/LiuYaoTimePlace", () => ({
  liuyaoCoordinate: (value: unknown) => typeof value === "number" ? value : undefined,
  LiuYaoTimePlace: () => <div>占时时地</div>,
}));

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)", addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("手机先显示兆图，起盘方式及判读页签可保留", () => {
  const result = { positions: [{ label: "兆", number: 3, element: "木" }], classic: {}, sections: [] };
  const chart = { kind: "wuzhao", name: "手机五兆", calculatedAt: "2026-01-01", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, options: { castSeed: 123, panelWide: true } }, result } as any;
  const request = vi.fn();
  render(<WuZhaoBoard chart={chart} result={result} onRecalculate={request} />);
  expect(screen.getByRole("main", { name: "五兆盘面" })).toBeVisible();
  expect(screen.getByRole("region", { name: "五兆兆图区域" })).toContainElement(screen.getByLabelText("五兆兆图"));
  expect(screen.queryByRole("complementary", { name: "五兆设置" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "五兆参数" }));
  let settings = screen.getByRole("dialog", { name: "五兆参数" });
  chooseSelectValue("起盘方式", "zhushu");
  chooseSelectValue("兆", "5");
  expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ options: expect.objectContaining({ mode: "zhushu", zhaoNums: [5, 3, 3, 3, 3, 3] }) }));
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "起盘" }));
  expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ options: expect.objectContaining({ mode: "zhushu", zhaoNums: [5, 3, 3, 3, 3, 3] }) }));
  fireEvent.click(screen.getByRole("button", { name: "五兆判读" }));
  let details = screen.getByRole("dialog", { name: "五兆判读" });
  fireEvent.click(within(details).getByRole("tab", { name: "类占" }));
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "五兆判读" }));
  details = screen.getByRole("dialog", { name: "五兆判读" });
  expect(within(details).getByRole("tab", { name: "类占" })).toHaveAttribute("aria-selected", "true");
});
