import { act, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { AstroProfectionOriginalPanel } from "../src/direction/AstroProfectionOriginalPanel";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative: rpc }));

const chart = {
  params: { date: "1990/01/01", time: "12:00:00", zone: "+08:00", lat: "30n00", lon: "120e00", hsys: 1, zodiacal: 0 },
  result: { chart: { isDiurnal: true, objects: [{ id: "Sun", lon: 280 }, { id: "Moon", lon: 320 }, { id: "Asc", lon: 15 }, { id: "MC", lon: 290 }], houses: [] } },
};

beforeEach(() => { localStorage.clear(); rpc.mockReset(); });

it("初次请求进行时显示骨架，结果返回后显示小限盘", async () => {
  let finish!: (value: unknown) => void;
  rpc.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  render(<AstroProfectionOriginalPanel chart={chart} />);
  expect(screen.getByTestId("technique-skeleton")).toHaveTextContent("正在计算小限盘");
  expect(screen.queryByRole("img", { name: /小限双盘/ })).not.toBeInTheDocument();
  await act(async () => finish({ chart: { objects: [{ id: "Sun", lon: 305 }], aspects: [] }, lots: [] }));
  expect(await screen.findByRole("img", { name: /小限双盘/ })).toBeVisible();
  expect(screen.queryByTestId("technique-skeleton")).not.toBeInTheDocument();
});

it("初次请求失败后移除骨架并显示错误和重试入口", async () => {
  rpc.mockRejectedValue(new Error("网络中断"));
  render(<AstroProfectionOriginalPanel chart={chart} />);
  expect(screen.getByTestId("technique-skeleton")).toBeVisible();
  expect(await screen.findByText(/网络中断/)).toBeVisible();
  expect(screen.queryByTestId("technique-skeleton")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "确定" })).toBeVisible();
});
