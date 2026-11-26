import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import results from "./fixtures/module-results.json";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshotForChart, saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { sourceSignature } from "../src/ai/sourceIdentity";
import { relocationChart, relocationReference, relocationBirth } from './support/relocationV314';

const native = vi.hoisted(() => ({
  invoke: vi.fn(),
  params: { date: "2000/01/01", time: "12:00:00", zone: "+08:00", lat: "39n54", lon: "116e24", hsys: 3 },
}));
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative: native.invoke }));
vi.mock("../src/renderers/astroOriginalRadixParams", async importOriginal => ({
  ...await importOriginal<typeof import('../src/renderers/astroOriginalRadixParams')>(),
  buildVerifiedAstroRadix: (_chart: any, params: any) => ({ hasBirth: true, params: params ?? native.params }),
}));
vi.mock('../src/platform/tauriBridge', () => ({ isTauri: () => false, invokeUniversalBackendRpc: vi.fn(async () => ({ ResultCode: 0, Result: relocationBirth.classical })) }));
vi.mock("../src/renderers/AstroWheel", () => ({ AstroWheel: () => <div>轮盘</div> }));
vi.mock("../src/renderers/AstroInfoDeck", () => ({ AstroInfoDeck: () => <div>信息</div> }));
vi.mock("../src/renderers/relative/ReferenceSingleWheel", () => ({ ReferenceSingleWheel: () => <div>分盘轮盘</div> }));
vi.mock("../src/renderers/auxiliary/AuxiliaryDerivedSidebar", () => ({ AuxiliaryDerivedSidebar: () => <div>设置</div>, divisionalClassicalOverrides: () => ({}) }));
vi.mock("../src/renderers/relative/useRelativeWheelSettings", () => ({ useRelativeWheelSettings: () => ({}), toggleRelativeAspectLines: () => {} }));
vi.mock("../src/components/CityPickerModal", () => ({ CityPickerModal: () => null }));
import { AuxiliaryDerivedLabs } from "../src/renderers/auxiliary/AuxiliaryDerivedLabs";
import { AuxiliaryDerivedChartPanel } from "../src/renderers/auxiliary/AuxiliaryDerivedChartPanel";

const real = (results as any).harmonic;
const chart = { kind: "astrology", name: "样例", params: native.params, result: real.chart };
beforeEach(() => { __resetTechniqueSnapshots(); localStorage.clear(); native.invoke.mockReset(); native.invoke.mockResolvedValue(real); });
afterEach(() => { cleanup(); __resetTechniqueSnapshots(); localStorage.clear(); });

describe("辅盘返回缓存盘面时的 AI 快照", () => {
  it.each([
    ["chart13", "hellenastro"], ["chart12", "dwadasamsa"], ["harmonic", "harmonic"],
    ["draconic", "draconic"], ["relocation", "relocation"],
  ] as const)("%s 重新激活真实快照而不重算", async (method, key) => {
    const source = method === 'relocation' ? relocationChart : chart;
    const params = method === 'relocation' ? relocationChart.params : native.params;
    if (method === 'relocation') native.invoke.mockImplementation(async (_endpoint, request) => relocationReference(request));
    const panel = (active: boolean) => method === "chart13" || method === "chart12"
      ? <AuxiliaryDerivedChartPanel method={method} chart={source} chartParams={params} sourceChart={source} active={active} />
      : <AuxiliaryDerivedLabs method={method} chart={source} chartParams={params} sourceChart={source} active={active} />;
    const view = render(panel(true));
    await waitFor(() => expect(resolveTechniqueSnapshotForChart(key, source)?.content).toBeTruthy());
    const original = resolveTechniqueSnapshotForChart(key, source)!;
    const calls = native.invoke.mock.calls.length;
    view.rerender(panel(false));
    act(() => { saveTechniqueSnapshot(key, "其他页面的旧结果", { ...original.meta, sourceSignature: sourceSignature(source) }); });
    expect(resolveTechniqueSnapshotForChart(key, source)?.content).toBe("其他页面的旧结果");
    view.rerender(panel(true));
    await waitFor(() => expect(resolveTechniqueSnapshotForChart(key, source)?.content).toBe(original.content));
    expect(native.invoke).toHaveBeenCalledTimes(calls);
  });
});
