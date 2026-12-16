import { readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computeDivisionalMount, divisionalSettingsFingerprint } from "../src/ai/divisionalMountComputation";
import { computeRelativeMount } from "../src/ai/relativeMountComputation";
import { computeRelocationMount, relocationMountSettingsFingerprint } from "../src/ai/relocationMountComputation";
import { computeTransformedMount, transformedMountSettingsFingerprint } from "../src/ai/transformedMountComputation";
import { __resetClassicalGlobalsCacheForTest } from "../src/renderers/astroClassical/classicalChartGlobals";
import { saveDraconicHouseMode } from "../src/direction/draconicHouseSettings";
import { v315DerivedSnapshotExpected } from "./support/westernSnapshotReference";
import ashtakootaScores from "./fixtures/ashtakoota-v314.json";

const readJson = (rel: string) => JSON.parse(readFileSync(path.resolve(process.cwd(), rel), "utf8"));
const readGzipJson = (rel: string) => JSON.parse(gunzipSync(readFileSync(path.resolve(process.cwd(), rel))).toString("utf8"));

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
  __resetClassicalGlobalsCacheForTest();
});

describe("十三/十二分盘的独立挂载", () => {
  const cases: any[] = readJson("tests/fixtures/ai-divisional-mount-v313-oracle.json").cases;
  const setup = (item: any) => {
    const source = { params: { ...item.params }, settings: {} };
    const chart = structuredClone(item.chart);
    const positions = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto", "Pars Fortuna", "Asc", "MC"]
      .map(id => ({ id, lon: chart.chart.objects.find((row: any) => row.id === id).lon }));
    const invoke = vi.fn(async (_endpoint?: string, _payload?: any): Promise<any> => ({ chart, positions }));
    const calculate = vi.fn(async (_request?: any): Promise<any> => ({
      result: { params: { ...item.chart.params, birth: `${item.params.date.replace(/\//g, "-")} ${item.params.time.slice(0, 5)}:00` }, chart: { nongli: structuredClone(item.chart.chart.nongli) } },
    }));
    return { source, invoke, calculate };
  };

  it.each(cases)("$id 用对应真实派生盘构造参考全文", async item => {
    const { source, invoke, calculate } = setup(item);
    expect(await computeDivisionalMount(source, source.params, item.method === "chart13" ? "hellenastro" : "dwadasamsa", { invoke, calculate })).toBe(item.expected);
    expect(invoke).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({
      method: item.method, params: expect.objectContaining({ strongRecption: item.params.strongRecption, lat: item.params.lat, lon: item.params.lon, doubingSu28: 0 }),
    }));
    expect(calculate.mock.calls[0]![0].params.time).toBe(`${item.params.time.slice(0, 5)}:00`);
  });

  it("拒绝缺宫位、错来源和本命伪装成派生盘", async () => {
    const item = cases[0];
    for (const mutate of [
      (r: any) => r.chart.chart.houses.pop(),
      (r: any) => { r.chart.params.birth = "2001-01-01 12:34:56"; },
      (r: any) => { r.chart.params.lon = "120e00"; },
      (r: any) => { delete r.positions; },
      (r: any) => { delete r.chart.declParallel; },
      (r: any) => { r.chart.chart.houses[0].lon = null; },
      (r: any) => { r.chart.chart.houses[0].lon += 30; },
      (r: any) => { delete r.chart.chart.isDiurnal; },
      (r: any) => { r.chart.chart.objects.find((row: any) => row.id === "Sun").lon = null; r.positions.find((row: any) => row.id === "Sun").lon = null; },
      (r: any) => { r.chart.chart.objects.find((row: any) => row.id === "Sun").sign = "Libra"; },
      (r: any) => { r.chart.chart.objects.push({ ...r.chart.chart.objects.find((row: any) => row.id === "Sun") }); },
      (r: any) => { r.positions = r.positions.filter((row: any) => row.id !== "Neptune"); },
      (r: any) => { delete r.chart.aspects.normalAsp; },
      (r: any) => { delete r.chart.receptions.normal; },
      (r: any) => { delete r.chart.surround; },
    ]) {
      const { source, invoke, calculate } = setup(item), value = await invoke();
      mutate(value);
      invoke.mockResolvedValue(value);
      expect(await computeDivisionalMount(source, source.params, "hellenastro", { invoke, calculate }).then(() => false, () => true)).toBe(true);
    }
  });

  it("不把缺省的回包宫制或黄道误认成零值", async () => {
    for (const key of ["hsys", "zodiacal"]) {
      const { source, invoke, calculate } = setup(cases.find(item => item.id === "leap-day-india-chart12"));
      const result = await invoke();
      delete result.chart.params[key];
      invoke.mockResolvedValue(result);
      await expect(computeDivisionalMount(source, source.params, "dwadasamsa", { invoke, calculate })).rejects.toThrow();
    }
  });

  it("缺少农历、不支持的接纳值或自定义界表时明确失败", async () => {
    const { source, invoke, calculate } = setup(cases[0]);
    calculate.mockResolvedValueOnce({ result: { params: {}, chart: {} } });
    await expect(computeDivisionalMount(source, source.params, "hellenastro", { invoke, calculate })).rejects.toThrow();
    await expect(computeDivisionalMount(source, { ...source.params, strongRecption: 3 }, "hellenastro", { invoke, calculate })).rejects.toThrow();
    await expect(computeDivisionalMount(source, { ...source.params, termsVariant: 4 }, "hellenastro", { invoke, calculate })).rejects.toThrow();
    await expect(computeDivisionalMount(source, { ...source.params, termsVariant: 4, customTermsDay: Array.from({ length: 12 }, () => []) }, "hellenastro", { invoke, calculate })).rejects.toThrow();
  });

  it("自定义界表使用有效的本机表；表变更使缓存指纹失效", async () => {
    const { source, invoke, calculate } = setup(cases[0]);
    const row = ["Sun", "Moon", "Mercury", "Venus", "Mars"].map(star => [star, 6]);
    const table = { day: Array.from({ length: 12 }, () => row), night: null };
    const first = divisionalSettingsFingerprint(["hellenastro"]);
    localStorage.setItem("horosa.astro.customTerms.v1", JSON.stringify(table));
    expect(divisionalSettingsFingerprint(["hellenastro"])).not.toEqual(first);
    await computeDivisionalMount(source, { ...source.params, termsVariant: 4 }, "hellenastro", { invoke, calculate });
    expect(invoke).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ termsVariant: 4, customTermsDay: table.day }) }));
  });

  it("农历回包也必须来自同一个出生时间、地点与黄道设置", async () => {
    for (const mutate of [
      (v: any) => { v.result.params.birth = "2000-01-01 12:35:00"; },
      (v: any) => { v.result.params.zone = "+09:00"; },
      (v: any) => { v.result.params.lat = "27n04"; },
      (v: any) => { v.result.params.zodiacal = "Sidereal"; },
      (v: any) => { delete v.result.chart.nongli.birth; },
    ]) {
      const { source, invoke, calculate } = setup(cases[0]), natal = await calculate();
      mutate(natal);
      calculate.mockResolvedValue(natal);
      await expect(computeDivisionalMount(source, source.params, "dwadasamsa", { invoke, calculate })).rejects.toThrow();
    }
  });

  it("使用来源对应的宫制与黄道，兼容已存后端古典参数别名", async () => {
    const { source, invoke, calculate } = setup(cases[0]);
    const params = { ...source.params, hsys: 3, zodiacal: 1, siderealAyanamsa: "lahiri", starOrb: 1.5 };
    const result = await invoke(), natal = await calculate();
    Object.assign(result.chart.params, { hsys: 3, zodiacal: "Sidereal", siderealAyanamsa: "lahiri" });
    Object.assign(natal.result.params, { hsys: 3, zodiacal: "Sidereal", siderealAyanamsa: "lahiri" });
    invoke.mockResolvedValue(result);
    calculate.mockResolvedValue(natal);
    await computeDivisionalMount(source, params, "hellenastro", { invoke, calculate });
    expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({
      params: expect.objectContaining({ hsys: 3, zodiacal: 1, siderealAyanamsa: "lahiri", starOrb: 1.5 }),
    }));
  });

  it("十进制坐标按参考端的度分口径转换，不因超过半分而提前进位", async () => {
    const { source, invoke, calculate } = setup(cases[0]);
    const params = { ...source.params, lat: 39.91, lon: 116.41 };
    const result = await invoke(), natal = await calculate();
    Object.assign(result.chart.params, { lat: "39n54", lon: "116e24" });
    Object.assign(natal.result.params, { lat: "39n54", lon: "116e24" });
    invoke.mockResolvedValue(result);
    calculate.mockResolvedValue(natal);
    await expect(computeDivisionalMount(source, params, "hellenastro", { invoke, calculate })).resolves.toContain("经度：116e24， 纬度：39n54");
    expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ lat: "39n54", lon: "116e24" }) }));
  });

  it("整分十进制坐标沿用档案原值，采用参考行星时默认口径", async () => {
    const { source, invoke, calculate } = setup(cases[0]);
    const params = { ...source.params, lat: 30, lon: 120 }, archived = { ...source, params };
    Object.assign((await invoke()).chart.params, { lat: "30n00", lon: "120e00" });
    const natal = await calculate();
    Object.assign(natal.result.params, { lat: "30n00", lon: "120e00" });
    calculate.mockResolvedValue(natal);
    await expect(computeDivisionalMount(archived, params, "hellenastro", { invoke, calculate })).resolves.toContain("经度：120， 纬度：30");
    expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({
      params: expect.objectContaining({ lat: "30n00", lon: "120e00", doubingSu28: 0 }),
    }));
  });

  it.each(["hellenastro", "dwadasamsa"] as const)("%s 按档案中的明确十进制经纬值计算", async key => {
    const { source, invoke, calculate } = setup(cases.find(item => item.method === (key === "hellenastro" ? "chart13" : "chart12")));
    const coordinates = { lat: "39.913777", lon: "116.413311" };
    const archived = { ...source, params: { ...source.params, ...coordinates } };
    const params = { ...source.params, lat: Number(coordinates.lat), lon: Number(coordinates.lon) };
    Object.assign((await invoke()).chart.params, coordinates);
    const natal = await calculate();
    Object.assign(natal.result.params, coordinates);
    calculate.mockResolvedValue(natal);
    await expect(computeDivisionalMount(archived, params, key, { invoke, calculate })).resolves.toContain("经度：116.413311， 纬度：39.913777");
    expect(invoke.mock.calls.at(-1)![1].params).toMatchObject(coordinates);
    expect(calculate.mock.calls.at(-1)![0]).toMatchObject({ params: coordinates, preserveCoordinates: true });
  });

  it("公元前年份兼容正数加 ad=-1，与回包的负号年份一致", async () => {
    const { source, invoke, calculate } = setup(cases[0]);
    const params = { ...source.params, date: "0300/04/09", time: "12:34:56", ad: -1 };
    const result = await invoke(), natal = await calculate();
    result.chart.params.birth = "-0300-04-09 12:34:56"; result.chart.params.ad = -1;
    natal.result.params.birth = "-0300-04-09 12:34:00"; natal.result.params.ad = -1;
    natal.result.chart.nongli.birth = "-0300-04-09 12:28:00";
    invoke.mockResolvedValue(result);
    calculate.mockResolvedValue(natal);
    await expect(computeDivisionalMount(source, params, "dwadasamsa", { invoke, calculate })).resolves.toContain("[宫位宫头]");
  });

  it("缺省日界从全局取值；全局快照配置变化会改变缓存指纹", async () => {
    const { source, invoke, calculate } = setup(cases[0]);
    delete source.params.after23NewDay; delete source.params.lateZiHourUseNextDay;
    const first = divisionalSettingsFingerprint(["hellenastro"]);
    localStorage.setItem("globalSetup", JSON.stringify({ dayBoundary: "after24", lateZiHourMode: "today", showOnlyRulExaltReception: 1 }));
    localStorage.setItem("horosa.lifespan.method", "dorotheus");
    expect(divisionalSettingsFingerprint(["hellenastro"])).not.toEqual(first);
    expect(divisionalSettingsFingerprint(["natal"])).toBeNull();
    await computeDivisionalMount(source, source.params, "hellenastro", { invoke, calculate });
    expect(invoke).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ after23NewDay: 0, lateZiHourUseNextDay: 0 }) }));
  });

  it("取消后不发请求，计算中取消后不返回迟到结果", async () => {
    const { source, invoke, calculate } = setup(cases[0]);
    const stopped = new AbortController(); stopped.abort();
    await expect(computeDivisionalMount(source, source.params, "hellenastro", { invoke, calculate, signal: stopped.signal })).rejects.toThrow("取消");
    expect(invoke).not.toHaveBeenCalled(); expect(calculate).not.toHaveBeenCalled();
    const pending = new AbortController();
    const task = computeDivisionalMount(source, source.params, "hellenastro", { invoke, calculate, signal: pending.signal });
    pending.abort();
    await expect(task).rejects.toThrow("取消");
  });
});

