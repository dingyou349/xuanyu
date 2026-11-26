import React from "react";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { pickStellarRing, QiZhengPickWheel } from "../src/renderers/qizheng/QiZhengPickWheel";

const staticP = [10, 35, 60, 85, 110, 135, 160, 185, 210, 235, 260, 320];
const staticK = [40, 60, 80, 100, 140, 160, 190, 220, 250, 280, 310, 340];
const moving = [90, 120, 150, 180, 210, 240, 270, 300, 330, 0, 30, 60];
const fixture = {
  staticHousesBySystem: { P: staticP, K: staticK },
  housesBySystem: { P: moving, K: moving },
  lifeDeg: 90,
  planets: [{ id: "Sun", label: "日", lonTropical: 0, azimuth: 120, altitudeTrue: 20 }],
};
function angleOf(line: Element | null): number {
  expect(line).not.toBeNull();
  const x = Number(line!.getAttribute(line!.tagName === "circle" ? "cx" : "x1"));
  const y = Number(line!.getAttribute(line!.tagName === "circle" ? "cy" : "y1"));
  return Math.atan2(y, x) * 180 / Math.PI;
}

describe("天星择日静盘宫位与动盘", () => {
  it("西占宫位格开关只控制宫线和编号，不改变真实动盘", () => {
    const { container, rerender } = render(<QiZhengPickWheel election={{ hsys: "P", dynMode: "quick" }}
      electionData={fixture} display={{ westernHouseGrid: true }} />);
    const marker = () => container.querySelector(".moira-pick-election-planets circle");
    const before = angleOf(marker());
    expect(container.querySelector(".moira-pick-western-houses")?.children.length).toBe(12);
    rerender(<QiZhengPickWheel election={{ hsys: "P", dynMode: "quick" }}
      electionData={fixture} display={{ westernHouseGrid: false }} />);
    expect(container.querySelector(".moira-pick-western-houses")).toBeNull();
    const numbers = [...container.querySelectorAll(".moira-pick-static-core text")]
      .filter(node => /^\d+$/.test(node.textContent || ""));
    expect(numbers).toHaveLength(0);
    expect(angleOf(marker())).toBeCloseTo(before, 8);
    rerender(<QiZhengPickWheel election={{ hsys: "P", dynMode: "quick" }}
      electionData={fixture} display={{ westernHouseGrid: true }} />);
    expect(container.querySelector(".moira-pick-western-houses")?.children.length).toBe(12);
  });

  it("外圈度数可在罗盘数字和十二支之间切换，刻度不变", () => {
    const { container, rerender } = render(<QiZhengPickWheel election={{ degreeDisplay: "mountain" }} electionData={fixture} />);
    const tickLayer = () => container.querySelector(".moira-pick-degree-ticks")!;
    expect(tickLayer().querySelectorAll("line")).toHaveLength(360);
    expect([...tickLayer().querySelectorAll("text")].map(node => node.textContent)).toEqual(
      Array.from({ length: 24 }, (_, index) => String(index * 15)));
    rerender(<QiZhengPickWheel election={{ degreeDisplay: "zodiac" }} electionData={fixture} />);
    expect(tickLayer().querySelectorAll("line")).toHaveLength(360);
    expect([...tickLayer().querySelectorAll("text")].map(node => node.textContent))
      .toEqual(["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"]);
  });

  it("按静盘时刻和所选分宫制绘制宫界，缺静盘数据时才取动盘", () => {
    const { container, rerender } = render(<QiZhengPickWheel chart={{ displayCoord: "ecliptic" }}
      election={{ hsys: "P" }} electionData={fixture} />);
    const grid = () => container.querySelector(".moira-pick-western-houses");
    expect(grid()?.children.length).toBe(12);
    expect(angleOf(grid()?.children[0].querySelector("line") ?? null)).toBeCloseTo(35, 8);
    rerender(<QiZhengPickWheel chart={{ displayCoord: "ecliptic" }} election={{ hsys: "K" }} electionData={fixture} />);
    expect(angleOf(grid()?.children[0].querySelector("line") ?? null)).toBeCloseTo(5, 8);
    rerender(<QiZhengPickWheel chart={{ displayCoord: "ecliptic" }} election={{ hsys: "P" }}
      electionData={{ ...fixture, staticHousesBySystem: null }} />);
    expect(angleOf(grid()?.children[0].querySelector("line") ?? null)).toBeCloseTo(-45, 8);
  });

  it("赤仪下以真实四轴映射宫头并在象限内插", () => {
    const axes = [
      { id: "Asc", lon: 10, ra: 20 }, { id: "IC", lon: 100, ra: 112 },
      { id: "Desc", lon: 190, ra: 200 }, { id: "MC", lon: 280, ra: 292 },
    ];
    const regular = [10, 40, 70, 100, 130, 160, 190, 220, 250, 280, 310, 340];
    const { container } = render(<QiZhengPickWheel chart={{ displayCoord: "equatorial", objects: axes }}
      election={{ hsys: "P" }} electionData={{ ...fixture, staticHousesBySystem: { P: regular } }} />);
    const houses = container.querySelector(".moira-pick-western-houses")?.children;
    expect(angleOf(houses?.[0].querySelector("line") ?? null)).toBeCloseTo(25, 8);
    expect(angleOf(houses?.[1].querySelector("line") ?? null)).toBeCloseTo(-5.6666666667, 8);
  });

  it("按立命时刻结果旋转人事宫，零度也有效", () => {
    const { container, rerender } = render(<QiZhengPickWheel chart={{ displayCoord: "ecliptic" }} electionData={fixture} />);
    const branch = (name: string) => container.querySelector(`[data-pick-branch="${name}"]`)?.textContent;
    expect(branch("未")).toContain("命宫");
    expect(branch("子")).not.toContain("命宫");
    const highlightedBranch = () => container.querySelector(".qz-life-sector")?.parentElement?.getAttribute("data-pick-branch");
    expect(highlightedBranch()).toBe("未");
    rerender(<QiZhengPickWheel chart={{ displayCoord: "ecliptic" }} electionData={{ ...fixture, lifeDeg: 0 }} />);
    expect(branch("戌")).toContain("命宫");
    expect(branch("未")).not.toContain("命宫");
    expect(highlightedBranch()).toBe("戌");
    rerender(<QiZhengPickWheel chart={{ displayCoord: "ecliptic" }} electionData={{ ...fixture, lifeDeg: null }} />);
    expect(highlightedBranch()).toBeUndefined();
  });

  it("黄道动盘使用动时宫头计算方位并遵守隐藏星曜", () => {
    const data = { ...fixture, housesBySystem: { P: Array.from({ length: 12 }, (_, i) => i * 30) } };
    const { container, rerender } = render(<QiZhengPickWheel election={{ hsys: "P", dynMode: "horizon" }} electionData={data} />);
    const planet = () => container.querySelector(".moira-pick-election-planets circle");
    expect(angleOf(planet())).toBeCloseTo(-150, 8);
    rerender(<QiZhengPickWheel election={{ hsys: "P", dynMode: "quick" }} electionData={data} />);
    expect(angleOf(planet())).toBeCloseTo(-135, 8);
    rerender(<QiZhengPickWheel election={{ hsys: "P", dynMode: "quick" }} electionData={data} display={{ hiddenPlanets: ["日"] }} />);
    expect(planet()).toBeNull();
  });

  it("黄道动盘缺少动时宫头时不编造等宫", () => {
    const { container } = render(<QiZhengPickWheel election={{ hsys: "P", dynMode: "quick" }}
      electionData={{ ...fixture, housesBySystem: null }} />);
    expect(container.querySelector(".moira-pick-election-planets circle")).toBeNull();
  });

  it("静盘星曜遵守黄赤仪和隐藏选项，只绘指定星集", () => {
    const chart = { displayCoord: "equatorial", objects: [
      { name: "无标识对象", lon: 200, ra: 210 },
      { id: "Sun", lon: 10, ra: 20 }, { id: "Purple Clouds", lon: 60, ra: 70 },
      { id: "UnrelatedPoint", lon: 100, ra: 110 },
    ] };
    const { container, rerender } = render(<QiZhengPickWheel chart={chart} electionData={fixture} />);
    const ring = () => container.querySelector(".moira-pick-birth-planets");
    expect(ring()?.children.length).toBe(2);
    expect(ring()?.textContent).toContain("炁");
    expect(angleOf(ring()?.children[0].querySelector("circle") ?? null)).toBeCloseTo(25, 8);
    rerender(<QiZhengPickWheel chart={chart} electionData={fixture} display={{ hiddenPlanets: ["日"] }} />);
    expect(ring()?.children.length).toBe(1);
    expect(ring()?.textContent).toContain("炁");
  });

  it("盘面缺宿度制宿界时采用择日端点的真实距星", () => {
    const stellarLon = Array.from({ length: 28 }, (_, i) => ({ name: `宿${i}`, lon: i * 11 + 3 }));
    const fromPan = pickStellarRing({}, { stellarLon });
    expect(fromPan[0]).toEqual({ name: "宿0", lon: 3, ra: 3 });
    expect(fromPan[27].lon).toBe(300);
    const fixedStarSu28 = stellarLon.map((item, i) => ({ ...item, ra: i * 12 + 1 }));
    expect(pickStellarRing({ fixedStarSu28 }, { stellarLon })[0].ra).toBe(1);
  });

  it("盘角标明动盘时刻、真太阳时、升落和真实模式", () => {
    const { container } = render(<QiZhengPickWheel params={{ date: "1990-01-01", time: "12:00:00" }}
      transitParams={{ date: "2026-11-20", time: "14:05:00" }}
      election={{ hsys: "K", eleLifeMode: "sunset", dynMode: "quick" }}
      electionData={{ ...fixture, trueSolarTime: "14:00:00", rise: { sunrise: "06:00", sunset: "18:00" },
        sunAzimuthSpeedDegPerMin: 0.2 }} />);
    const captions = container.querySelector(".moira-election-captions")?.textContent ?? "";
    expect(captions).toContain("2026-11-20 14:05:00");
    expect(captions).toContain("真太阳时：14:00:00");
    expect(captions).toContain("日出:06:00 日落:18:00");
    expect(captions).toContain("日落立命");
    expect(captions).toContain("黄道动盘");
    expect(captions).toContain("太阳分速 0.20度/分");
  });
});
