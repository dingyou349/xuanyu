import { beforeEach, expect, it, vi } from "vitest";
import pcFixture from "../../pc-contract/fixtures/complete-natal.json";
import { calculateChartNative } from "../src/platform/tauriBridge";
import { computeBazi } from "../src/platform/offline/offlineBazi";
import { createTechniqueComputationCache, preparePairTechniqueResults, prepareSingleTechniqueResults } from "../src/ai/pairComputation";
import { pairComputationSignature } from "../src/ai/pairContext";
import { saveSuzhanAscRaMode } from "../src/platform/suzhan/ascRaMode";

vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative: vi.fn(), isTauri: vi.fn(), invokeRustBackend: vi.fn(), invokeUniversalBackendRpc: vi.fn(),
}));

const source = { id: "suzhan-a", name: "合成甲", kind: "astrology", result: {}, params: {
  date: "2000-01-01", time: "12:34:56", zone: "+08:00", latitude: 26.0764, longitude: 119.3152, gender: "male",
} };

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.removeItem("horosa.suzhan.settings.v1");
  vi.mocked(calculateChartNative).mockImplementation(async (request: any) => request.kind === "astrology"
    ? { result: structuredClone(pcFixture.result.primary.response.Result) } as any
    : { result: computeBazi(request.params) } as any);
});

it("无需先打开宿盘页即可用本命盘宿界生成上下文", async () => {
  const mounted = await preparePairTechniqueResults(source, null, ["suzhan"]);
  expect(mounted.self.suzhan?.status, mounted.self.suzhan?.content).toBe("ready");
  expect(mounted.self.suzhan?.content).toContain("[宿盘宫位与二十八宿星曜]");
  expect(mounted.self.suzhan?.content).toContain("戌—降娄—白羊座—第1宫");
  expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
    kind: "astrology", fullAstrology: true,
    params: expect.objectContaining({ date: "2000-01-01", time: "12:34:56", hsys: 1, doubingSu28: 0 }),
  }));
});

it("宿界取数失败时不得挂载空盘", async () => {
  vi.mocked(calculateChartNative).mockRejectedValue(new Error("星历不可用"));
  const mounted = await preparePairTechniqueResults(source, null, ["suzhan"]);
  expect(mounted.self.suzhan?.status).toBe("missing");
  expect(mounted.self.suzhan?.content).toContain("星历不可用");
});

it("宿占尊重当前盘的外盘和人事宫起法", async () => {
  const configured = { ...source, settings: { suzhan: { szchart: 0, houseStartMode: 1 } } };
  const mounted = await preparePairTechniqueResults(configured, null, ["suzhan"]);
  expect(mounted.self.suzhan?.status, mounted.self.suzhan?.content).toBe("ready");
  expect(mounted.self.suzhan?.content).toContain(
    "人事十二宫起盘：ASC起盘\n上升取法：改进(上升点真赤经,与行星、宫头同一坐标)\n",
  );
  expect(mounted.self.suzhan?.content).not.toContain("外盘：星座外盘");
});

it("经典档按东点起宫，已保存档位优先，页面档位变化使挂载缓存失效", async () => {
  vi.mocked(calculateChartNative).mockImplementation(async (request: any) => {
    if (request.kind !== "astrology") return { result: computeBazi(request.params) } as any;
    const result = structuredClone(pcFixture.result.primary.response.Result);
    const asc = result.chart.objects.find(item => item.id === "Asc") as { eastPointLon?: number };
    asc.eastPointLon = 65;
    return { result } as any;
  });
  const configured = { ...source, settings: { suzhan: { houseStartMode: 1 } } };
  const cache = createTechniqueComputationCache();
  const signature = pairComputationSignature(configured, null, ["suzhan"]);
  const improved = await prepareSingleTechniqueResults(configured, ["suzhan"], { cache });
  saveSuzhanAscRaMode("classic");
  expect(pairComputationSignature(configured, null, ["suzhan"])).not.toBe(signature);
  const classic = await prepareSingleTechniqueResults(configured, ["suzhan"], { cache });
  expect(classic.self.suzhan?.content).toContain("上升取法：经典(东点黄经,旧版口径)");
  expect(improved.self.suzhan?.content).toContain("戌—降娄—白羊座—第1宫");
  expect(classic.self.suzhan?.content).toContain("申—实沉—双子座—第1宫");
  const explicit = { ...source, settings: { suzhan: { houseStartMode: 1, ascRaMode: "improved" } } };
  const saved = await prepareSingleTechniqueResults(explicit, ["suzhan"], { cache });
  expect(saved.self.suzhan?.content).toBe(improved.self.suzhan?.content);
  expect(calculateChartNative).toHaveBeenCalledTimes(3);
});

it("宿占不能把另一张盘或缺少太阳的结果作为当前盘", async () => {
  const other = { ...source, params: { ...source.params, date: "2001-01-01" } };
  const wrongDate = await preparePairTechniqueResults(other, null, ["suzhan"]);
  expect(wrongDate.self.suzhan?.status).toBe("missing");

  const incomplete = structuredClone(pcFixture.result.primary.response.Result);
  incomplete.chart.objects = incomplete.chart.objects.filter((obj: any) => obj.id !== "Sun");
  vi.mocked(calculateChartNative).mockImplementation(async (request: any) => request.kind === "astrology"
    ? { result: incomplete } as any : { result: computeBazi(request.params) } as any);
  const missingSun = await preparePairTechniqueResults(source, null, ["suzhan"]);
  expect(missingSun.self.suzhan?.status).toBe("missing");
});