describe("双盘关系自动挂载", () => {
  const cases: any[] = readJson("tests/fixtures/ai-relative-mount-v313-oracle.json").cases;
  const byId = (id: string) => cases.find(item => item.id === id);
  const stripHeader = (text: string) => text.slice(text.indexOf("\n[") + 1);
  const setup = (sidereal = false) => {
    const suffix = sidereal ? "sidereal" : "default";
    const comp = byId(`compare-${suffix}`), composite = byId("composite-default"), influence = byId(`influence-${suffix}`), score = byId(`score-${suffix}`);
    const { inner, outer, relative: _relative, ...settings } = comp.params;
    const combined = sidereal ? null : composite;
    const a = { ...inner, ...settings, name: "合成甲" }, b = { ...outer, name: "合成乙", hsys: 24, zodiacal: 0 };
    const native = vi.fn(async (method: string) => structuredClone(method === "relative_compare" ? comp.snapshot.result : score.snapshot.result));
    const pc = vi.fn(async (operation: string, params: any) => operation === "astro.relative.chart"
      ? structuredClone(params.date === inner.date ? comp.snapshot.result.inner : comp.snapshot.result.outer)
      : structuredClone(params.relative === 1 ? combined!.snapshot.result : influence.snapshot.result));
    const ashtakoota = vi.fn(async (_params: any) => ({ ResultCode: 0, Result: structuredClone(ashtakootaScores.cases[0]!.expected) }));
    return { a, b, native, pc, ashtakoota, comp, composite, influence, score };
  };

  it("合盘保留五项独立关系事实，合并时只写一次起盘信息", async () => {
    const { a, b, native, pc, ashtakoota, comp, composite, influence, score } = setup();
    const result = await computeRelativeMount(a, b, "relative", { native, pc, ashtakoota });
    expect(result.missing).toEqual([]);
    expect(result.sections.map(s => [s.name, s.status])).toEqual([["比较盘", "ready"], ["组合盘", "ready"], ["影响盘", "ready"], ["关系量化", "ready"], ["八重合", "ready"]]);
    expect(result.sections.slice(0, 4).map(s => s.content)).toEqual([comp, composite, influence, score].map(item => item.expected));
    const mounted = result.sections.map(s => s.contextContent ?? s.content);
    expect(mounted.slice(0, 4)).toEqual([comp.expected, ...[composite, influence, score].map(item => stripHeader(item.expected))]);
    expect(mounted[4]).toMatch(/^\[八重合\]\n合计 25\.5 \/ 36/);
    expect(result.content).toBe(mounted.join("\n\n"));
    expect(ashtakoota).toHaveBeenCalledWith({ inner: comp.params.inner, outer: comp.params.outer, siderealAyanamsa: "", maleSide: "inner" });
    expect(native.mock.calls.map(call => call[0]).sort()).toEqual(["relative_compare", "relative_score_auto"]);
    expect(pc.mock.calls.map(call => call[1].relative).filter(v => v !== undefined).sort()).toEqual([1, 2]);
    expect(pc.mock.calls.filter(call => call[0] === "astro.relative.chart")).toHaveLength(2);
  });

  it("按参考工具口径保留原始经纬度写法，含嵌套盘面信息", async () => {
    const { a, b, native, pc, ashtakoota } = setup();
    const result = await computeRelativeMount({ ...a, lon: "119e19", lat: "26n04" }, b, "relative", { native, pc, ashtakoota, referenceCoordinates: true, serial: true });
    expect(result.sections[0].status).toBe("ready");
    expect(result.sections[0].content).toContain("星盘A经纬度：119e19 26n04");
    expect(result.sections[0].content).toContain("经度：119e19， 纬度：26n04");
  });

  it("自动挂载的比较盘、组成盘和关系量化使用同一容许度设置", async () => {
    const { a, b, native, pc, ashtakoota } = setup();
    const options = { orbs: { Venus: 7 }, orbScale: 0.5 };
    await computeRelativeMount({ ...a, ...options }, b, "relative", { native, pc, ashtakoota });
    expect(native).toHaveBeenCalledWith("relative_compare", expect.objectContaining(options));
    expect(native).toHaveBeenCalledWith("relative_score_auto", expect.objectContaining(options));
    for (const [, params] of pc.mock.calls) expect(params).toMatchObject(options);
  });

  it("比较盘按 A 的恒星黄道与古典口径计算两盘，保留两方完整正文", async () => {
    const { a, b, native, pc, comp } = setup(true);
    const result = await computeRelativeMount(a, b, "synastry", { native, pc });
    expect(result.content).toBe(comp.expected);
    expect(result.content).toContain("[比较盘-星盘A]");
    expect(result.content).toContain("[比较盘-星盘B]");
    expect(native).toHaveBeenCalledWith("relative_compare", expect.objectContaining({ hsys: 3, zodiacal: 1, siderealAyanamsa: "lahiri", termsVariant: 1, triplicity: "Ptolemaic", westNodeType: "true" }));
    expect(pc.mock.calls.filter(call => call[0] === "astro.relative.chart").map(call => call[1].hsys)).toEqual([3, 3]);
  });

  it("组合盘独立键只请求组合结果", async () => {
    const { a, b, native, pc, ashtakoota, composite } = setup();
    expect((await computeRelativeMount(a, b, "composite", { native, pc, ashtakoota })).content).toBe(composite.expected);
    expect(native).not.toHaveBeenCalled(); expect(ashtakoota).not.toHaveBeenCalled(); expect(pc).toHaveBeenCalledOnce();
  });

  it("赤纬反平行键乱序时按参考端星体顺序生成相同正文", async () => {
    const { a, b, native, pc, comp } = setup();
    const unordered = vi.fn(async (operation: string, params: any) => {
      const result = await pc(operation, params);
      if (operation === "astro.relative.chart") result.declParallel.contraParallel = Object.fromEntries(Object.entries(result.declParallel.contraParallel).reverse());
      return result;
    });
    expect((await computeRelativeMount(a, b, "synastry", { native, pc: unordered })).content).toBe(comp.expected);
  });

  it("单项失败如实标明缺项，其他真实盘面仍可使用", async () => {
    const { a, b, native, pc, ashtakoota } = setup();
    const partial = vi.fn(async (operation: string, params: any) => {
      if (operation === "astro.relative" && params.relative === 2) throw Error("影响盘服务故障");
      return pc(operation, params);
    });
    const result = await computeRelativeMount(a, b, "relative", { native, pc: partial, ashtakoota });
    expect(result.missing).toEqual(["影响盘"]);
    expect(result.sections.map(s => [s.name, s.status])).toEqual([["比较盘", "ready"], ["组合盘", "ready"], ["影响盘", "missing"], ["关系量化", "ready"], ["八重合", "ready"]]);
    expect(result.sections[2]?.content).toContain("影响盘服务故障");
    expect(result.content).toContain("[未提供] 影响盘：影响盘服务故障");
    expect(result.content).toContain("[关系量化]");
    expect(result.content).not.toContain("[影响图盘-星盘A]");
  });

  it("八重合按两盘性别确定男方，拒绝返回错误男方的评分", async () => {
    const { a, b, native, pc, ashtakoota } = setup();
    const birthA = { ...a, gender: "female" }, birthB = { ...b, gender: "male" };
    ashtakoota.mockResolvedValueOnce({ ResultCode: 0, Result: ashtakootaScores.cases[1]!.expected });
    const valid = await computeRelativeMount(birthA, birthB, "relative", { native, pc, ashtakoota });
    expect(ashtakoota).toHaveBeenLastCalledWith(expect.objectContaining({ maleSide: "outer" }));
    expect(valid.sections.at(-1)?.content).toContain("男方:星盘 B");
    const invalid = await computeRelativeMount(birthA, birthB, "relative", { native, pc, ashtakoota });
    expect(invalid.missing).toEqual(["八重合"]);
    expect(invalid.content).not.toContain("[八重合]");
    expect(invalid.content).toContain("[关系量化]");
  });

  it("损坏或不属于当前对象的盘面不能作为比较盘正文", async () => {
    const { a, b, native, pc } = setup();
    for (const mutate of [
      (chart: any) => { chart.params.birth = "2001-01-01 12:34:56"; },
      (chart: any) => { chart.params.hsys = 9; },
      (chart: any) => { chart.chart.houses.pop(); },
      (chart: any) => { chart.chart.objects.find((row: any) => row.id === "Sun").lon += 5; },
    ]) {
      const bad = vi.fn(async (operation: string, params: any) => {
        const result = await pc(operation, params);
        if (operation === "astro.relative.chart" && params.date === a.date) mutate(result);
        return result;
      });
      await expect(computeRelativeMount(a, b, "synastry", { native, pc: bad })).rejects.toThrow();
    }
  });

  it("无效出生资料和取消不会返回已过时结果", async () => {
    const { a, b, native, pc } = setup();
    await expect(computeRelativeMount({ ...a, date: "1900-02-29" }, b, "relative", { native, pc })).rejects.toThrow();
    expect(native).not.toHaveBeenCalled(); expect(pc).not.toHaveBeenCalled();
    const stop = new AbortController(); stop.abort();
    await expect(computeRelativeMount(a, b, "relative", { native, pc, signal: stop.signal })).rejects.toThrow("取消");
  });
});

