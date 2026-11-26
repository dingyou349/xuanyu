import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { Chart } from "../src/types";
import { TaiXuanBoard } from "../src/renderers/mundane/TaiXuanBoard";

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

it("手机盘面优先，种子可用于起盘并保留全文页签", () => {
  const result = { seed: 123, taixuan: { zhou: "中", gua: { name: "中", text: "真实首辞" }, allLines: [{ name: "初一", content: "真实全文" }] }, sections: [] };
  const chart = { kind: "taixuan", name: "手机样本", calculatedAt: "2026-01-01", coreVersion: "test",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male", options: { seed: 123 } }, result } as Chart;
  const request = vi.fn();
  render(<TaiXuanBoard chart={chart} result={result} onRecalculate={request} />);
  expect(screen.getByRole("main", { name: "太玄盘面" })).toHaveTextContent("真实首辞");
  expect(screen.queryByRole("complementary", { name: "太玄设置" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "太玄参数" }));
  let settings = screen.getByRole("dialog", { name: "太玄参数" });
  fireEvent.change(within(settings).getByLabelText("起筮种子"), { target: { value: "0" } });
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "起盘" }));
  expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ options: expect.objectContaining({ seed: 0 }) }));
  fireEvent.click(screen.getByRole("button", { name: "太玄参数" }));
  settings = screen.getByRole("dialog", { name: "太玄参数" });
  expect(within(settings).getByLabelText("起筮种子")).toHaveValue("0");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "太玄判读" }));
  let details = screen.getByRole("dialog", { name: "太玄判读" });
  fireEvent.click(within(details).getByRole("tab", { name: "全文" }));
  expect(within(details).getByText("真实全文")).toBeVisible();
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "太玄判读" }));
  details = screen.getByRole("dialog", { name: "太玄判读" });
  expect(within(details).getByRole("tab", { name: "全文" })).toHaveAttribute("aria-selected", "true");
});
