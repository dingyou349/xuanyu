import React from "react";
import { act, cleanup, render, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import results from "./fixtures/module-results.json";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshotForChart, saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { sourceSignature } from "../src/ai/sourceIdentity";
import { relocationExtrasFingerprint } from "../src/ai/relocationSettings";
import { relocationBirth, relocationChart, relocationReference } from "./support/relocationV314";
import { TRANSFORM_GROUPS, TRANSFORM_PLANETS, readTransformSettings, saveTransformSettings, resetTransformSettings, buildTransformRequest, TRANSFORM_SETTINGS_KEY } from "../src/renderers/auxiliary/transform/transformSettings";
import { ZODIAC_VERSIONS, readZodiacSettings, saveZodiacSettings, resetZodiacSettings, buildZodiacRequest, ZODIAC_SETTINGS_KEY } from "../src/renderers/auxiliary/zodiac/zodiacSettings";
import { classifyStorageKey } from "../src/renderers/astroClassical/storageKeyRegistry.js";

const { mocks, native } = vi.hoisted(() => ({
  mocks: { publicApi: vi.fn(), calculateChartNative: vi.fn(), universal: vi.fn() },
  native: { invoke: vi.fn(), params: { date: "2000/01/01", time: "12:00:00", zone: "+08:00", lat: "39n54", lon: "116e24", hsys: 3 } },
}));
vi.mock("../src/api", () => ({ publicApi: mocks.publicApi }));
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative: native.invoke }));
vi.mock("../src/renderers/astro/astroOriginalRadixParams", async importOriginal => ({
  ...await importOriginal<typeof import("../src/renderers/astro/astroOriginalRadixParams")>(),
  buildVerifiedAstroRadix: (_chart: any, params: any) => ({ hasBirth: true, params: params ?? native.params }),
}));
vi.mock("../src/platform/tauriBridge", async importOriginal => ({
  ...await importOriginal<typeof import("../src/platform/tauriBridge")>(),
  calculateChartNative: mocks.calculateChartNative, invokeUniversalBackendRpc: mocks.universal, isTauri: () => false,
}));
vi.mock("../src/renderers/astro/AstroWheel", () => ({ AstroWheel: () => <div>轮盘</div> }));
vi.mock("../src/renderers/astro/AstroInfoDeck", () => ({ AstroInfoDeck: () => <div>信息</div> }));
vi.mock("../src/renderers/relative/ReferenceSingleWheel", () => ({ ReferenceSingleWheel: () => <div>分盘轮盘</div> }));
vi.mock("../src/renderers/auxiliary/AuxiliaryDerivedSidebar", () => ({ AuxiliaryDerivedSidebar: () => <div>设置</div>, divisionalClassicalOverrides: () => ({}) }));
vi.mock("../src/renderers/relative/useRelativeWheelSettings", () => ({ useRelativeWheelSettings: () => ({}), toggleRelativeAspectLines: () => {} }));
vi.mock("../src/components/CityPickerModal", () => ({ CityPickerModal: () => null }));

import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import { useTechniqueCalculation } from "../src/hooks/useTechniqueCalculation";
import { AuxiliaryDerivedLabs } from "../src/renderers/auxiliary/AuxiliaryDerivedLabs";
import { AuxiliaryDerivedChartPanel } from "../src/renderers/auxiliary/AuxiliaryDerivedChartPanel";

afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); __resetTechniqueSnapshots(); });

