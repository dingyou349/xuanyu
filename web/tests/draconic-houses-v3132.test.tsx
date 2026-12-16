import React from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { invoke, save, invalidate } = vi.hoisted(() => ({ invoke: vi.fn(), save: vi.fn(), invalidate: vi.fn() }));
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative: invoke }));
vi.mock("../src/ai/original/astro/derivedAstroSnapshot", () => ({ saveDerivedAstroSnapshot: save }));
vi.mock("../src/ai/techniqueSnapshots", () => ({ invalidateTechniqueSnapshot: invalidate }));
vi.mock("../src/renderers/astro/AstroWheel", () => ({ AstroWheel: ({ chartData }: any) => <div aria-label="龙盘轮盘">{chartData.result.chart.objects[0].lon}</div> }));
vi.mock("../src/renderers/astro/AstroInfoDeck", () => ({ AstroInfoDeck: () => null }));
import { AuxiliaryDerivedLabs } from "../src/renderers/auxiliary/AuxiliaryDerivedLabs";
import { AstroOriginalDerivedPanel } from "../src/direction/AstroOriginalDerivedPanel";
import { classifyStorageKey } from "../src/renderers/astroClassical/storageKeyRegistry.js";
import { writeStudioPinnedSidebar } from "../src/hooks/useStudioPreferences";
import { chooseSelectOption } from "./helpers/select";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", lat: "39n54", lon: "116e24", hsys: 1, zodiacal: 0 };
const chart = { kind: "astrology", name: "测试盘", params, result: { chart: { objects: [{ id: "Sun", lon: 280 }], houses: [{ id: "House1", lon: 10 }] } } };
const response = (lon: number) => ({ nodeLon: 318.45, positions: [], conjunctions: [], chart: { params, chart: { objects: [{ id: "Sun", lon }], houses: [{ id: "House1", lon }] } } });
const renderLab = () => render(<AuxiliaryDerivedLabs method="draconic" chart={chart} chartParams={params} sourceChart={chart} />);
beforeEach(() => { localStorage.clear(); writeStudioPinnedSidebar("auxiliary", true); invoke.mockReset(); save.mockReset(); invalidate.mockReset(); });

it("默认整宫，切换平移口径后重算并持久化与记录快照", async () => {
  invoke.mockImplementation(async (_name, { params }) => response(params.draconicHouses === "shift" ? 42 : 20));
  const view = renderLab();
  expect(await screen.findByLabelText("龙盘轮盘")).toHaveTextContent("20");
  expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ draconicHouses: "whole" }) }));
  chooseSelectOption("宫位口径", "本命宫头平移（保留分宫制）");
  await waitFor(() => expect(screen.getByLabelText("龙盘轮盘")).toHaveTextContent("42"));
  expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ draconicHouses: "shift" }) }));
  const call = save.mock.calls.at(-1)!;
  expect(call[0]).toBe("draconic");
  expect(call[2]).toEqual(expect.objectContaining({ draconicHouses: "shift" }));
  expect(call[3]().join("\n")).toContain("宫位口径：本命宫头平移");
  expect(JSON.parse(localStorage.getItem("horosa.draconic.settings.v1")!)).toMatchObject({ values: { houseMode: "shift" } });
  expect(classifyStorageKey("horosa.draconic.settings.v1")).toMatchObject({ kind: "settings", backup: true });
  view.unmount();
  renderLab();
  expect(screen.getByRole("combobox", { name: "宫位口径" })).toHaveAttribute("data-value", "shift");
  await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ draconicHouses: "shift" }) })));
});

it("无效保存值回到整宫，迟到请求不会覆盖当前盘面和快照", async () => {
  localStorage.setItem("horosa.draconic.settings.v1", JSON.stringify({ v: 1, values: { houseMode: "invalid" } }));
  let finishOld!: (value: unknown) => void;
  invoke.mockImplementation((_name, { params }) => params.draconicHouses === "whole"
    ? new Promise(resolve => { finishOld = resolve; }) : Promise.resolve(response(42)));
  renderLab();
  expect(screen.getByRole("combobox", { name: "宫位口径" })).toHaveAttribute("data-value", "whole");
  await waitFor(() => expect(invoke).toHaveBeenCalled());
  chooseSelectOption("宫位口径", "本命宫头平移（保留分宫制）");
  expect(await screen.findByLabelText("龙盘轮盘")).toHaveTextContent("42");
  const count = save.mock.calls.length;
  await act(async () => finishOld(response(20)));
  expect(screen.getByLabelText("龙盘轮盘")).toHaveTextContent("42");
  expect(save).toHaveBeenCalledTimes(count);
});

it("独立龙首盘入口也应用已保存口径，改选后更新请求与快照", async () => {
  localStorage.setItem("horosa.draconic.settings.v1", JSON.stringify({ v: 1, values: { houseMode: "shift" } }));
  invoke.mockImplementation(async (_name, { params }) => response(params.draconicHouses === "shift" ? 42 : 20));
  render(<AstroOriginalDerivedPanel initialMethod="draconic" chart={chart} chartParams={params} />);
  await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ draconicHouses: "shift" }) })));
  expect(screen.getByLabelText("龙首盘宫位口径")).toHaveValue("shift");
  fireEvent.change(screen.getByLabelText("龙首盘宫位口径"), { target: { value: "whole" } });
  await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ draconicHouses: "whole" }) })));
  await waitFor(() => expect(save.mock.calls.at(-1)?.[2]).toEqual(expect.objectContaining({ draconicHouses: "whole" })));
  expect(save.mock.calls.at(-1)?.[3]().join("\n")).toContain("宫位口径：整宫");
});