describe("重置盘当前命盘自动挂载", () => {
  const oracle = readGzipJson("tests/fixtures/ai-relocation-mount-v314-oracle.json.gz");
  const setup = (item: any) => ({
    natal: { params: { ...item.params }, result: structuredClone(item.natal) },
    raw: { ...item.params, ...item.target },
    invoke: vi.fn(async (_endpoint: string, _request: { method: string; params: Record<string, any> }) => structuredClone(item.result)),
  });
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

  it.each(oracle.cases as Array<Record<string, any>>)("$id 的真实参考回包产生完整参考正文", async item => {
    const { natal, raw, invoke } = setup(item);
    expect(await computeRelocationMount(natal, raw, { invoke })).toBe(v315DerivedSnapshotExpected(item.expectedBase));
    expect(invoke).toHaveBeenCalledOnce();
    expect(invoke.mock.calls[0]![1]).toMatchObject({
      method: "relocation",
      params: { date: item.params.date, time: item.params.time, zone: item.params.zone, lat: item.params.lat, lon: item.params.lon, relocLat: item.target.relocLat, relocLon: item.target.relocLon },
    });
    expect(invoke.mock.calls[0]![1].params).not.toHaveProperty("relocZone");
  });

  it("原生回包的赤纬和星座解读映射顺序不影响参考正文顺序", async () => {
    const item = oracle.cases[0], { natal, raw } = setup(item);
    const result: any = structuredClone(item.result);
    result.chart.declParallel.contraParallel = Object.fromEntries(Object.entries(result.chart.declParallel.contraParallel).reverse());
    natal.result.predict.PlanetSign = Object.fromEntries(Object.entries(natal.result.predict.PlanetSign).reverse());
    expect(await computeRelocationMount(natal, raw, { invoke: vi.fn(async () => result) })).toBe(v315DerivedSnapshotExpected(item.expectedBase));
  });

  it("显示坐标仅在与已验证出生地一致时采用原始方向格式", async () => {
    const item = oracle.cases[0], { natal, raw, invoke } = setup(item);
    natal.params = { ...natal.params, lat: 30, lon: 120 };
    natal.result.params = { ...natal.result.params, lat: 30, lon: 120 };
    const numeric = { ...raw, lat: 30, lon: 120 };
    expect(await computeRelocationMount(natal, numeric, { invoke, displayCoordinates: { lat: "30n00", lon: "120e00" } })).toBe(v315DerivedSnapshotExpected(item.expectedBase));
    expect(invoke.mock.calls[0]![1].params).toMatchObject({ lat: 30, lon: 120 });
    const wrong = await computeRelocationMount(natal, numeric, { invoke, displayCoordinates: { lat: "31n00", lon: "121e00" } });
    expect(wrong).toContain("经度：120， 纬度：30");
    expect(wrong).not.toContain("经度：121e00， 纬度：31n00");
  });

  it("非整分目标坐标同时保留输入值及真实参与计算的度分", async () => {
    const { natal, raw, invoke } = setup(oracle.cases[0]);
    const snapshot = await computeRelocationMount(natal, { ...raw, relocLat: "51.5074123", relocLon: "-0.1278456" }, { invoke });
    expect(invoke.mock.calls[0]![1].params).toMatchObject({ relocLat: "51n30", relocLon: "0w07" });
    expect(snapshot).toContain("运算坐标（输入 → 度分）：纬 51.5074123 → 51n30 / 经 -0.1278456 → 0w07");
  });

  it("未明确提供完整有效目标经纬度时不把出生地当成重置地点", async () => {
    for (const change of [{ relocLat: undefined }, { relocLon: undefined }, { relocLat: "" }, { relocLon: null }, { relocLat: "91n00" }, { relocLon: "181e00" }, { relocLat: "30e00" }]) {
      const { natal, raw, invoke } = setup(oracle.cases[0]);
      await expect(computeRelocationMount(natal, { ...raw, ...change }, { invoke })).rejects.toThrow(/目标|地点|经纬/);
      expect(invoke).not.toHaveBeenCalled();
    }
  });

  it("目标时区无效时拒绝，数值零点与显式出生地均可作为目标", async () => {
    const { natal, raw, invoke } = setup(oracle.cases[0]);
    await expect(computeRelocationMount(natal, { ...raw, relocZone: "+15:00" }, { invoke })).rejects.toThrow(/时区/);
    expect(invoke).not.toHaveBeenCalled();
    const zero = setup(oracle.cases[2]);
    await computeRelocationMount(zero.natal, { ...zero.raw, relocLat: 0, relocLon: 0 }, { invoke: zero.invoke });
    expect(zero.invoke.mock.calls[0]![1].params).toMatchObject({ relocLat: "0n00", relocLon: "0e00" });
    const same = setup(oracle.cases[0]);
    await expect(computeRelocationMount(same.natal, { ...same.raw, relocLat: same.raw.lat, relocLon: same.raw.lon }, { invoke: same.invoke })).rejects.toThrow(/重置|来源/);
    expect(same.invoke.mock.calls[0]![1].params).toMatchObject({ relocLat: "30n00", relocLon: "120e00" });
  });

  it("本命时间、地点、时区、分宫制、黄道或本命数据缺失时拒绝计算", async () => {
    for (const change of [{ birth: "1989-01-01 12:04:00" }, { lat: "31n00" }, { lon: "121e00" }, { zone: "+09:00" }, { hsys: 3 }, { zodiacal: "Sidereal" }, { lat: undefined }, { zone: undefined }, { hsys: undefined }, { zodiacal: undefined }]) {
      const { natal, raw, invoke } = setup(oracle.cases[0]);
      natal.result.params = { ...natal.result.params, ...change };
      await expect(computeRelocationMount(natal, raw, { invoke })).rejects.toThrow(/本命|来源/);
      expect(invoke).not.toHaveBeenCalled();
    }
  });

  it("本命界系或其他计算设置变化时要求先重排本命盘", async () => {
    for (const change of [{ termsVariant: 1 }, { strongRecption: 1 }, { topocentricMoon: true }]) {
      const { natal, raw, invoke } = setup(oracle.cases[0]);
      if ("topocentricMoon" in change) natal.params.topocentricMoon = false;
      await expect(computeRelocationMount(natal, { ...raw, ...change }, { invoke })).rejects.toThrow(/本命|来源/);
      expect(invoke).not.toHaveBeenCalled();
    }
  });

  it("重置回包来源、目标、出生瞬间或星体宫位损坏时拒绝生成正文", async () => {
    const item = oracle.cases[0];
    const changes = [
      { ...item.result, natalLat: "31n00" },
      { ...item.result, relocLon: "1w07" },
      { ...item.result, chart: { ...item.result.chart, params: { ...item.result.chart.params, birth: "1991-01-01 12:04:00" } } },
      { ...item.result, chart: { ...item.result.chart, params: { ...item.result.chart.params, zone: "+00:00" } } },
      { ...item.result, chart: { ...item.result.chart, params: { ...item.result.chart.params, lat: "30n00" } } },
      { ...item.result, chart: { ...item.result.chart, params: { ...item.result.chart.params, termsVariant: 1 } } },
      { ...item.result, chart: { ...item.result.chart, chart: { ...item.result.chart.chart, objects: item.result.chart.chart.objects.filter((o: any) => o.id !== "Sun") } } },
      { ...item.result, chart: { ...item.result.chart, chart: { ...item.result.chart.chart, houses: item.result.chart.chart.houses.slice(1) } } },
    ];
    for (const response of changes) {
      const { natal, raw } = setup(item);
      await expect(computeRelocationMount(natal, raw, { invoke: vi.fn(async () => response) })).rejects.toThrow(/重置|来源/);
    }
  });

  it("恒星黄道重置回包的岁差制与本命来源不同时拒绝", async () => {
    const item = oracle.cases[1], { natal, raw } = setup(item);
    const result = structuredClone(item.result);
    result.chart.chart.siderealAyanamsa = "fagan";
    await expect(computeRelocationMount(natal, raw, { invoke: vi.fn(async () => result) })).rejects.toThrow(/重置|来源/);
  });

  it("中断不返回结果，目标设置变化使指纹失效", async () => {
    const { natal, raw, invoke } = setup(oracle.cases[0]);
    const controller = new AbortController(); controller.abort();
    await expect(computeRelocationMount(natal, raw, { invoke, signal: controller.signal })).rejects.toThrow(/取消/);
    expect(invoke).not.toHaveBeenCalled();
    const source: any = { ...natal, settings: { relocation: { ...oracle.cases[0].target } } };
    const original = relocationMountSettingsFingerprint(source, ["relocation"]);
    source.settings.relocation.relocLon = "151e12";
    expect(relocationMountSettingsFingerprint(source, ["relocation"])).not.toBe(original);
    source.settings.relocation.relocZone = "+10:00";
    expect(relocationMountSettingsFingerprint(source, ["relocation"])).not.toBe(original);
    expect(relocationMountSettingsFingerprint(source, ["bazi"])).toBeNull();
  });
});