describe("aux-derived-snapshot-source-v313", () => {
  const natal = { kind: "astrology", params: { date: "2000/01/01", time: "12:00:00", zone: "+08:00", lat: "39n54", lon: "116e24" } };
  const other = { ...natal, params: { ...natal.params, date: "2001/01/01" } };
  beforeEach(() => { __resetTechniqueSnapshots(); localStorage.clear(); });

  it.each(["hellenastro", "dwadasamsa", "harmonic", "draconic", "relocation"])("%s 只允许同一来源读取", key => {
    saveTechniqueSnapshot(key, "实际派生盘", {
      sourceSignature: sourceSignature(natal),
      ...(key === "relocation" ? { relocationParams: natal.params, relocationExtrasFingerprint: relocationExtrasFingerprint(natal.params) } : {}),
    });
    expect(resolveTechniqueSnapshotForChart(key, natal)?.content).toBe("实际派生盘");
    expect(resolveTechniqueSnapshotForChart(key, other)).toBeNull();
    expect(resolveTechniqueSnapshotForChart(key, null)).toBeNull();
  });

  it("重置盘缺少设置来源时仍拒绝挂载", () => {
    saveTechniqueSnapshot("relocation", "旧重置盘", { sourceSignature: sourceSignature(natal) });
    expect(resolveTechniqueSnapshotForChart("relocation", natal)).toBeNull();
  });

  it.each(["hellenastro", "dwadasamsa"])("%s 的旧无来源记录不能挂载", key => {
    saveTechniqueSnapshot(key, "旧记录");
    expect(resolveTechniqueSnapshotForChart(key, natal)).toBeNull();
  });
});

describe("aux-derived-snapshot-reactivation-v313", () => {
  const real = (results as any).harmonic;
  const chart = { kind: "astrology", name: "样例", params: native.params, result: real.chart };

  beforeEach(() => {
    __resetTechniqueSnapshots(); localStorage.clear();
    native.invoke.mockReset().mockResolvedValue(real);
    mocks.universal.mockReset().mockResolvedValue({ ResultCode: 0, Result: relocationBirth.classical });
  });

  it.each([["chart13", "hellenastro"], ["chart12", "dwadasamsa"], ["harmonic", "harmonic"], ["draconic", "draconic"], ["relocation", "relocation"]] as const)("%s 重新激活真实快照而不重算", async (method, key) => {
    const source = method === "relocation" ? relocationChart : chart;
    const params = method === "relocation" ? relocationChart.params : native.params;
    if (method === "relocation") native.invoke.mockImplementation(async (_ep, request) => relocationReference(request));
    const panel = (active: boolean) => method === "chart13" || method === "chart12"
      ? <AuxiliaryDerivedChartPanel method={method} chart={source} chartParams={params} sourceChart={source} active={active} />
      : <AuxiliaryDerivedLabs method={method} chart={source} chartParams={params} sourceChart={source} active={active} />;
    const view = render(panel(true));
    await waitFor(() => expect(resolveTechniqueSnapshotForChart(key, source)?.content).toBeTruthy());
    const original = resolveTechniqueSnapshotForChart(key, source)!, calls = native.invoke.mock.calls.length;
    view.rerender(panel(false));
    act(() => { saveTechniqueSnapshot(key, "其他页面的旧结果", { ...original.meta, sourceSignature: sourceSignature(source) }); });
    expect(resolveTechniqueSnapshotForChart(key, source)?.content).toBe("其他页面的旧结果");
    view.rerender(panel(true));
    await waitFor(() => expect(resolveTechniqueSnapshotForChart(key, source)?.content).toBe(original.content));
    expect(native.invoke).toHaveBeenCalledTimes(calls);
  });
});

