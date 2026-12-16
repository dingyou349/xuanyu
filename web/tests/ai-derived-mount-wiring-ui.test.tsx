import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTechniqueComputationCache, preparePairTechniqueResults, prepareSingleTechniqueResults } from "../src/ai/pairComputation";
import { buildPairTechniqueContext, buildSingleTechniqueContext, pairComputationSignature } from "../src/ai/pairContext";
import { useProgressionDateRevision } from "../src/ai/useProgressionDateRevision";
import { computeDivisionalMount } from "../src/ai/divisionalMountComputation";
import { computeRelocationMountResult } from "../src/ai/relocationMountComputation";
import { computeTransformedMount } from "../src/ai/transformedMountComputation";
import { savePdCustomTerms } from "../src/direction/pdOriginalCustomTerms";
import { saveDraconicHouseMode } from "../src/direction/draconicHouseSettings";
import { writeOnlyRulerExaltReception } from "../src/renderers/astroSettings/astroInfoDisplayStore";
import { __resetClassicalGlobalsCacheForTest, setClassicalChartGlobal } from "../src/renderers/astroClassical/classicalChartGlobals";
import { withRelocationSessionTarget } from "../src/ai/relocationSessionTarget";
import { sourceSignature } from "../src/ai/sourceIdentity";
import { orchestrationCandidates } from "../src/ai/orchestrationContext";

vi.mock("../src/ai/divisionalMountComputation", async importOriginal => ({
  ...(await importOriginal<typeof import("../src/ai/divisionalMountComputation")>()),
  computeDivisionalMount: vi.fn(async (source: any, _params: any, key: string) => `${source.name}：${key}真实派生盘`),
}));
vi.mock("../src/ai/relocationMountComputation", async importOriginal => ({
  ...(await importOriginal<typeof import("../src/ai/relocationMountComputation")>()),
  computeRelocationMountResult: vi.fn(async (natal: any, raw: any) => {
    if (raw.relocLat == null || raw.relocLon == null) throw Error("重置盘未提供完整有效目标地点经纬度");
    return { content: `${natal.params.date} / ${raw.zone} → ${raw.relocLat}, ${raw.relocLon}`, complete: true };
  }),
}));
vi.mock("../src/ai/transformedMountComputation", async importOriginal => ({
  ...(await importOriginal<typeof import("../src/ai/transformedMountComputation")>()),
  computeTransformedMount: vi.fn(async (source: any, params: any, key: string) => `${source.name}：${key} / ${params.date}`),
}));

const baseSource = (id: string, name: string, date: string, settings: Record<string, unknown>) => ({
  id, name, params: { date, time: "12:34:56", zone: "+08:00", latitude: 26.0764, longitude: 119.3152 }, settings,
});

beforeEach(() => { localStorage.clear(); __resetClassicalGlobalsCacheForTest(); vi.clearAllMocks(); });
afterEach(() => { cleanup(); localStorage.clear(); __resetClassicalGlobalsCacheForTest(); });

