import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { VedicPlanetDetailPanel } from "../src/renderers/vedic/VedicPlanetDetailPanel";
import moduleResults from "./fixtures/module-results.json";

// 真实 chart result 形状：nakshatras / strengths.planetaryStates / jaimini.charaKarakas /
// shadbalaBphs[planet].vimsopaka 均取自原生 Rust 输出（india_basics.rs、india_strengths.rs）。
const realJyotish = (moduleResults as any).india.jyotish;

describe("VedicPlanetDetailPanel 星曜明细（宿/pada/karaka + Vimśopaka 20 分力）", () => {
  it("首屏精简行保留真实星位，展开后仍能查阅完整资料", () => {
    render(<VedicPlanetDetailPanel jyotish={realJyotish} />);
    const summary = screen.getByRole("table", { name: "行星表" });
    const sun = within(summary).getByRole("row", { name: /太阳/ });
    expect(sun).toHaveTextContent("射手 16°45′");
    expect(sun).toHaveTextContent("Purva Ashadha-2");
    expect(sun).toHaveTextContent("AmK");
    fireEvent.click(screen.getByText("展开星曜完整资料"));
    expect(screen.getByTestId("planet-row-Sun")).toBeVisible();
    expect(screen.getByTestId("planet-row-Sun")).toHaveTextContent("黄经 256.75°");
  });
  it("渲染原生宿位行：宿名/pada/宿主来自 jyotish.nakshatras", () => {
    const j = realJyotish;
    render(<VedicPlanetDetailPanel jyotish={j} />);

    const sunNak = j.nakshatras.Sun;
    const sunRow = screen.getByTestId("planet-row-Sun");
    expect(sunRow).toHaveTextContent(`${sunNak.name} · ${sunNak.label}`);
    expect(sunRow).toHaveTextContent(`第 ${sunNak.pada} pada`);
    expect(sunRow).toHaveTextContent(sunNak.lord);

    // 上升同样有宿位行（Rust nakshatras 覆盖 Asc）
    expect(screen.getByTestId("planet-row-Asc")).toHaveTextContent(j.nakshatras.Asc.name);

    // 星座/宫位/黄经来自 strengths.planetaryStates（原生状态块）
    const sunState = j.strengths.planetaryStates.find((s: any) => s.id === "Sun");
    expect(sunRow).toHaveTextContent(sunState.signLabel);
    expect(sunRow).toHaveTextContent(`${sunState.lon.toFixed(2)}°`);
    expect(sunRow).toHaveTextContent(`第 ${sunState.house} 宫`);
  });

  it("karaka 列来自 jyotish.jaimini.charaKarakas 真值", () => {
    const j = realJyotish;
    render(<VedicPlanetDetailPanel jyotish={j} />);
    const byPlanet: Record<string, any> = {};
    j.jaimini.charaKarakas.forEach((row: any) => { byPlanet[row.planet] = row; });

    expect(screen.getByTestId("planet-row-Saturn")).toHaveTextContent(byPlanet.Saturn.karakaLabel);
    expect(screen.getByTestId("planet-row-Sun")).toHaveTextContent(byPlanet.Sun.karakaLabel);

    // 未给出 karaka 的星曜显示未取数（fixture 里 Venus 无 karaka 行）
    if (!byPlanet.Venus) {
      expect(screen.getByTestId("planet-row-Venus")).toHaveTextContent("未取数");
    }
    // 不得为缺 karaka 的星曜编造 AK/AmK 等角色
    const venusRow = screen.getByTestId("planet-row-Venus");
    if (!byPlanet.Venus) {
      expect(venusRow).not.toHaveTextContent(/AK|AmK|BK|MK|PiK|PK|GK|DK/);
    }
  });

  it("Vimśopaka 20 分力表来自 shadbalaBphs[planet].vimsopaka 真值", () => {
    const j = realJyotish;
    render(<VedicPlanetDetailPanel jyotish={j} />);
    const vims = j.shadbalaBphs.Sun.vimsopaka;
    for (const group of ["shadvarga", "saptavarga", "dasavarga", "shodasavarga"] as const) {
      const cell = screen.getByTestId(`vimsopaka-Sun-${group}`);
      expect(cell).toHaveTextContent(String(vims[group].total));
      expect(cell).toHaveTextContent(String(vims[group].max));
    }
    // Mars 的 vimsopaka 行也在
    expect(screen.getByTestId("vimsopaka-Mars-shadvarga")).toHaveTextContent(
      String(j.shadbalaBphs.Mars.vimsopaka.shadvarga.total),
    );
  });

  it("整块缺失（无 nakshatras / strengths / shadbalaBphs）时显示未取数，不出现编造星曜", () => {
    render(<VedicPlanetDetailPanel jyotish={{}} />);
    expect(screen.getByRole("status")).toHaveTextContent("未取数");
    expect(screen.queryByTestId("planet-row-Sun")).toBeNull();
    expect(screen.queryByTestId("planet-row-Asc")).toBeNull();
    expect(screen.queryByTestId("vimsopaka-Sun-shadvarga")).toBeNull();
  });

  it("部分取数：已有真值渲染，缺失列/表显示未取数，不回退示例值", () => {
    const partial = {
      nakshatras: {
        Moon: { index: 4, name: "Rohini", label: "毕", lord: "Moon", pada: 2 },
      },
      shadbalaBphs: {
        Sun: { vimsopaka: { shadvarga: { total: 6.5, max: 20 } } },
      },
    };
    render(<VedicPlanetDetailPanel jyotish={partial} />);
    const moonRow = screen.getByTestId("planet-row-Moon");
    expect(moonRow).toHaveTextContent("Rohini");
    expect(moonRow).toHaveTextContent("第 2 pada");
    // 没有原生状态的星曜不得编造黄经/尊贵
    expect(moonRow).toHaveTextContent("未取数");
    expect(moonRow).not.toHaveTextContent(/\d+\.\d{2}°/);
    expect(screen.queryByTestId("planet-row-Sun")).toBeNull();

    expect(screen.getByTestId("vimsopaka-Sun-shadvarga")).toHaveTextContent("6.5");
    expect(screen.getByTestId("vimsopaka-Sun-saptavarga")).toHaveTextContent("未取数");
    expect(screen.queryByTestId("vimsopaka-Moon-shadvarga")).toBeNull();
  });
});