describe("aux-transform-zodiac-settings-v314", () => {
  beforeEach(() => { vi.restoreAllMocks(); localStorage.clear(); resetTransformSettings(); resetZodiacSettings(); });

  it("contains all 33 kinds and 19 versions with reference defaults", () => {
    const kinds = TRANSFORM_GROUPS.flatMap(g => g.kinds.map(k => k.value));
    expect(new Set(kinds).size).toBe(33);
    expect(kinds).toEqual(expect.arrayContaining(["persona", "epoch", "secondFocus", "houseTopocentric"]));
    expect(TRANSFORM_PLANETS).toHaveLength(10);
    expect(new Set(ZODIAC_VERSIONS.map(v => v.value)).size).toBe(19);
    expect(readTransformSettings()).toEqual({ kind: "inverted", planet: "Moon", shift: false, house: 1, variant: "improved", view: "positions" });
    expect(readZodiacSettings()).toEqual({ version: "z13a", view: "rows" });
    for (const key of [TRANSFORM_SETTINGS_KEY, ZODIAC_SETTINGS_KEY]) expect(classifyStorageKey(key)).toMatchObject({ kind: "settings", backup: true });
  });

  it("validates values strictly and retains only settings in storage", () => {
    localStorage.setItem(TRANSFORM_SETTINGS_KEY, JSON.stringify({ v: 1, values: { kind: "epoch", planet: "Pluto", house: "4", shift: 1, variant: "invented", view: "golden", date: "private birth" } }));
    expect(readTransformSettings()).toEqual({ kind: "epoch", planet: "Pluto", house: 1, shift: false, variant: "improved", view: "golden" });
    saveTransformSettings({ house: 4, shift: true });
    expect(JSON.parse(localStorage.getItem(TRANSFORM_SETTINGS_KEY)!).values).not.toHaveProperty("date");
    expect(readTransformSettings()).toMatchObject({ kind: "epoch", planet: "Pluto", house: 4, shift: true });
    localStorage.setItem(ZODIAC_SETTINGS_KEY, "{broken");
    expect(readZodiacSettings()).toEqual({ version: "z13a", view: "rows" });
    saveZodiacSettings({ version: "z14", view: "around" });
    expect(readZodiacSettings()).toEqual({ version: "z14", view: "around" });
  });

  it("sends only the current transform's options and removes stale nested fields", () => {
    const source = {
      date: "1975/02/10", time: "21:15:00", zone: "-08:00", lat: "47n36", lon: "122w20", transformPlanet: "Sun", transformHouse: 10,
      options: { transformPlanet: "Mars", transformShift: 1, transformVariant: "classic", zodiacVersion: "z14", orbScale: 0.75, termsVariant: 0 },
    };
    const settings = { ...readTransformSettings(), planet: "Venus", shift: true, house: 4, variant: "classic" } as const;
    expect(buildTransformRequest(source, settings)).toEqual({ date: source.date, time: source.time, zone: source.zone, lat: source.lat, lon: source.lon, orbScale: 0.75, termsVariant: 0, transformKind: "inverted", transformVariant: "classic" });
    expect(buildTransformRequest(source, { ...settings, kind: "superimposed" })).toMatchObject({ transformPlanet: "Venus", transformShift: true });
    expect(buildTransformRequest(source, { ...settings, kind: "epoch" })).toMatchObject({ transformHouse: 4 });
    expect(buildTransformRequest(source, { ...settings, kind: "vertical" })).not.toHaveProperty("transformPlanet");
    expect(buildTransformRequest(source, { ...settings, kind: "planetCentered" })).not.toHaveProperty("transformShift");
    expect(source.options.transformPlanet).toBe("Mars");
    expect(buildZodiacRequest(source, { version: "z13b", view: "year" })).toEqual({ date: source.date, time: source.time, zone: source.zone, lat: source.lat, lon: source.lon, orbScale: 0.75, termsVariant: 0, zodiacVersion: "z13b" });
  });

  it("keeps page and headless settings consistent when persistent storage fails", () => {
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("blocked", "SecurityError"); });
    saveTransformSettings({ kind: "persona", planet: "Saturn" });
    saveZodiacSettings({ version: "z12f", view: "houses13" });
    expect(readTransformSettings()).toMatchObject({ kind: "persona", planet: "Saturn" });
    expect(readZodiacSettings()).toEqual({ version: "z12f", view: "houses13" });
    set.mockRestore(); resetTransformSettings(); resetZodiacSettings();
    expect(readTransformSettings().kind).toBe("inverted");
    expect(readZodiacSettings().version).toBe("z13a");
  });
});

