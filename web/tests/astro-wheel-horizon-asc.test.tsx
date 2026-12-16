import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { AstroWheel } from "../src/renderers/astro/AstroWheel";
import { writeAstroWheelVisualStyle } from "../src/renderers/astro/astroWheelVisualStore";

beforeEach(() => {
  localStorage.clear();
  writeAstroWheelVisualStyle("classical");
});

// Benchmark data directly reproducing the user reference chart (media_1791401002991_e4e9eb3f.png):
// Ascendant: 29° Taurus (♉) 22'
// Descendant: 29° Scorpio (♏) 22'
// MC: 13° Aquarius (♒) 13'
// IC: 13° Leo (♌) 13'
const referenceChartData = {
  name: "上升金牛29度参考盘",
  params: {
    date: "1994-11-20",
    time: "17:45:00",
    zone: "+08:00",
    latitude: 39.9,
    longitude: 116.4,
  },
  result: {
    chart: {
      isDiurnal: false,
      houses: [
        { id: "House1", house: 1, sign: "Taurus", lon: 59.3667, signlon: 29.3667 }, // 29° ♉ 22'
        { id: "House2", house: 2, sign: "Gemini", lon: 83.8833, signlon: 23.8833 }, // 23° ♊ 53'
        { id: "House3", house: 3, sign: "Cancer", lon: 108.0, signlon: 18.0 },      // 18° ♋ 00'
        { id: "House4", house: 4, sign: "Leo", lon: 133.2167, signlon: 13.2167 },   // 13° ♌ 13' (IC)
        { id: "House5", house: 5, sign: "Virgo", lon: 168.5833, signlon: 18.5833 }, // 18° ♍ 35'
        { id: "House6", house: 6, sign: "Libra", lon: 205.1833, signlon: 25.1833 }, // 25° ♎ 11'
        { id: "House7", house: 7, sign: "Scorpio", lon: 239.3667, signlon: 29.3667 }, // 29° ♏ 22' (Desc)
        { id: "House8", house: 8, sign: "Sagittarius", lon: 263.8833, signlon: 23.8833 }, // 23° ♐ 53'
        { id: "House9", house: 9, sign: "Capricorn", lon: 288.0, signlon: 18.0 },   // 18° ♑ 00'
        { id: "House10", house: 10, sign: "Aquarius", lon: 313.2167, signlon: 13.2167 }, // 13° ♒ 13' (MC)
        { id: "House11", house: 11, sign: "Pisces", lon: 348.5833, signlon: 18.5833 }, // 18° ♓ 35'
        { id: "House12", house: 12, sign: "Aries", lon: 25.1833, signlon: 25.1833 }, // 25° ♈ 11'
      ],
      objects: [
        { id: "Asc", name: "Asc", lon: 59.3667, signlon: 29.3667, house: 1 },
        { id: "MC", name: "MC", lon: 313.2167, signlon: 13.2167, house: 10 },
        { id: "Sun", name: "Sun", lon: 245.67, signlon: 5.67, house: 7 }, // 5° ♐ 40'
        { id: "Moon", name: "Moon", lon: 306.28, signlon: 6.28, house: 10 }, // 6° ♒ 17'
        { id: "Mercury", name: "Mercury", lon: 263.77, signlon: 23.77, house: 8 }, // 23° ♐ 46'
        { id: "Venus", name: "Venus", lon: 271.62, signlon: 1.62, house: 8 }, // 1° ♑ 37'
        { id: "Mars", name: "Mars", lon: 349.9, signlon: 19.9, house: 11 }, // 19° ♓ 54'
        { id: "Jupiter", name: "Jupiter", lon: 166.83, signlon: 16.83, house: 4 }, // 16° ♍ 50'
        { id: "Saturn", name: "Saturn", lon: 102.23, signlon: 12.23, house: 3, movedir: "Retrograde" }, // 12° ♋ 14' ℞
        { id: "North Node", name: "North Node", lon: 49.48, signlon: 19.48, house: 12, movedir: "Retrograde" }, // 19° ♉ 29' ℞
      ],
    },
  },
};

