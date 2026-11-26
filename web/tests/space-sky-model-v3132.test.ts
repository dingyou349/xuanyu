import { describe, expect, it } from "vitest";
import { spaceSkyModel } from "../src/renderers/space/spaceSkyModel";

describe("三维天球使用同盘的宫位、星体和相位", () => {
  const space = { center: "geo", bodies: [{ id: "Sun", lon: 280, lat: 0, dist: 1 }] };
  const natal = {
    chart: {
      objects: [
        { id: "Sun", lon: 250, lat: 0 },
        { id: "Saturn", lon: 310, lat: 2 },
        { id: "Mars", lon: 90, lat: 1 },
      ],
      houses: [{ id: "House1", lon: 10, size: 30 }, { id: "House2", lon: 40, size: 30 }],
      fixedStars: [{ id: "Algenib", name: "壁宿一", lon: 9, lat: 12.5 }, { id: "bad", lon: 20 }],
      su28Virtual: [{ id: "Spica", name: "角宿一", lon: 180, lat: -2 }],
    },
    aspects: { normalAsp: {
      Sun: { Exact: [{ id: "Saturn", asp: 60 }], Applicative: [], Separative: [], None: [{ id: "Mars", asp: 90 }] },
      Saturn: { Exact: [{ id: "Sun", asp: 60 }], Applicative: [], Separative: [] },
    } },
  };

  it("对齐黄道并只画已选择的真实位置与去重相位", () => {
    const sky = spaceSkyModel(space, natal, ["Sun", "Saturn"], ["Asp60"]);
    expect(sky?.offset).toBeCloseTo(30);
    expect(sky?.planets.map(p => p.id)).toEqual(["Sun", "Saturn"]);
    expect(sky?.planets[0].sceneLon).toBeCloseTo(280);
    expect(sky?.houses.map(h => h.sceneLon)).toEqual([40, 70]);
    expect(sky?.aspects).toEqual([{ a: "Sun", b: "Saturn", degree: 60 }]);
    expect(sky?.stars.fixed).toEqual([{ id: "Algenib", name: "壁宿一", lon: 9, sceneLon: 39, lat: 12.5 }]);
    expect(sky?.stars.virtual28[0].sceneLon).toBe(210);
    expect(spaceSkyModel(space, natal, ["Sun"], ["Asp60"])?.aspects).toEqual([]);
    expect(spaceSkyModel(space, natal, ["Sun", "Saturn"], ["Asp90"])?.aspects).toEqual([]);
  });

  it("为天球提示保留月交点的方向标记", () => {
    const node = { id: "NorthNode", lon: 87, lat: 0, dist: 0, distDefined: false };
    const chart = { ...natal.chart, objects: [...natal.chart.objects, node] };
    const sky = spaceSkyModel(space, { ...natal, chart }, ["North Node"], []);
    expect(sky?.planets).toEqual([{ ...node, sceneLon: 117 }]);
  });

  it("缺少对齐基准或使用非地心结果时不冒充同一张天球", () => {
    expect(spaceSkyModel({ ...space, center: "helio" }, natal, ["Sun"], ["Asp60"])).toBeNull();
    expect(spaceSkyModel({ center: "geo", bodies: [] }, natal, ["Sun"], ["Asp60"])).toBeNull();
  });
});
