import { beforeEach, expect, it, vi } from "vitest";
import { calculateChartNative } from "../src/platform/tauriBridge";
import { fetchSuzhanChart } from "../src/platform/suzhan/adapters";
import { sanitizeCalculateBody } from "../src/platform/calculateContractParams";
import { Su28 } from "../src/platform/suzhan/Su28Helper.js";

vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative: vi.fn(), isTauri: vi.fn(), invokeRustBackend: vi.fn(), invokeUniversalBackendRpc: vi.fn(),
}));

const birth = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", lat: "30n00", lon: "120e00" };
const options = { szchart: 0, szshape: 1, doubingSu28: 0, houseStartMode: 0, hsys: 1, zodiacal: 0 };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(calculateChartNative).mockImplementation(async (request: any) => request.kind === "astrology" ? {
    result: { chart: {
      objects: [{ id: "Mercury", house: "House10", su28: "斗" }],
      fixedStarSu28: Su28.map((name: string, i: number) => ({ name, ra: i * 360 / 28 })),
    }, aspects: {}, lots: [] },
  } as any : { result: { bazi: { nongli: {}, fourColumns: {} } } } as any);
});

it("宿盘使用实际本命盘的宫位和所选宿制", async () => {
  const result = await fetchSuzhanChart(birth, options);
  expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
    kind: "astrology", fullAstrology: true,
    params: expect.objectContaining({ ...birth, hsys: 1, zodiacal: 0, doubingSu28: 0 }),
  }));
  expect(result.boardChart.objects[0].house).toBe("House10");
  expect(result.su28Count).toBe(28);
});

it("郑氏宿制请求恒星黄道，并保留自定义岁差", async () => {
  await fetchSuzhanChart(birth, { ...options, doubingSu28: 4, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 24.5 });
  expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
    kind: "astrology", params: expect.objectContaining({ zodiacal: 1, doubingSu28: 4,
      siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 24.5 }),
  }));
});

it("盘内农历优先，独立四柱回退也遵循真太阳时与随盘日界", async () => {
  await fetchSuzhanChart(birth, { ...options, after23NewDay: "0", lateZiHourUseNextDay: true });
  expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
    kind: "astrology", params: expect.objectContaining({ after23NewDay: 0, lateZiHourUseNextDay: 1 }),
  }));
  expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
    kind: "bazi", params: expect.objectContaining({ timeAlg: 0, after23NewDay: false, lateZiHourUseNextDay: true }),
  }));
  const fallback = vi.mocked(calculateChartNative).mock.calls.find(([request]) => request.kind === "bazi")?.[0];
  const httpBody: any = sanitizeCalculateBody(fallback);
  expect(httpBody.params.options).toMatchObject({ timeAlg: 0, after23NewDay: false, lateZiHourUseNextDay: true });

  vi.mocked(calculateChartNative).mockClear();
  const chartNongli = { bazi: { time: { ganzi: "乙巳", branch: { cell: "巳" } } } };
  vi.mocked(calculateChartNative).mockResolvedValue({ result: { chart: {
    objects: [{ id: "Mercury", house: "House10", su28: "斗" }],
    fixedStarSu28: Su28.map((name: string, i: number) => ({ name, ra: i * 360 / 28 })),
    nongli: chartNongli,
  } } } as any);
  const result = await fetchSuzhanChart(birth, options);
  expect(result.nongli).toEqual(chartNongli);
  expect(result.boardChart.nongli).toEqual(chartNongli);
  // 该盘只带时柱，需尝试补齐盘心；无论回退成功与否，宫位仍采用原盘时支。
  expect(calculateChartNative).toHaveBeenCalledTimes(2);
  expect(result.drawingNongli).toBeNull();
});
