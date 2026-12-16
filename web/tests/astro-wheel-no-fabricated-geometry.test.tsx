import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { AstroWheel } from "../src/renderers/astro/AstroWheel";
import { AstroDualWheel } from "../src/renderers/astro/AstroDualWheel";
import { writeAstroWheelVisualStyle } from "../src/renderers/astro/astroWheelVisualStore";

beforeEach(() => {
  localStorage.clear();
  writeAstroWheelVisualStyle("classical");
});
import {
  calculateAspectLines,
  synthesizeHouses,
} from "../src/renderers/astro/astroWheelMath";

// 严禁造假：宫位不是 12 项时不得伪造 12 等宫（旧 synthesizeHouses 用 ascLon+i*30 伪造），
// 无 normalAsp 时不得用硬编码容许度表自算相位线（旧 calculateAspectLines fallback）。

const TWELVE_HOUSES = Array.from({ length: 12 }, (_, i) => ({
  id: `House${i + 1}`,
  house: i + 1,
  lon: (i * 30 + 5) % 360,
  sign: "Aries",
  signlon: (i * 30 + 5) % 30,
}));

const TWO_PLANETS = [
  { id: "Sun", lon: 10, poslon: 10 },
  { id: "Moon", lon: 130, poslon: 130 }, // 与太阳正好 120°，旧 fallback 会凭空造拱相线
];

describe("轮盘数学：宫位与相位线严禁伪造", () => {
  it("宫位缺失（0 项）时返回空，不再伪造 12 等宫", () => {
    expect(synthesizeHouses([], 123.4)).toEqual([]);
  });

  it("宫位不是 12 项时返回空，不再伪造 12 等宫", () => {
    const five = TWELVE_HOUSES.slice(0, 5);
    expect(synthesizeHouses(five, 123.4)).toEqual([]);
  });

  it("真实 12 宫数据行为不变：按 House1 起始重排", () => {
    const rotated = [
      ...TWELVE_HOUSES.slice(3),
      ...TWELVE_HOUSES.slice(0, 3),
    ];
    const out = synthesizeHouses(rotated, 0);
    expect(out).toHaveLength(12);
    expect(out[0].id).toBe("House1");
    expect(out.map((h: any) => h.id)).toEqual([
      "House1", "House2", "House3", "House4", "House5", "House6",
      "House7", "House8", "House9", "House10", "House11", "House12",
    ]);

    // 已经以 House1 起始时保持原序
    const straight = synthesizeHouses(TWELVE_HOUSES, 0);
    expect(straight.map((h: any) => h.id)).toEqual(TWELVE_HOUSES.map((h) => h.id));
    expect(straight[0].lon).toBe(TWELVE_HOUSES[0].lon);
  });

  it("缺少 normalAsp 时不再用硬编码容许度表自算相位线", () => {
    expect(calculateAspectLines(undefined, TWO_PLANETS, 0)).toEqual([]);
    expect(calculateAspectLines(null, TWO_PLANETS, 0)).toEqual([]);
    expect(calculateAspectLines({}, TWO_PLANETS, 0)).toEqual([]);
  });

  it("存在真实 normalAsp 时相位线照常生成（行为不变）", () => {
    const normalAsp = {
      Sun: {
        Exact: [{ id: "Moon", asp: 120, delta: 0.4 }],
        Applicative: [],
        Separative: [],
      },
    };
    const lines = calculateAspectLines(normalAsp, TWO_PLANETS, 0);
    expect(lines).toHaveLength(1);
    expect(lines[0].aspDeg).toBe(120);
    expect(lines[0].p1.id).toBe("Sun");
    expect(lines[0].p2.id).toBe("Moon");
  });
});

describe("AstroWheel / AstroDualWheel 空数据不崩溃且不绘制伪造几何", () => {
  const chartWithoutHouses = {
    result: {
      chart: {
        isDiurnal: true,
        objects: [
          { id: "Sun", lon: 10, signlon: 10, sign: "Aries" },
          { id: "Moon", lon: 130, signlon: 10, sign: "Leo" },
        ],
      },
    },
    params: { date: "2000/01/01", time: "12:00:00", zone: "+08:00" },
  };

  it("AstroWheel：无宫位数据时不画宫位分割线（旧行为会画 12 条伪造宫线）", () => {
    const { container } = render(<AstroWheel chartData={chartWithoutHouses} />);
    expect(container.querySelectorAll(".house-radial-sector").length).toBe(0);
  });

  it("AstroWheel：无 normalAsp 时不画相位线（旧行为按 120° 硬算造线）", () => {
    const { container } = render(<AstroWheel chartData={chartWithoutHouses} />);
    expect(container.querySelectorAll(".aspect-chord-group").length).toBe(0);
  });

  it("AstroWheel：真实宫位与真实 normalAsp 时照常绘制", () => {
    const chart = {
      result: {
        chart: {
          isDiurnal: true,
          houses: TWELVE_HOUSES,
          objects: [
            { id: "Sun", lon: 10, signlon: 10, sign: "Aries" },
            { id: "Moon", lon: 130, signlon: 10, sign: "Leo" },
          ],
        },
        aspects: {
          normalAsp: {
            Sun: { Exact: [{ id: "Moon", asp: 120, delta: 0.4 }] },
          },
        },
      },
      params: { date: "2000/01/01", time: "12:00:00", zone: "+08:00" },
    };
    const { container } = render(<AstroWheel chartData={chart} />);
    expect(container.querySelectorAll(".house-radial-sector").length).toBe(12);
    expect(container.querySelectorAll(".aspect-chord-group").length).toBe(1);
  });

  it("AstroDualWheel：无内盘宫位数据时不画宫位分割线", () => {
    const { container } = render(
      <AstroDualWheel
        innerPoints={[{ id: "Sun", lon: 10 }]}
        outerPoints={[{ id: "Moon", lon: 130 }]}
      />
    );
    expect(container.querySelectorAll(".house-radial-sector").length).toBe(0);
  });
});
