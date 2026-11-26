import { describe, it, expect } from "vitest";
import {
  computeSixHouseFrames,
  deriveObliquityFromAnchors,
  equalHouseFramework,
  meridianHouseCusps,
  planetHouse,
  vertexOf,
} from "../src/platform/auxiliary/sixHouses";

/**
 * 金标来源（原版 Windows astropy 实算，2000/1/1 12:00:00 +08:00，lat=39，lon=116）：
 *   astrostudy/germany/houseframes.py::compute_house_frames
 *   swisseph.houses_ex(jd, 39, 116, b'X')
 * 下面 12 个 cusps 为原版输出逐位值；placements 亦为原版同盘输出。
 */
const GOLDEN_MERIDIAN_CUSPS = [
  6.67486782524134,
  38.50643540604605,
  67.90133619375376,
  95.62626709832205,
  123.8120978770412,
  154.25013463549578,
  186.67486782524134,
  218.50643540604605,
  247.90133619375376,
  275.62626709832205,
  303.8120978770412,
  334.2501346354958,
];

const GOLDEN = {
  eastPoint: 6.67486782524134,
  mc: 275.62626709832205,
  asc: 10.25388136366061,
  vertex: 184.35011249614274,
  sun: 280.02911295600705,
  moon: 219.30803516721312,
  node: 125.05829715315349,
};

const REAL_CHART = {
  kind: "astrology",
  name: "六宫框金标",
  params: {
    date: "2000/1/1",
    time: "12:00:00",
    zone: "+08:00",
    lat: 39,
    lon: 116,
  },
  result: {
    params: { lat: 39, lon: 116, hsys: 0 },
    chart: {
      date: {
        date: { jdn: 2451545 },
        time: { value: 12 },
        utcoffset: { value: 8 },
        jd: 2451544.666666667,
      },
      geo: { lat: 39, lon: 116 },
      houses: [],
      objects: [
        { id: "Sun", lon: GOLDEN.sun, sign: "Capricorn", signlon: 10.029112956007053 },
        { id: "Moon", lon: GOLDEN.moon, sign: "Scorpio", signlon: 9.308035167213122 },
        { id: "North Node", lon: GOLDEN.node },
        { id: "Asc", lon: GOLDEN.asc, ra: GOLDEN.eastPoint, decl: 39 },
        { id: "MC", lon: GOLDEN.mc, ra: 276.12852311452855 },
      ],
    },
  },
};