describe("aux-germany-full-settings-v313", () => {
  const initialParams = { date: "1990-01-01", time: "12:04:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male", hsys: 0, zodiacal: 0 };
  const chart = { kind: "germany", name: "测试", params: initialParams, result: { midpoints: [] } } as any;
  const mountHook = (openResult = vi.fn()) => ({
    openResult,
    hook: renderHook(() => useTechniqueCalculation({
      modules: COMPLETE_MODULE_DIRECTORY, chart, activeProfile: { ...initialParams, name: "测试" } as any,
      setKind: vi.fn(), setMobileView: vi.fn(), setShowTimeEdit: vi.fn(), setCoordinatesCollapsed: vi.fn(), setWorkspaceWide: vi.fn(), setNotice: vi.fn(), openResult,
    })),
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.publicApi.mockResolvedValue({ ...chart, params: initialParams });
    mocks.calculateChartNative.mockImplementation(async ({ params }: any) => ({ ...chart, params, result: { midpoints: [{ id: "real" }] } }));
  });

  it("辅盘流派重算走完整量化接口，保留并计算选中的古典口径", async () => {
    const { hook, openResult } = mountHook();
    const opts = { termsVariant: 0, triplicity: "Dorothean", lotReversal: 1, sectBuffer: "geo", aspectModel: "degree", orbs: { Venus: 7 } };
    const selected = { ...initialParams, ...opts, options: opts };
    act(() => hook.result.current.triggerTechnique("germany", selected as any, undefined, { force: true }));
    await waitFor(() => expect(openResult).toHaveBeenCalledTimes(1));
    expect(mocks.calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ kind: "germany", fullGermany: true, params: expect.objectContaining(selected) }));
    expect(openResult.mock.calls[0][0].params).toMatchObject(selected);
    expect(mocks.publicApi).not.toHaveBeenCalled();
  });

  it("辅盘缓存区分完整计算口径，不复用不同交点类型的结果", async () => {
    const { hook, openResult } = mountHook();
    act(() => hook.result.current.triggerTechnique("germany", { ...initialParams, westNodeType: "mean" } as any));
    await waitFor(() => expect(openResult).toHaveBeenCalledTimes(1));
    act(() => hook.result.current.triggerTechnique("germany", { ...initialParams, westNodeType: "true" } as any));
    await waitFor(() => expect(openResult).toHaveBeenCalledTimes(2));
    expect(mocks.calculateChartNative).toHaveBeenCalledTimes(2);
    expect(openResult.mock.calls[1][0].params.westNodeType).toBe("true");
  });

  it("切回缓存命盘后，较晚返回的上一请求不能覆盖当前结果", async () => {
    const openResult = vi.fn();
    let finishSecond!: (value: any) => void;
    mocks.calculateChartNative.mockResolvedValueOnce({ ...chart, params: initialParams, name: "A" }).mockImplementationOnce(() => new Promise(r => { finishSecond = r; }));
    const { hook } = mountHook(openResult);
    act(() => hook.result.current.triggerTechnique("germany", initialParams as any, "A"));
    await waitFor(() => expect(openResult).toHaveBeenCalledTimes(1));
    act(() => hook.result.current.triggerTechnique("germany", { ...initialParams, date: "1991-01-01" } as any, "B"));
    await waitFor(() => expect(mocks.calculateChartNative).toHaveBeenCalledTimes(2));
    act(() => hook.result.current.triggerTechnique("germany", initialParams as any, "A"));
    expect(openResult).toHaveBeenCalledTimes(2);
    await act(async () => finishSecond({ ...chart, params: { ...initialParams, date: "1991-01-01" }, name: "B" }));
    expect(openResult).toHaveBeenCalledTimes(2);
    expect(openResult.mock.calls[1][0].name).toBe("A");
  });

  it("单盘完整计算不复用窄接口缓存，并区分不同恒星黄道和古典口径", async () => {
    const { hook, openResult } = mountHook();
    const first = { ...initialParams, zodiacal: 1, siderealAyanamsa: "fagan_bradley", termsVariant: 0 };
    const second = { ...first, siderealAyanamsa: "lahiri", termsVariant: 1 };
    act(() => hook.result.current.triggerTechnique("astrology", first as any));
    await waitFor(() => expect(openResult).toHaveBeenCalledTimes(1));
    act(() => hook.result.current.triggerTechnique("astrology", first as any, undefined, { fullAstrology: true }));
    await waitFor(() => expect(openResult).toHaveBeenCalledTimes(2));
    expect(mocks.calculateChartNative).toHaveBeenCalledTimes(1);
    act(() => hook.result.current.triggerTechnique("astrology", second as any, undefined, { fullAstrology: true }));
    await waitFor(() => expect(openResult).toHaveBeenCalledTimes(3));
    expect(mocks.calculateChartNative).toHaveBeenCalledTimes(2);
    expect(mocks.calculateChartNative.mock.calls[1][0].params).toMatchObject(second);
  });
});
