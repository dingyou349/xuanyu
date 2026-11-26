import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { AstroInfoDeck } from "../src/renderers/AstroInfoDeck";
import {
  MANSIONS_28,
  arabicMansionIndex,
  arabicMansionName,
  monomoiriaLord,
} from "../src/renderers/deck/astroDeckConstants";

// Rust 金标 web/src-tauri/src/astro_engine.rs::get_arabic_mansion：
//   表自 Al-Sharatain(初星) 起（index 0），idx = floor(normalize_deg(lon) / (360/28))，
//   normalize_deg(d) = d % 360（负值再 +360）。
// 旧前端表以「角宿 (Al-Simak)」为 index 0，整体旋转 13 位，必须按 Rust 表复位。
//
// Rust 金标 web/src-tauri/src/western_classical_degrees.rs::monomoiria：
//   CHALDEAN[(lon.trunc() as i64).rem_euclid(7)]，
//   CHALDEAN = [Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon]。
// 旧前端公式 (degInSign + CHALDEAN_ORDER.indexOf(planetId)) % 7 与本口径不符。
const MANSION_WIDTH = 360 / 28;

describe("月宿表 (MANSIONS_28) 与 Rust get_arabic_mansion 金标一一对应", () => {
  it("表长 28 且以 Al-Sharatain 初星为 index 0（不再整体旋转 13 位）", () => {
    expect(MANSIONS_28).toHaveLength(28);
    expect(MANSIONS_28[0]).toContain("Al-Sharatain");
    expect(MANSIONS_28[0]).toContain("初星");
    // 旧表 index 0 的角宿在金标表中位于 index 13
    expect(MANSIONS_28[13]).toContain("Al-Simak");
    expect(MANSIONS_28[13]).toContain("角宿");
    expect(MANSIONS_28[27]).toContain("Batn al-Hut");
    expect(MANSIONS_28[27]).toContain("奎宿");
  });

  it("对给定黄经给出与 Rust 公式一致的月宿序号（金标样例）", () => {
    const golden: Array<[number, number, string]> = [
      [0, 0, "Al-Sharatain"], // 0° → 初星
      [360 / 28, 1, "Al-Butain"], // 360/28 ≈ 12.857° → 腹星
      [(2 + 0.5) * MANSION_WIDTH, 2, "Al-Thurayya"],
      [(13 + 0.5) * MANSION_WIDTH, 13, "Al-Simak"],
      [359.999, 27, "Batn al-Hut"],
      [360, 0, "Al-Sharatain"], // 360° 归一为 0°
      [-MANSION_WIDTH / 2, 27, "Batn al-Hut"], // 负黄经归一
    ];
    for (const [lon, idx, al] of golden) {
      expect(arabicMansionIndex(lon), `lon=${lon}`).toBe(idx);
      expect(arabicMansionName(lon), `lon=${lon}`).toContain(al);
    }
  });
});

describe("单度主星 (monomoiria) 与 Rust western_classical_degrees 金标一致", () => {
  it("按 CHALDEAN[trunc(lon) rem_euclid 7] 判定（金标样例）", () => {
    const golden: Array<[number, string, string]> = [
      [0, "Saturn", "土星"], // trunc(0)=0 → CHALDEAN[0]
      [6.428571428571429, "Moon", "月亮"], // trunc=6 → CHALDEAN[6]
      [12.857142857142858, "Mercury", "水星"], // trunc=12 → 12%7=5
      [19.285714285714285, "Mercury", "水星"], // trunc=19 → 19%7=5
      [30.4, "Mars", "火星"], // trunc=30 → 30%7=2
      [200.5, "Venus", "金星"], // trunc=200 → 200%7=4
      [353.57142857142856, "Sun", "太阳"], // trunc=353 → 353%7=3
    ];
    for (const [lon, lord, zh] of golden) {
      expect(monomoiriaLord(lon), `lon=${lon}`).toBe(lord);
      expect(zh).toBeTruthy();
    }
  });
});

describe("AstroInfoDeck 古典页签按金标显示月宿与单度主星", () => {
  const chartData = {
    result: {
      isDiurnal: true,
      chart: {
        objects: [
          { id: "Sun", lon: 0, signlon: 0, sign: "Aries", monomoiria: "Saturn", ninthPart: "Sun", dignities: { face: "Mars" }, darijan: "Mercury" },
          { id: "Moon", lon: 360 / 28, signlon: 360 / 28, sign: "Aries", monomoiria: "Mercury" },
          { id: "Mercury", lon: (2 + 0.5) * MANSION_WIDTH, sign: "Taurus", monomoiria: "Venus" },
          { id: "Venus", lon: 200.5, sign: "Libra", monomoiria: "Venus" },
          { id: "Mars", lon: (13 + 0.5) * MANSION_WIDTH, sign: "Virgo", monomoiria: "Mercury" },
          { id: "Jupiter", lon: 353.57142857142856, sign: "Pisces", monomoiria: "Sun" },
        ],
      },
    },
    params: { date: "2000/01/01", time: "12:00:00", zone: "+08:00" },
  };

  it("依七政顺序展示排盘返回的度数主星，而不虚构缺失字段", () => {
    const { container } = render(<AstroInfoDeck chartData={chartData} />);
    fireEvent.click(screen.getByRole("tab", { name: "古典" }));

    const degree = screen.getByText("度数主星").closest(".classical-card") as HTMLElement;
    const lines = Array.from(degree.querySelectorAll(".classical-line")) as HTMLElement[];
    expect(lines.map(line => line.textContent?.trim().slice(0, 4))).toEqual(["☉ 太阳", "☽ 月亮", "☿ 水星", "♀ 金星", "♂ 火星", "♃ 木星"]);
    for (const [index, name] of ["土星", "水星", "金星", "金星", "水星", "太阳"].entries()) {
      expect(within(lines[index]).getByLabelText(`单度 ${name}`)).toBeInTheDocument();
    }
    expect(within(lines[0]).getByLabelText("九分 太阳")).toBeInTheDocument();
    expect(within(lines[0]).getByLabelText("面 火星")).toBeInTheDocument();
    expect(within(lines[0]).getByLabelText("Darijan 水星")).toBeInTheDocument();
    expect(within(lines[1]).getByLabelText("九分 无")).toBeInTheDocument();
    expect(degree).not.toHaveTextContent("月宿:");
  });
});
