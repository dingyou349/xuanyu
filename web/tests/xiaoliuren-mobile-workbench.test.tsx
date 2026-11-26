import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { XiaoLiuRenBoard } from "../src/renderers/mundane/XiaoLiuRenBoard";
import { invokeCnyibuNativeResult } from "../src/renderers/cnyibuNativeRpc";
import { calculateChartNative } from "../src/platform/tauriBridge";

vi.mock("../src/renderers/cnyibuNativeRpc", () => ({ invokeCnyibuNativeResult: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative: vi.fn().mockResolvedValue({ result: { liureng: { nongli: { monthInt: 12, dayInt: 5 }, fourColumns: { time: { ganzi: "甲午" } } } } }) }));
vi.mock("../src/renderers/liuyao/LiuYaoTimePlace", () => ({
  liuyaoCoordinate: (value: unknown) => typeof value === "number" ? value : undefined,
  LiuYaoTimePlace: () => <div>占时时地</div>,
}));

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)", addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.mocked(invokeCnyibuNativeResult).mockResolvedValue({ chuan: ["大安", "小吉", "空亡"], analysis: {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

it("按占时起课时，历法结果到齐后才启用起课", async () => {
  let finish!: (result: unknown) => void;
  vi.mocked(calculateChartNative).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  render(<XiaoLiuRenBoard chart={{ kind: "xiaoliuren", name: "合成时地", coreVersion: "test",
    result: {}, calculatedAt: "2026-01-01", params: {
    date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male",
  } }} />);
  const cast = screen.getByRole("button", { name: "起课" });
  expect(cast).toBeDisabled();
  await act(async () => finish({ result: { liureng: { nongli: { monthInt: 12, dayInt: 5 }, fourColumns: { time: { ganzi: "甲午" } } } } }));
  expect(cast).toBeEnabled();
  fireEvent.click(cast);
  await waitFor(() => expect(invokeCnyibuNativeResult).toHaveBeenCalledWith("cnyibu/interpretation-history", expect.objectContaining({
    method: "qiKe", args: [{ m: 12, d: 5, h: 7, school: "main" }],
  }), expect.anything()));
});

it("手机按手动三数起课，保留参数及判读页签", async () => {
  const chart = { kind: "xiaoliuren", name: "手机小六壬", calculatedAt: "2026-01-01", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 } } as any;
  render(<XiaoLiuRenBoard chart={chart} />);
  expect(screen.getByRole("main", { name: "小六壬盘面" })).toBeVisible();
  expect(screen.queryByRole("complementary", { name: "小六壬设置" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "小六壬参数" }));
  let settings = screen.getByRole("dialog", { name: "小六壬参数" });
  fireEvent.click(within(settings).getByRole("switch", { name: "取数" }));
  for (const [name, value] of [["月数", "3"], ["日数", "5"], ["时数", "7"]]) fireEvent.change(within(settings).getByLabelText(name), { target: { value } });
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "起课" }));
  await waitFor(() => expect(invokeCnyibuNativeResult).toHaveBeenCalledWith("cnyibu/interpretation-history", expect.objectContaining({ args: [{ m: 3, d: 5, h: 7, school: "main" }] }), expect.anything()));
  await waitFor(() => expect(screen.getByRole("main", { name: "小六壬盘面" })).toHaveTextContent("大安"));
  expect(screen.getByRole("region", { name: "小六壬盘面放大查看" })).toContainElement(screen.getByRole("main", { name: "小六壬盘面" }));
  fireEvent.click(screen.getByRole("button", { name: "小六壬参数" }));
  settings = screen.getByRole("dialog", { name: "小六壬参数" });
  expect(within(settings).getByLabelText("日数")).toHaveValue(5);
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "小六壬判读" }));
  let details = screen.getByRole("dialog", { name: "小六壬判读" });
  fireEvent.click(within(details).getByRole("tab", { name: "法诀" }));
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "小六壬判读" }));
  details = screen.getByRole("dialog", { name: "小六壬判读" });
  expect(within(details).getByRole("tab", { name: "法诀" })).toHaveAttribute("aria-selected", "true");
});