describe("六宫框 · 原版 houseframes.py 金标", () => {
  it("子午局 = 原版 houses_ex('X') 赤道分宫（东点 1 宫头 / MC 10 宫头，不等距）", () => {
    const result = computeSixHouseFrames(REAL_CHART);
    expect(result.available).toBe(true);
    expect(result.meta.eastPoint).toBeCloseTo(GOLDEN.eastPoint, 9);
    expect(result.meta.eastPointSource).toBe("asc-ra");
    expect(result.meta.mc).toBeCloseTo(GOLDEN.mc, 9);
    expect(result.meta.asc).toBeCloseTo(GOLDEN.asc, 9);
    expect(result.meta.vertex).toBeCloseTo(GOLDEN.vertex, 9);
    expect(result.meta.obliquitySource).toBe("anchors");

    const meridian = result.frames.meridian!;
    expect(meridian).toBeTruthy();
    expect(meridian.equal).toBe(false);
    expect(meridian.cusps).toHaveLength(12);
    meridian.cusps.forEach((cusp, index) => {
      expect(cusp).toBeCloseTo(GOLDEN_MERIDIAN_CUSPS[index], 9);
    });
    expect(meridian.firstCusp).toBeCloseTo(GOLDEN.eastPoint, 9);
    expect(meridian.tenthCusp).toBeCloseTo(GOLDEN.mc, 9);
    // 原版同盘落宫（只取本测试 fixture 中的点，落宫值与点数无关）。
    expect(meridian.placements.Sun).toBe(10);
    expect(meridian.placements.Moon).toBe(8);
    expect(meridian.placements.Asc).toBe(1);
    expect(meridian.placements.MC).toBe(10);
    expect(meridian.placements["North Node"]).toBe(5);
    expect(meridian.placements.AriesPoint).toBe(12);
    // 赤道分宫：对宫恒差 180°。
    meridian.cusps.forEach((cusp, index) => {
      expect(((meridian.cusps[(index + 6) % 12] - cusp + 360) % 360)).toBeCloseTo(180, 9);
    });
  });

  it("上升局 / 太阳局 / 月亮局 / 交点局 / 地球局 与原版锚点一致", () => {
    const result = computeSixHouseFrames(REAL_CHART);
    const frames = result.frames;

    expect(frames.ascendant!.firstCusp).toBeCloseTo(GOLDEN.asc, 9);
    expect(frames.ascendant!.equal).toBe(true);
    expect(frames.ascendant!.placements.Asc).toBe(1);
    expect(frames.ascendant!.placements.MC).toBe(9); // 原版金标
    expect(frames.ascendant!.cusps[0]).toBeCloseTo(GOLDEN.asc, 9);
    expect(frames.ascendant!.cusps[9]).toBeCloseTo(GOLDEN.asc + 270, 9);

    expect(frames.sun!.firstCusp).toBeCloseTo(GOLDEN.sun - 90, 9);
    expect(frames.sun!.placements.Sun).toBe(4); // 太阳局定义
    expect(frames.sun!.placements.Moon).toBe(1); // 原版金标
    expect(frames.sun!.placements.MC).toBe(3);
    expect(frames.sun!.placements.AriesPoint).toBe(6);

    expect(frames.moon!.firstCusp).toBeCloseTo(GOLDEN.moon + 90, 9);
    expect(frames.moon!.placements.Moon).toBe(10); // 月亮局定义
    expect(frames.moon!.placements.Sun).toBe(12);

    expect(frames.node!.firstCusp).toBeCloseTo(GOLDEN.node, 9);
    expect(frames.node!.placements["North Node"]).toBe(1);
    expect(frames.node!.placements.Sun).toBe(6);

    expect(frames.earth!.firstCusp).toBe(180);
    expect(frames.earth!.cusps).toEqual([180, 210, 240, 270, 300, 330, 0, 30, 60, 90, 120, 150]);
    expect(frames.earth!.placements.Sun).toBe(4);
    expect(frames.earth!.placements.MC).toBe(4);
    expect(frames.earth!.placements.AriesPoint).toBe(7);

    // 除子午局外五框严格等宫：相邻宫头恒 30°。
    for (const key of ["ascendant", "sun", "moon", "node", "earth"] as const) {
      const frame = frames[key]!;
      expect(frame.equal).toBe(true);
      frame.cusps.forEach((cusp, index) => {
        const next = frame.cusps[(index + 1) % 12];
        expect(((next - cusp + 360) % 360)).toBeCloseTo(30, 9);
      });
    }
  });

  it("子午局纯几何式与 swisseph 金标在 1e-9° 内一致（含锚点反解交角）", () => {
    const derived = meridianHouseCusps(GOLDEN.mc, GOLDEN.eastPoint, 2451544.666666667);
    expect(derived).not.toBeNull();
    expect(derived!.obliquitySource).toBe("anchors");
    derived!.cusps.forEach((cusp, index) => {
      expect(cusp).toBeCloseTo(GOLDEN_MERIDIAN_CUSPS[index], 9);
    });
    const eps = deriveObliquityFromAnchors(GOLDEN.mc, GOLDEN.eastPoint)!;
    expect(eps).toBeCloseTo(23.437678688018668, 9);
    // Vertex 与 swisseph ascmc[3] 同值。
    expect(vertexOf(derived!.ramc, 39, eps)).toBeCloseTo(GOLDEN.vertex, 9);
  });

  it("也接受裸 chart / {chart} 形状，并支持从 MC+JD 派生东点（容差 1e-3°）", () => {
    const bare = {
      ...REAL_CHART.result.chart,
      objects: REAL_CHART.result.chart.objects.map((object) =>
        object.id === "Asc" ? { id: "Asc", lon: object.lon } : object,
      ),
    };
    const result = computeSixHouseFrames({ chart: bare });
    expect(result.meta.eastPointSource).toBe("derived");
    expect(result.meta.eastPoint).toBeCloseTo(GOLDEN.eastPoint, 3);
    expect(result.frames.meridian!.cusps[0]).toBeCloseTo(GOLDEN.eastPoint, 3);
    expect(result.frames.meridian!.cusps[9]).toBeCloseTo(GOLDEN.mc, 9);
  });

  it("等宫 / 落宫纯函数与后端 _equal_cusps / _house_of 同口径（跨 0°）", () => {
    expect(equalHouseFramework(350)).toEqual([
      350, 20, 50, 80, 110, 140, 170, 200, 230, 260, 290, 320,
    ]);
    const cusps = equalHouseFramework(350);
    expect(planetHouse(5, cusps)).toBe(1);
    expect(planetHouse(355, cusps)).toBe(1);
    expect(planetHouse(25, cusps)).toBe(2);
    expect(planetHouse(349, cusps)).toBe(12);
  });
});

