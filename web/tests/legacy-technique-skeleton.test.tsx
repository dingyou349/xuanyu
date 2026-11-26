import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { AstroTrueSolarArcTransitPanel } from "../src/direction/AstroTrueSolarArcTransitPanel";
import { AstroOriginalDerivedPanel } from "../src/direction/AstroOriginalDerivedPanel";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative: rpc }));

const params = { date: "1990/01/01", time: "12:00:00", zone: "+08:00", lat: "30n00", lon: "120e00" };
const chart = { params, result: { chart: { objects: [{ id: "Sun", lon: 280 }] } } };
const result = { date: "2026-10-02 12:00:00", chart: { objects: [{ id: "Sun", lon: 300 }], aspects: [] } };

beforeEach(() => { localStorage.clear(); rpc.mockReset(); });

it("首次计算太阳弧时显示骨架，结果返回后显示内容", async () => {
  let finish!: (value: unknown) => void;
  rpc.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={params} method="solar_arc" />);
  expect(screen.getByTestId("technique-skeleton")).toHaveTextContent("正在计算太阳弧");
  expect(screen.queryByText(/真实次限太阳弧/)).toBeNull();
  await act(async () => finish(result));
  expect(await screen.findByText(/真实次限太阳弧/)).toBeVisible();
  expect(screen.queryByTestId("technique-skeleton")).toBeNull();
});

it("计算失败时移除骨架并显示错误", async () => {
  rpc.mockRejectedValue(new Error("连接失败"));
  render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={params} method="solar_arc" />);
  expect(await screen.findByRole("alert")).toHaveTextContent("连接失败");
  expect(screen.queryByTestId("technique-skeleton")).toBeNull();
});

it("派生盘首次计算时显示骨架，返回后展示结果", async () => {
  let finish!: (value: unknown) => void;
  rpc.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  render(<AstroOriginalDerivedPanel chart={chart} chartParams={params} initialMethod="harmonic" />);
  expect(screen.getByTestId("technique-skeleton")).toHaveTextContent("正在计算派生盘");
  await act(async () => finish({ positions: [{ id: "Sun", natalLon: 280, lon: 300 }] }));
  expect(await screen.findByRole("table", { name: "派生盘真实黄经" })).toBeVisible();
  expect(screen.queryByTestId("technique-skeleton")).toBeNull();
});

it.each(["harmonic", "draconic", "relocation"] as const)("%s 计算失败后用相同参数重试，并恢复加载提示", async method => {
  let finish!: (value: unknown) => void;
  rpc.mockRejectedValueOnce(new Error("派生盘连接失败"))
    .mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  render(<AstroOriginalDerivedPanel chart={chart} chartParams={params} initialMethod={method} />);
  const error = await screen.findByRole("alert");
  expect(error).toHaveTextContent("派生盘连接失败");
  expect(screen.queryByTestId("technique-skeleton")).toBeNull();

  fireEvent.click(within(error).getByRole("button", { name: "重试" }));
  expect(rpc).toHaveBeenCalledTimes(2);
  expect(rpc.mock.calls[1]).toEqual(rpc.mock.calls[0]);
  expect(screen.getByTestId("technique-skeleton")).toHaveTextContent("正在计算派生盘");
  expect(screen.queryByRole("alert")).toBeNull();

  await act(async () => finish({ positions: [{ id: "Sun", natalLon: 280, lon: 300 }] }));
  expect(await screen.findByRole("table", { name: "派生盘真实黄经" })).toBeVisible();
  expect(screen.queryByTestId("technique-skeleton")).toBeNull();
});

it("派生盘返回空结果时显示错误而不一直等待", async () => {
  rpc.mockResolvedValue(null);
  render(<AstroOriginalDerivedPanel chart={chart} chartParams={params} initialMethod="harmonic" />);
  expect(await screen.findByRole("alert")).toHaveTextContent("未收到有效的派生盘计算结果");
  expect(screen.queryByTestId("technique-skeleton")).toBeNull();
});
