import { beforeEach, describe, expect, it, vi } from "vitest";

const { calculateChartNative } = vi.hoisted(() => ({ calculateChartNative: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative }));
import { solveSiderealIngress } from "../src/platform/mundane/solunar.js";
import { solveVedicSolarIngress } from "../src/platform/mundane/vedicMundane.js";

const fields = { zone: "+08:00", lat: "30", lon: "120", gpsLat: 30, gpsLon: 120 };

describe("世俗入境求根到完整原生星盘", () => {
  beforeEach(() => {
    calculateChartNative.mockReset();
    calculateChartNative.mockImplementation(async (req: any) => {
      if (!req.fullAstrology) return { result: { kind: "summary" } };
      return { result: { chart: { objects: [{ id: "Sun", lon: req.params.siderealAyanamsa === "fagan_bradley" ? 270 : 90 }] } } };
    });
  });

  it("恒星和吠陀求根读取完整星盘及正确黄道、宫制", async () => {
    const sidereal = await solveSiderealIngress("capsolar", 2026, fields);
    expect(sidereal?.moment).toBe("2026-01-14 12:00:00");
    expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
      kind: "astrology", fullAstrology: true, chartDefaults: "derived",
      params: expect.objectContaining({ date: "2026/01/14", time: "12:00:00", hsys: 10, zodiacal: 1, siderealAyanamsa: "fagan_bradley", tradition: 0 }),
    }));
    const vedic = await solveVedicSolarIngress("ingress_90", 2026, fields);
    expect(vedic?.moment).toBe("2026-07-16 12:00:00");
    expect(calculateChartNative).toHaveBeenLastCalledWith(expect.objectContaining({
      fullAstrology: true, chartDefaults: "derived", params: expect.objectContaining({ hsys: 0, zodiacal: 1, siderealAyanamsa: "lahiri", tradition: 0 }),
    }));
  });
});
