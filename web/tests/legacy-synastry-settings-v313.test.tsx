import React from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { chooseSelectOption } from "./helpers/select";

const api = vi.hoisted(() => ({ pc: vi.fn(), rpc: vi.fn() }));
vi.mock("../src/platform/tauriBridge", async importOriginal => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()),
  pcOperation: api.pc, invokeUniversalBackendRpc: api.rpc, isTauri: () => false,
}));
vi.mock("../src/renderers/astro/AstroWheel", () => ({ AstroWheel: () => <div aria-label="组合盘轮盘" /> }));
vi.mock("../src/renderers/astro/AstroInfoDeck", () => ({ AstroInfoDeck: () => null }));
import { SynastryBoard } from "../src/renderers/relative/SynastryBoard";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";

const body = (lon: number) => ({ chart: { objects: [{ id: "Sun", lon }, { id: "Moon", lon: lon + 20 }],
  houses: [{ id: "House1", lon: 30 }] } });
const comparison = (lon: number) => ({ inner: body(lon), outer: body(60),
  inToOutAsp: [{ id: "Sun", objects: [] }], outToInAsp: [{ id: "Sun", objects: [] }],
  inToOutAnti: [], outToInAnti: [], inToOutCAnti: [], outToInCAnti: [], inToOutMidpoint: {}, outToInMidpoint: {} });
const chart = { kind: "synastry", params: {
  name: "甲", date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119,
  hsys: 1, zodiacal: 0, secondName: "乙", secondDate: "1987-03-15", secondTime: "12:00:00",
  secondZone: "+08:00", secondLatitude: 26, secondLongitude: 119,
}, result: { inner: { positions: [{ id: "Sun", lon: 10 }] }, outer: { positions: [{ id: "Sun", lon: 60 }] } } } as any;
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); vi.clearAllMocks();
  writeStudioViewMode("relative", "pro");
  writeStudioPinnedSidebar("relative", true);
  api.pc.mockResolvedValue({ response: { ResultCode: 0, Result: body(40) } });
});

it("从组合盘修改设置后返回旧入口比较盘时重算并丢弃旧响应", async () => {
  let finishOld!: (value: unknown) => void;
  let finishNew!: (value: unknown) => void;
  api.rpc.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }))
    .mockImplementationOnce(() => new Promise(resolve => { finishNew = resolve; }));
  render(<SynastryBoard chart={chart} />);
  await waitFor(() => expect(api.rpc).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole("tab", { name: "组合盘" }));
  await screen.findByLabelText("组合盘轮盘");
  const house = screen.getByRole("combobox", { name: "合盘宫制" });
  if (house.tagName === "SELECT") fireEvent.change(house, { target: { value: "3" } });
  else chooseSelectOption("合盘宫制", "Placidus");
  const zodiac = screen.getByRole("combobox", { name: "合盘黄道" });
  if (zodiac.tagName === "SELECT") fireEvent.change(zodiac, { target: { value: "sidereal:fagan_bradley" } });
  else chooseSelectOption("合盘黄道", "恒星黄道 · fagan bradley");
  fireEvent.click(screen.getByRole("tab", { name: "比较盘" }));
  await waitFor(() => expect(api.rpc).toHaveBeenCalledTimes(2));
  expect(api.rpc).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({
    method: "relative_compare", params: expect.objectContaining({ hsys: 3, zodiacal: 1, siderealAyanamsa: "fagan_bradley",
      inner: expect.objectContaining({ date: "1990/01/01" }), outer: expect.objectContaining({ date: "1987/03/15" }) }),
  }));
  expect(screen.queryByRole("img", { name: /比较盘/ })).toBeNull();
  await act(async () => finishNew({ ResultCode: 0, Result: comparison(80) }));
  const wheel = await screen.findByRole("img", { name: /比较盘/ });
  expect(wheel.querySelector('[data-body="Sun"][data-longitude="80.000000"]')).toBeTruthy();
  await act(async () => finishOld({ ResultCode: 0, Result: comparison(20) }));
  expect(wheel.querySelector('[data-body="Sun"][data-longitude="80.000000"]')).toBeTruthy();
  expect(wheel.querySelector('[data-body="Sun"][data-longitude="20.000000"]')).toBeNull();
  for (const name of ["比较盘", "组合盘", "影响盘", "时空中点盘", "马克斯盘", "关系量化"])
    expect(screen.getByRole("tab", { name })).toBeEnabled();
});

it("旧入口编辑双方名称立即同步比较盘标签，不重算出生盘", async () => {
  api.rpc.mockResolvedValue({ ResultCode: 0, Result: comparison(80) });
  render(<SynastryBoard chart={chart} />);
  await screen.findByRole("img", { name: /比较盘/ });
  fireEvent.change(screen.getByDisplayValue("甲"), { target: { value: "新甲" } });
  fireEvent.change(screen.getByDisplayValue("乙"), { target: { value: "新乙" } });
  expect(screen.getByRole("radio", { name: /^新甲 影响 新乙/ })).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: /^新乙 影响 新甲/ })).toBeInTheDocument();
  expect(api.rpc).toHaveBeenCalledTimes(1);
});