describe("调波盘和龙盘独立挂载", () => {
  const cases: any[] = readJson("tests/fixtures/ai-transformed-mount-v313-oracle.json").cases;
  const setup = (item: any) => {
    const source = { params: { ...item.params }, settings: {} };
    const result = structuredClone(item.result);
    result.chart.params.siderealAyanamsa = item.params.siderealAyanamsa || "";
    if (item.params.westNodeType) result.chart.params.westNodeType = item.params.westNodeType;
    return { source, invoke: vi.fn(async (_endpoint?: string, _payload?: any): Promise<any> => result) };
  };

  it.each(cases)("$id 使用同源真实派生盘与专属表", async item => {
    const { source, invoke } = setup(item);
    expect(await computeTransformedMount(source, source.params, item.method, { invoke })).toBe(v315DerivedSnapshotExpected(item.expected));
    expect(invoke).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({
      method: item.method, params: expect.objectContaining(item.method === "harmonic" ? { harmonic: item.params.harmonic, orb: 2 } : { draconicHouses: item.params.draconicHouses, orb: 2 }),
    }));
  });

  it("没有显式阶数时使用参考页 H9", async () => {
    const { source, invoke } = setup(cases[0]); delete source.params.harmonic;
    await expect(computeTransformedMount(source, source.params, "harmonic", { invoke })).resolves.toContain("调波数：H9");
    expect(invoke).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ harmonic: 9 }) }));
  });

  it.each([0, -1, 361, 1.5, "", "2.5", "1e2", "abc", true, false, NaN])("无效调波阶数 %s 不能发出或显示结果", async value => {
    const { source, invoke } = setup(cases[0]);
    await expect(computeTransformedMount(source, { ...source.params, harmonic: value }, "harmonic", { invoke })).rejects.toThrow();
    expect(invoke).not.toHaveBeenCalled();
  });

  it("秒级经纬与已归一化的同源坐标一致时保留秒精度", async () => {
    const item = cases.find(c => c.id === "h1"), { source, invoke } = setup(item);
    const params = { ...source.params, date: "1987-03-15", lat: 39 + 54 / 60 + 21 / 3600, lon: 116 + 24 / 60 + 18 / 3600 };
    await expect(computeTransformedMount(source, params, "harmonic", { invoke })).resolves.toBe(v315DerivedSnapshotExpected(item.expected));
    expect(invoke).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ lat: "39n54:21", lon: "116e24:18" }) }));
    await expect(computeTransformedMount(source, { ...params, lat: 39 }, "harmonic", { invoke })).rejects.toThrow("不一致");
  });

  it.each(["harmonic", "draconic"] as const)("%s 保留与实际计算坐标相等的十进制档案值", async method => {
    const { source, invoke } = setup(cases.find(item => item.method === method));
    const params = { ...source.params, lat: 30, lon: 120 }, archived = { ...source, params };
    Object.assign((await invoke()).chart.params, { lat: "30n00", lon: "120e00" });
    await expect(computeTransformedMount(archived, params, method, { invoke })).resolves.toContain("经度：120， 纬度：30");
    expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ lat: "30n00", lon: "120e00" }) }));
  });

  it.each(["harmonic", "draconic"] as const)("%s 按档案中的明确十进制经纬值计算", async method => {
    const { source, invoke } = setup(cases.find(item => item.method === method));
    const coordinates = { lat: "39.913777", lon: "116.413311" };
    const archived = { ...source, params: { ...source.params, ...coordinates } };
    const params = { ...source.params, lat: Number(coordinates.lat), lon: Number(coordinates.lon) };
    Object.assign((await invoke()).chart.params, coordinates);
    await expect(computeTransformedMount(archived, params, method, { invoke })).resolves.toContain("经度：116.413311， 纬度：39.913777");
    expect(invoke.mock.calls.at(-1)![1].params).toMatchObject(coordinates);
  });

  it("龙盘显式口径非法时拒绝，不回落整宫", async () => {
    const { source, invoke } = setup(cases.find(c => c.id === "dragon-whole-mean"));
    await expect(computeTransformedMount(source, { ...source.params, draconicHouses: "other" }, "draconic", { invoke })).rejects.toThrow();
    expect(invoke).not.toHaveBeenCalled();
  });

  it("未存入命盘的龙盘口径跟随当前页面设置，改变设置必须变更缓存指纹", async () => {
    const { source, invoke } = setup(cases.find(c => c.id === "dragon-shift-true"));
    delete source.params.draconicHouses;
    const first = transformedMountSettingsFingerprint(["draconic"]);
    saveDraconicHouseMode("shift");
    expect(transformedMountSettingsFingerprint(["draconic"])).not.toEqual(first);
    expect(transformedMountSettingsFingerprint(["natal"])).toBeNull();
    const content = await computeTransformedMount(source, source.params, "draconic", { invoke });
    expect(content).toContain("宫位口径：本命宫头平移(保留分宫制)");
    expect(invoke).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ draconicHouses: "shift" }) }));
  });

  it("拒绝缺字段、来源不符或并未按所选算法计算的盘", async () => {
    const item = cases.find(c => c.id === "default-h9");
    for (const mutate of [
      (r: any) => { r.chart.params.birth = "2000-01-02 12:34:56"; },
      (r: any) => { r.chart.params.lon = "120e00"; },
      (r: any) => { delete r.chart.params.zodiacal; },
      (r: any) => { r.chart.chart.houses.pop(); },
      (r: any) => { r.chart.chart.houses[0].lon = null; },
      (r: any) => { delete r.chart.chart.isDiurnal; },
      (r: any) => { r.positions = r.positions.filter((p: any) => p.id !== "Neptune"); },
      (r: any) => { r.positions[0].natalLon = null; },
      (r: any) => { r.positions[0].lon += 1; r.chart.chart.objects.find((p: any) => p.id === r.positions[0].id).lon += 1; },
      (r: any) => { r.harmonic = 10; },
      (r: any) => { delete r.conjunctions; },
      (r: any) => { delete r.chart.aspects.normalAsp; },
      (r: any) => { delete r.chart.receptions.normal; },
    ]) {
      const { source, invoke } = setup(item), result = await invoke();
      mutate(result);
      invoke.mockResolvedValue(result);
      expect(await computeTransformedMount(source, source.params, "harmonic", { invoke }).then(() => false, () => true)).toBe(true);
    }
  });

  it("龙盘必须有真实北交点，且结果与宫位口径一致", async () => {
    const item = cases.find(c => c.id === "dragon-shift-true");
    for (const mutate of [
      (r: any) => { r.nodeLon = null; },
      (r: any) => { r.chart.chart.objects.find((p: any) => p.id === "North Node").lon = 1; },
      (r: any) => { r.chart.params.draconicHouses = "whole"; },
      (r: any) => { r.chart.params.westNodeType = "mean"; },
    ]) {
      const { source, invoke } = setup(item), result = await invoke();
      mutate(result);
      invoke.mockResolvedValue(result);
      expect(await computeTransformedMount(source, source.params, "draconic", { invoke }).then(() => false, () => true)).toBe(true);
    }
  });

  it("取消后不发请求或返回迟到结果", async () => {
    const { source, invoke } = setup(cases[0]);
    const stopped = new AbortController(); stopped.abort();
    await expect(computeTransformedMount(source, source.params, "harmonic", { invoke, signal: stopped.signal })).rejects.toThrow("取消");
    expect(invoke).not.toHaveBeenCalled();
    const pending = new AbortController();
    const task = computeTransformedMount(source, source.params, "harmonic", { invoke, signal: pending.signal });
    pending.abort();
    await expect(task).rejects.toThrow("取消");
  });
});