describe("十二和十三分盘挂载接线", () => {
  const makeSource = (name: string, date: string) => baseSource(name, name, date, { hellenastro: { strongRecption: 1 }, dwadasamsa: {} });

  it("各自选择对应派生盘，沿用本命默认宫制与随盘设置", async () => {
    const source = makeSource("合成甲", "2000-01-01");
    const result = await prepareSingleTechniqueResults(source, ["hellenastro", "dwadasamsa"]);
    expect(result.self.hellenastro).toMatchObject({ status: "ready", content: "合成甲：hellenastro真实派生盘" });
    expect(result.self.dwadasamsa).toMatchObject({ status: "ready", content: "合成甲：dwadasamsa真实派生盘" });
    expect(computeDivisionalMount).toHaveBeenCalledWith(source, expect.objectContaining({ hsys: 1, strongRecption: 1 }), "hellenastro", expect.anything());
    expect(computeDivisionalMount).toHaveBeenCalledWith(source, expect.objectContaining({ hsys: 1 }), "dwadasamsa", expect.anything());
  });

  it("双盘保持各自出生资料，技法范围内显式宫制覆盖默认值", async () => {
    const self = makeSource("合成甲", "2000-01-01"), partner = makeSource("合成乙", "1990-03-10");
    Object.assign(partner.settings.hellenastro as any, { hsys: 3 });
    const result = await preparePairTechniqueResults(self, partner, ["hellenastro"]);
    expect(result.self.hellenastro?.content).toContain("合成甲");
    expect(result.partner.hellenastro?.content).toContain("合成乙");
    expect(computeDivisionalMount).toHaveBeenCalledWith(partner, expect.objectContaining({ date: "1990-03-10", hsys: 3 }), "hellenastro", expect.anything());
  });

  it("全局日界、古典、显示和界表变动通知页面并使结果与缓存失效", async () => {
    const source = makeSource("合成甲", "2000-01-01"), cache = createTechniqueComputationCache();
    const { result: revision, unmount } = renderHook(() => useProgressionDateRevision(source, null, ["hellenastro"]));
    const first = await prepareSingleTechniqueResults(source, ["hellenastro"], { cache });
    await prepareSingleTechniqueResults(source, ["hellenastro"], { cache });
    expect(computeDivisionalMount).toHaveBeenCalledTimes(1);
    act(() => writeOnlyRulerExaltReception(true));
    expect(revision.current).toBeGreaterThan(0);
    expect(pairComputationSignature(source, null, ["hellenastro"])).not.toBe(first.signature);
    await prepareSingleTechniqueResults(source, ["hellenastro"], { cache });
    expect(computeDivisionalMount).toHaveBeenCalledTimes(2);
    let prior = revision.current;
    act(() => setClassicalChartGlobal("westNodeType", "true"));
    expect(revision.current).toBeGreaterThan(prior);
    prior = revision.current;
    const day = Array.from({ length: 12 }, () => [["jupiter", 6], ["venus", 6], ["mercury", 6], ["mars", 6], ["saturn", 6]]);
    act(() => savePdCustomTerms({ day, night: null }));
    expect(revision.current).toBeGreaterThan(prior);
    prior = revision.current;
    act(() => {
      localStorage.setItem("horosa.lifespan.method", "dorotheus");
      window.dispatchEvent(new StorageEvent("storage", { key: "horosa.lifespan.method", newValue: "dorotheus" }));
    });
    expect(revision.current).toBeGreaterThan(prior);
    unmount();
  });
});

describe("重置盘挂载接线", () => {
  const source = (name: string, date: string, target: Record<string, unknown>) => baseSource(name, name, date, { astrology: { hsys: 3 }, relocation: target });
  const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: { source: params.date } }));

  it("分别按两张命盘计算，并只把重置地点覆盖到各自本命参数", async () => {
    const self = source("甲", "2000-01-01", { relocLat: 0, relocLon: 0, zone: "+00:00" });
    const partner = source("乙", "1990-03-10", { relocLat: "33s52", relocLon: "151e12" });
    const result = await preparePairTechniqueResults(self, partner, ["relocation"], { calculate });
    expect(result.self.relocation).toMatchObject({ status: "ready", content: "2000-01-01 / +08:00 → 0, 0" });
    expect(result.partner.relocation).toMatchObject({ status: "ready", content: "1990-03-10 / +08:00 → 33s52, 151e12" });
    expect(calculate).toHaveBeenCalledTimes(2);
    expect(computeRelocationMountResult).toHaveBeenCalledWith(
      expect.objectContaining({ params: expect.objectContaining({ date: "2000-01-01", hsys: 3 }) }),
      expect.objectContaining({ date: "2000-01-01", zone: "+08:00", hsys: 3, relocLat: 0, relocLon: 0 }),
      expect.anything(),
    );
  });

  it("缺目标地点时明确未提供，不把出生地点当成目标", async () => {
    const result = await prepareSingleTechniqueResults(source("甲", "2000-01-01", {}), ["relocation"], { calculate });
    expect(result.self.relocation).toMatchObject({ status: "missing", content: expect.stringContaining("目标地点") });
  });

  it("目标和全局格式设置变化使缓存及页面重新计算", async () => {
    const self = source("甲", "2000-01-01", { relocLat: 0, relocLon: 0 }), cache = createTechniqueComputationCache();
    const { result: revision, unmount } = renderHook(() => useProgressionDateRevision(self, null, ["relocation"]));
    const first = await prepareSingleTechniqueResults(self, ["relocation"], { calculate, cache });
    await prepareSingleTechniqueResults(self, ["relocation"], { calculate, cache });
    expect(computeRelocationMountResult).toHaveBeenCalledTimes(1);
    (self.settings.relocation as any).relocLon = 1;
    expect(pairComputationSignature(self, null, ["relocation"])).not.toBe(first.signature);
    await prepareSingleTechniqueResults(self, ["relocation"], { calculate, cache });
    expect(computeRelocationMountResult).toHaveBeenCalledTimes(2);
    const before = revision.current;
    act(() => writeOnlyRulerExaltReception(true));
    expect(revision.current).toBeGreaterThan(before);
    await prepareSingleTechniqueResults(self, ["relocation"], { calculate, cache });
    expect(computeRelocationMountResult).toHaveBeenCalledTimes(3);
    unmount();
  });

  it("本轮目标分别作用于两人，保留原始档案和快照身份，并可显式清除已存目标", async () => {
    const self = source("甲", "2000-01-01", { relocLat: 20, relocLon: 30 }), partner = source("乙", "1990-03-10", { relocLat: 40, relocLon: 50 });
    const a = withRelocationSessionTarget(self, { relocLat: 0, relocLon: 0 }), b = withRelocationSessionTarget(partner, { relocLat: "33s52", relocLon: "151e12" });
    expect(sourceSignature(a)).toBe(sourceSignature(self));
    expect(self.settings.relocation).toEqual({ relocLat: 20, relocLon: 30 });
    const computed = await preparePairTechniqueResults(a, b, ["relocation"], { calculate });
    expect(computed.self.relocation?.content).toContain("→ 0, 0");
    expect(computed.partner.relocation?.content).toContain("→ 33s52, 151e12");
    expect(buildPairTechniqueContext(a, b, ["relocation"], { computed }).techniquesUsed).toHaveLength(2);
    const cache = createTechniqueComputationCache();
    const single = await prepareSingleTechniqueResults(a, ["relocation"], { calculate, cache });
    expect(buildSingleTechniqueContext(a, ["relocation"], { computed: single }).techniquesUsed).toHaveLength(1);
    const orchestration = orchestrationCandidates({ chart: a, partner: null, keys: ["relocation"], computed: null, singleComputed: single, singleKeys: ["relocation"] });
    expect(orchestration.candidates[0]?.context).toContain("→ 0, 0");
    const cleared = withRelocationSessionTarget(self, null);
    expect(pairComputationSignature(cleared, null, ["relocation"])).not.toBe(single.signature);
    expect((await prepareSingleTechniqueResults(cleared, ["relocation"], { calculate, cache })).self.relocation).toMatchObject({ status: "missing", content: expect.stringContaining("目标地点") });
    expect(self.settings.relocation).toEqual({ relocLat: 20, relocLon: 30 });
  });
});