describe("星盘左侧起始水平线严格以上升点 (Asc) 为基准", () => {
  it("1. 渲染水平地平线轴，左侧起始端精确锚定在上升点 (180° / 9点钟方向)", () => {
    const { container } = render(<AstroWheel chartData={referenceChartData} />);

    // 检查地平线轴元素
    const horizonGroup = container.querySelector(".asc-dsc-horizon-axis");
    expect(horizonGroup).toBeTruthy();

    const lines = horizonGroup!.querySelectorAll("line");
    expect(lines.length).toBe(2);

    // 左侧水平线：从盘面外缘 (30, 400) 到相位环边界 (258, 400)，纵坐标 y 完全水平恒为 400
    const leftHorizon = lines[0];
    expect(Number(leftHorizon.getAttribute("x1"))).toBe(30);
    expect(Number(leftHorizon.getAttribute("y1"))).toBe(400);
    expect(Number(leftHorizon.getAttribute("x2"))).toBe(258);
    expect(Number(leftHorizon.getAttribute("y2"))).toBe(400);

    // 右侧水平线：从相位环边界 (542, 400) 到盘面外缘 (770, 400)，纵坐标 y 完全水平恒为 400
    const rightHorizon = lines[1];
    expect(Number(rightHorizon.getAttribute("x1"))).toBe(542);
    expect(Number(rightHorizon.getAttribute("y1"))).toBe(400);
    expect(Number(rightHorizon.getAttribute("x2"))).toBe(770);
    expect(Number(rightHorizon.getAttribute("y2"))).toBe(400);
  });

  it("2. 左侧水平线上渲染清晰的 Asc 标识、度数 29°、星座符号 ♉ 与分数 22'", () => {
    const { container } = render(<AstroWheel chartData={referenceChartData} />);

    const ascLabelGroup = container.querySelector(".asc-horizon-label");
    expect(ascLabelGroup).toBeTruthy();

    const texts = Array.from(ascLabelGroup!.querySelectorAll("text")).map((t) => t.textContent);
    expect(texts).toContain("Asc");
    expect(texts).toContain("29°");
    expect(ascLabelGroup!.querySelector('[data-zodiac-sign="Taurus"]')).toBeTruthy();
    expect(texts).toContain("22'");
  });

  it("3. 后天第 1 宫起始分割辐条完全重合于左侧水平线，第 1 宫位于左水平线下方，第 12 宫位于上方", () => {
    const { container } = render(<AstroWheel chartData={referenceChartData} />);

    const houseSectors = container.querySelectorAll(".house-radial-sector");
    expect(houseSectors.length).toBe(12);

    // 第 1 宫辐条 (House 1 boundary) 为从 (258, 400) 到 (30, 400)
    const h1Line = houseSectors[0].querySelector("line");
    expect(Math.round(Number(h1Line?.getAttribute("x1")))).toBe(258);
    expect(Math.round(Number(h1Line?.getAttribute("y1")))).toBe(400);
    expect(Math.round(Number(h1Line?.getAttribute("x2")))).toBe(30);
    expect(Math.round(Number(h1Line?.getAttribute("y2")))).toBe(400);

    // 检查宫位数字 '1' 的坐标位于左侧水平线下方 (y > 400)
    const h1Text = houseSectors[0].querySelector("text");
    expect(h1Text?.textContent).toBe("1");
    expect(Number(h1Text?.getAttribute("y"))).toBeGreaterThan(400);

    // 检查第 12 宫数字 '12' 的坐标位于左侧水平线上方 (y < 400)
    const h12Text = houseSectors[11].querySelector("text");
    expect(h12Text?.textContent).toBe("12");
    expect(Number(h12Text?.getAttribute("y"))).toBeLessThan(400);
  });

  it("4. 四轴 (Asc, Desc, MC, IC) 不会作为浮动星体节点混杂在行星列中", () => {
    const { container } = render(<AstroWheel chartData={referenceChartData} />);

    // 提取所有行星列节点
    const planetCols = container.querySelectorAll(".planet-column-node");
    const planetTitles = Array.from(planetCols).map((col) => col.querySelector("title")?.textContent || "");

    // 太阳、月亮、火星等应当存在
    expect(planetTitles.some((t) => t.includes("太阳"))).toBe(true);
    expect(planetTitles.some((t) => t.includes("月亮"))).toBe(true);
    expect(planetTitles.some((t) => t.includes("火星"))).toBe(true);

    // Asc 和 MC 不应出现在普通行星列中
    expect(planetTitles.some((t) => t.includes("上升 (Asc)"))).toBe(false);
    expect(planetTitles.some((t) => t.includes("天顶 (MC)"))).toBe(false);
  });

  it("5. 天顶 MC 位于盘面上方，并包含 MC 标识与度数", () => {
    const { container } = render(<AstroWheel chartData={referenceChartData} />);

    const mcGroup = container.querySelector(".mc-axis");
    expect(mcGroup).toBeTruthy();

    const mcTexts = Array.from(mcGroup!.querySelectorAll("text")).map((t) => t.textContent);
    expect(mcTexts).toContain("MC");
    expect(mcTexts).toContain("13°");
    expect(mcGroup!.querySelector('[data-zodiac-sign="Aquarius"]')).toBeTruthy();
    expect(mcTexts).toContain("13'");
  });
});
