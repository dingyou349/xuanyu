import { describe, expect, it, vi } from "vitest";
import { preparePairTechniqueResults } from "../src/ai/pairComputation";
import { syntheticZiweiContract } from './fixtures/syntheticZiweiContract';
import { buildPairTechniqueContext } from "../src/ai/pairContext";
import { pairSourceChart } from "../src/ai/pairContext";
import pcFixture from "../../pc-contract/fixtures/complete-natal.json";
import * as api from "../src/api";
import { validatePcOperation } from "../src/pc/contract";
import { syntheticAstrology, syntheticIndia } from './fixtures/syntheticNatalResponses';

const self = { id: "a", kind: "astrology", name: "张三", coreVersion: "test", params: { date: "1990-05-18", time: "10:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, gender: "male", options: { timeAlg: 1 } }, result: { objects: {} } };
const partner = { ...self, id: "b", name: "李四", params: { ...self.params, date: "1992-03-07", time: "08:30:00", gender: "female" } };

describe("v3.12 按双盘来源分别重算", () => {
  it("缺省西方宫制与参考端相同，显式整宫制仍保留", async () => {
    const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: syntheticAstrology(params) }));
    const other = { ...partner, params: { ...partner.params, hsys: 0 } };
    const computed = await preparePairTechniqueResults(self, other, ["natal"], { calculate });
    expect(computed.self.natal?.status).toBe("ready");
    expect(computed.partner.natal?.status).toBe("ready");
    expect(calculate.mock.calls.map(([, params]) => params.hsys)).toEqual([1, 0]);
  });
  it("印度盘重算西方本命失败时保持 missing，不回退原有恒星黄道星位", async () => {
    const india = { ...self, kind: "india", result: { chart: { objects: [{ id: "Sun", sign: "Aries", lon: 10 }] } } };
    const other = { ...india, id: "b", name: "李四" };
    const computed = await preparePairTechniqueResults(india, other, ["natal"], { calculate: async () => { throw Error("西方本命核心暂不可用"); } });
    const context = buildPairTechniqueContext(india, other, ["natal"], { computed });
    expect(context.layers.filter((layer) => layer.key.startsWith("technique:")).map((layer) => layer.status)).toEqual(["missing", "missing"]);
    expect(context.missingTechniques).toHaveLength(2);
    expect(context.fullText).toContain("西方本命核心暂不可用");
    expect(context.fullText).not.toContain("白羊座");
  });

  it("显式重算失败不会被旧直接结果覆盖", async () => {
    const chart = { ...self, result: { objects: { Sun: { sign: "Aries", lon: 10 } } } };
    const other = { ...chart, id: "b", name: "李四" };
    const computed = await preparePairTechniqueResults(chart, other, ["natal"], { calculate: async () => { throw Error("重新计算失败"); } });
    const context = buildPairTechniqueContext(chart, other, ["natal"], { computed });
    expect(context.techniquesUsed).toEqual([]);
    expect(context.missingTechniques).toHaveLength(2);
    expect(context.fullText).toContain("重新计算失败");
  });
  it("默认星盘通道只提交 PC 允许字段并保留本盘计算设置", async () => {
    const operation = vi.spyOn(api, "pcOperation").mockImplementation(async (request) => {
      validatePcOperation(request);
      return { ...pcFixture.result.primary, input: request.params,
        response: { ...pcFixture.result.primary.response, Result: syntheticAstrology(request.params) } } as any;
    });
    try {
      const calculated = await preparePairTechniqueResults(self, partner, ["natal"]);
      expect(calculated.self.natal?.status).toBe("ready");
      expect(calculated.partner.natal?.status).toBe("ready");
      expect(operation.mock.calls[0]?.[0].params).toMatchObject({ date: "1990/05/18", time: "10:00:00", lat: "39.9", lon: "116.4" });
      expect(operation.mock.calls[0]?.[0].params).not.toHaveProperty("latitude");
    } finally { operation.mockRestore(); }
  });
  it("历史纪年经默认 PC 通道分发时保留 BCE 负号和儒略历闰日", async () => {
    const operation = vi.spyOn(api, "pcOperation").mockImplementation(async (request) => {
      validatePcOperation(request);
      return { ...pcFixture.result.primary, input: request.params,
        response: { ...pcFixture.result.primary.response, Result: syntheticAstrology(request.params) } } as any;
    });
    try {
      const a = { ...self, params: { ...self.params, date: "-0300-07-05" } };
      const b = { ...partner, params: { ...partner.params, date: "1500-02-29" } };
      const computed = await preparePairTechniqueResults(a, b, ["natal"]);
      expect(computed.self.natal?.status).toBe("ready");
      expect(computed.partner.natal?.status).toBe("ready");
      expect(operation.mock.calls.map(([request]) => request.params.date)).toEqual(["-300/07/05", "1500/02/29"]);
      const stored = await preparePairTechniqueResults({ ...a, params: { ...a.params, date: "-300/07/05" } }, b, ["natal"]);
      expect(stored.self.natal?.status).toBe("ready");
      expect(operation.mock.calls.at(-2)?.[0].params.date).toBe("-300/07/05");
    } finally { operation.mockRestore(); }
  });

  it("零年、改历空档和实际不存在的日期不提交重算", async () => {
    for (const date of ["0000-01-01", "-0000-01-01", "1582-10-10", "1900-02-29"]) {
      const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: syntheticAstrology(params) }));
      const computed = await preparePairTechniqueResults({ ...self, params: { ...self.params, date } }, partner, ["natal"], { calculate });
      expect(computed.self.natal?.status, date).toBe("missing");
      expect(computed.partner.natal?.status, date).toBe("ready");
      expect(calculate, date).toHaveBeenCalledTimes(1);
      expect(calculate.mock.calls[0]?.[1].date, date).toBe(partner.params.date);
    }
  });
  it("AI validates and forwards positive and negative five-digit civil years intact", async () => {
    const operation=vi.spyOn(api,"pcOperation").mockImplementation(async request=>{validatePcOperation(request);return {...pcFixture.result.primary,input:request.params,
      response:{...pcFixture.result.primary.response,Result:syntheticAstrology(request.params)}} as any;});
    try{
      const result=await preparePairTechniqueResults({...self,params:{...self.params,date:"10001-03-15"}},{...partner,params:{...partner.params,date:"-12000-01-01"}},["natal"]);
      expect(result.self.natal?.status).toBe("ready");expect(result.partner.natal?.status).toBe("ready");
      expect(operation.mock.calls.map(([request])=>request.params.date)).toEqual(["10001/03/15","-12000/01/01"]);
    }finally{operation.mockRestore();}
  });
  it("完整 PC 存档保留真实出生参数，可参与双盘技法重算", async () => {
    const pc = pairSourceChart({ ...pcFixture, id: "pc", name: "PC 本人" });
    expect(pc.kind).toBe("astrology");
    expect(pc.params.time).toBe(pcFixture.params.time);
    expect(pc.result).toEqual(pcFixture.result.primary.response.Result);
    const computed = await preparePairTechniqueResults(pc, partner, ["bazi"]);
    expect(computed.self.bazi?.status).toBe("ready");
    expect(computed.relationships[0]?.status).toBe("ready");
  });
  it("无需先打开技法页即取得两人八字/紫微和真实中式关系事实", async () => {
    const computed = await preparePairTechniqueResults(self, partner, ["bazi", "ziwei"], { calculate: syntheticZiweiContract });
    const context = buildPairTechniqueContext(self, partner, ["bazi", "ziwei"], { computed });
    const mine = context.layers.find((layer) => layer.key === "technique:bazi")!;
    const theirs = context.layers.find((layer) => layer.key === "technique:bazi@partner")!;
    expect(mine.status).toBe("ready"); expect(theirs.status).toBe("ready");
    expect(mine.content).toContain("1990"); expect(mine.content).not.toContain("1992-03-07");
    expect(theirs.content).toContain("1992"); expect(theirs.content).not.toContain("1990-05-18");
    expect(context.layers.find((layer) => layer.key === "technique:ziwei")?.status).toBe("ready");
    expect(context.layers.find((layer) => layer.key === "relationship:bazi")?.content).toContain("四柱逐柱对照");
    expect(context.layers.find((layer) => layer.key === "relationship:ziwei")?.content).toContain("四化入本人宫位");
    expect(context.fullText).not.toMatch(/undefined|NaN/);
    expect(context.fullText.length).toBeLessThanOrEqual(24000);
  });

  it("保存流派参与计算，改时刻后不会复用上一份双盘结果", async () => {
    const withSchool = { ...self, settings: { bazi: { school: "tiaohou", timeAlg: 1 } } };
    const computed = await preparePairTechniqueResults(withSchool, partner, ["bazi"]);
    const context = buildPairTechniqueContext(withSchool, partner, ["bazi"], { computed });
    expect(context.layers.find((layer) => layer.key === "relationship:bazi")?.content).toContain("本人调候派");
    const changed = { ...withSchool, params: { ...withSchool.params, time: "11:30:00" } };
    const stale = buildPairTechniqueContext(changed, partner, ["bazi"], { computed });
    expect(stale.layers.find((layer) => layer.key === "technique:bazi")?.status).toBe("missing");
    expect(stale.layers.some((layer) => layer.key === "relationship:bazi")).toBe(false);
  });

  it("比较盘请求带入两人各自日期时刻；真实相位进入独立关系层", async () => {
    const relative = await import('../src/ai/relativeMountComputation');
    const calculate = vi.spyOn(relative, 'computeRelativeMount').mockResolvedValue({ content: 'Sun / Moon 120˚ 1.25', missing: [],
      sections: [{ name: '比较盘', status: 'ready', content: 'Sun / Moon 120˚ 1.25' }] });
    try {
      const computed = await preparePairTechniqueResults(self, partner, ["relative"]);
      expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ date: self.params.date, time: self.params.time, hsys: 1 }),
        expect.objectContaining({ date: partner.params.date, time: partner.params.time }), 'relative', expect.anything());
      const context = buildPairTechniqueContext(self, partner, ["relative"], { computed });
      expect(context.layers.find((layer) => layer.key === "relationship:relative")?.content).toContain("120˚");
      expect(context.fullText).toContain("1.25");
      expect(context.fullText).not.toMatch(/undefined|NaN/);
    } finally { calculate.mockRestore(); }
  });

  it("吠陀子技法共用本盘真实计算，派生盘不会误用本命盘", async () => {
    const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: syntheticIndia(params) }));
    const divisional = vi.spyOn(await import('../src/ai/divisionalMountComputation'), 'computeDivisionalMount').mockResolvedValue('独立十三分盘');
    try {
      const computed = await preparePairTechniqueResults(self, partner, ["nakshatra", "dasha", "hellenastro"], { calculate });
      expect(calculate.mock.calls.map(([kind]) => kind)).toEqual(["india", "india"]);
      expect(computed.self.nakshatra?.status).toBe("ready");
      expect(computed.partner.dasha?.status).toBe("ready");
      expect(computed.self.hellenastro?.content).toBe('独立十三分盘');
      expect(divisional).toHaveBeenCalledTimes(2);
    } finally { divisional.mockRestore(); }
  });

  it("印度盘已存分盘口径同时影响计算和文本标签", async () => {
    const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: syntheticIndia(params) }));
    const computed = await preparePairTechniqueResults({ ...self, settings: { india: { chartnum: 9, indiaAyanamsa: "raman", indiaHsys: 7 } } }, partner, ["vedic"], { calculate });
    expect(calculate.mock.calls[0]?.[1].chartnum).toBe(9);
    expect(computed.self.vedic?.content).toContain("分盘：D9");
    expect(computed.self.vedic?.content).toContain("Raman");
    expect(computed.self.vedic?.content).toContain("Sripati");
  });

  it("参数缺失和单个计算失败显式缺失，不回退无归属快照", async () => {
    const broken = { ...self, params: { date: "1990-05-18", time: "10:00:00" } };
    const computed = await preparePairTechniqueResults(broken, partner, ["bazi", "relative"], { calculate: async () => { throw Error("核心暂不可用"); } });
    const context = buildPairTechniqueContext(broken, partner, ["bazi", "relative"], { computed });
    expect(context.layers.find((layer) => layer.key === "technique:bazi")?.status).toBe("missing");
    expect(context.layers.find((layer) => layer.key === "technique:bazi@partner")?.status).toBe("ready");
    expect(context.fullText).toContain("缺少");
    expect(context.layers.some((layer) => layer.key === "relationship:bazi" && layer.status === "ready")).toBe(false);
  });
});