describe("调波盘与龙盘挂载接线", () => {
  const source = (name: string, date: string) => baseSource(name, name, date, { astrology: { hsys: 3 }, harmonic: { harmonic: 12 }, draconic: { draconicHouses: "shift" } });

  it("各自使用本命设置和技法口径，双盘不串用来源", async () => {
    const self = source("甲", "2000-01-01"), partner = source("乙", "1990-03-10");
    const result = await preparePairTechniqueResults(self, partner, ["harmonic", "draconic"]);
    expect(result.self.harmonic).toMatchObject({ status: "ready", content: "甲：harmonic / 2000-01-01" });
    expect(result.partner.draconic).toMatchObject({ status: "ready", content: "乙：draconic / 1990-03-10" });
    expect(computeTransformedMount).toHaveBeenCalledWith(self, expect.objectContaining({ hsys: 3, harmonic: 12 }), "harmonic", expect.anything());
    expect(computeTransformedMount).toHaveBeenCalledWith(partner, expect.objectContaining({ hsys: 3, draconicHouses: "shift" }), "draconic", expect.anything());
  });

  it("龙盘全局宫位口径改变后页面与缓存都刷新", async () => {
    const self = source("甲", "2000-01-01");
    self.settings.draconic = {} as any;
    const cache = createTechniqueComputationCache();
    const { result: revision, unmount } = renderHook(() => useProgressionDateRevision(self, null, ["draconic"]));
    const first = await prepareSingleTechniqueResults(self, ["draconic"], { cache });
    await prepareSingleTechniqueResults(self, ["draconic"], { cache });
    expect(computeTransformedMount).toHaveBeenCalledTimes(1);
    const before = revision.current;
    act(() => saveDraconicHouseMode("shift"));
    expect(revision.current).toBeGreaterThan(before);
    expect(pairComputationSignature(self, null, ["draconic"])).not.toBe(first.signature);
    await prepareSingleTechniqueResults(self, ["draconic"], { cache });
    expect(computeTransformedMount).toHaveBeenCalledTimes(2);
    unmount();
  });

  it("命盘参数中直接保存的调波阶数不被空的技法配置覆盖", async () => {
    const self: any = source("甲", "2000-01-01");
    self.params.harmonic = 12;
    self.settings.harmonic = {};
    await prepareSingleTechniqueResults(self, ["harmonic"]);
    expect(computeTransformedMount).toHaveBeenCalledWith(self, expect.objectContaining({ harmonic: 12 }), "harmonic", expect.anything());
  });
});