describe("六宫框 · fail-closed（缺真实输入绝不出示意框）", () => {
  it("无星盘 / 无真实黄经点 → 整盘未取数", () => {
    const none = computeSixHouseFrames(null);
    expect(none.available).toBe(false);
    expect(none.frames).toEqual({});
    expect(none.reason).toContain("缺少星盘结果");

    const empty = computeSixHouseFrames({ result: { chart: { objects: [] } } });
    expect(empty.available).toBe(false);
    expect(empty.frames).toEqual({});
    expect(empty.reason).toContain("缺少真实黄经");
  });

  it("缺 MC / 东点 → 子午局显式未取数，绝不回退上升等宫近似", () => {
    const result = computeSixHouseFrames({
      result: {
        chart: {
          objects: [
            { id: "Sun", lon: 280.02911295600705 },
            { id: "Moon", lon: 219.30803516721312 },
          ],
        },
      },
    });
    expect(result.available).toBe(true); // 太阳/月亮/地球局仍可实算
    expect(result.frames.meridian).toBeUndefined();
    expect(result.unavailable.meridian).toContain("缺少 MC 或东点");
    expect(result.frames.ascendant).toBeUndefined();
    expect(result.unavailable.ascendant).toContain("缺少 Asc");
    expect(result.frames.sun!.placements.Sun).toBe(4);
    expect(result.frames.moon!.placements.Moon).toBe(10);
    // 地球局是原版定义值（1 宫头恒 180°），不是示意盘。
    expect(result.frames.earth!.firstCusp).toBe(180);
  });

  it("缺太阳/月亮/北交 → 对应框显式未取数，不生成替代锚点", () => {
    const result = computeSixHouseFrames({
      chart: {
        objects: [
          { id: "Asc", lon: GOLDEN.asc, ra: GOLDEN.eastPoint },
          { id: "MC", lon: GOLDEN.mc },
          { id: "Mercury", lon: 270.1 },
        ],
      },
    });
    expect(result.frames.sun).toBeUndefined();
    expect(result.unavailable.sun).toContain("太阳");
    expect(result.frames.moon).toBeUndefined();
    expect(result.unavailable.moon).toContain("月亮");
    expect(result.frames.node).toBeUndefined();
    expect(result.unavailable.node).toContain("北交");
    expect(result.frames.meridian).toBeTruthy();
    expect(result.frames.ascendant).toBeTruthy();
    expect(result.frames.earth).toBeTruthy();
  });

  it("有 Asc/MC 但无东点、无 JD → 子午局未取数（不写死黄赤交角）", () => {
    const result = computeSixHouseFrames({
      chart: {
        objects: [
          { id: "Asc", lon: GOLDEN.asc }, // 无 ra（东点）
          { id: "MC", lon: GOLDEN.mc },
          { id: "Sun", lon: GOLDEN.sun },
          { id: "Moon", lon: GOLDEN.moon },
          { id: "North Node", lon: GOLDEN.node },
        ],
      },
    });
    expect(result.meta.eastPoint).toBeNull();
    expect(result.frames.meridian).toBeUndefined();
    expect(result.unavailable.meridian).toContain("缺少 MC 或东点");
    // 其他框仍按真实黄经实算。
    expect(result.frames.sun).toBeTruthy();
    expect(result.frames.earth).toBeTruthy();
  });
});
