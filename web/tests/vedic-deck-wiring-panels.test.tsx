import { TechniqueQuickFunctionsProvider } from "../src/components/result/TechniqueQuickFunctions";
import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { VedicDashaDeck } from "../src/renderers/vedic/VedicDashaDeck";
import { VedicStudio } from "../src/renderers/vedic/VedicStudio";
import moduleResults from "./fixtures/module-results.json";

// 接线证据：四组新面板必须挂进 VedicStudio 右栏 Analysis Deck 的页签里
// （Deck 由 VedicStudio 渲染，未新开主页面），且数值来自原生 chart result。
const fixture = (moduleResults as any).india;
const j = fixture.jyotish;

describe("VedicDashaDeck 页签接线（五支 / 星曜 / 八分 / KP·详时）", () => {
  it("五支页签渲染 VedicPanchangaPanel 原生真值", () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    fireEvent.click(screen.getByRole("tab", { name: "五支" }));
    const panel = screen.getByTestId("vedic-panchanga-panel");
    expect(panel).toHaveTextContent(j.panchanga.tithi.name);
    expect(panel).toHaveTextContent(`第 ${j.panchanga.nakshatra.pada} pada`);
  });

  it("星曜页签渲染 VedicPlanetDetailPanel（宿/pada/karaka/vimsopaka）", () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    fireEvent.click(screen.getByRole("tab", { name: "星曜" }));
    const panel = screen.getByTestId("vedic-planet-detail-panel");
    expect(panel).toHaveTextContent(j.nakshatras.Sun.name);
    expect(panel).toHaveTextContent(
      String(j.shadbalaBphs.Sun.vimsopaka.shadvarga.total),
    );
  });

  it("八分页签渲染 VedicAshtakavargaPanel（BAV + 保留 SAV）", () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    fireEvent.click(screen.getByRole("tab", { name: "八分" }));
    expect(screen.getByTestId("vedic-ashtakavarga-panel")).toHaveTextContent("Sarvashtakavarga");
    expect(screen.getByTestId("bav-Sun-Aries")).toHaveTextContent(String(j.ashtakavarga.bhinna.Sun.Aries));
    expect(screen.getByTestId(`sav-${j.ashtakavarga.sarvaBySign[0].sign}`)).toHaveTextContent(
      String(j.ashtakavarga.sarvaBySign[0].bindu),
    );
  });

  it("KP/详时页签渲染 VedicKpTimingPanel（层级 + RP + Rahu Kalam）", () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    fireEvent.click(screen.getByRole("tab", { name: "KP/详时" }));
    const panel = screen.getByTestId("vedic-kp-timing-panel");
    expect(panel).toHaveTextContent(j.kp.kpLevels.Sun.Nak);
    expect(panel).toHaveTextContent(j.kp.rulingPlanets.lagnaSignLord);
    expect(screen.getByTestId("kp-window-rahuKalam")).toHaveTextContent(j.muhurta.rahuKalam.start);
  });

  it("四组面板确实挂在 VedicStudio 右栏 Deck 内（未另开主页面）", () => {
    render(
      <TechniqueQuickFunctionsProvider kind="india"><VedicStudio
        chart={{ kind: "india", params: { date: "2003-11-28", time: "16:30:25" } }}
        result={fixture}
      /></TechniqueQuickFunctionsProvider>,
    );
    // Studio 的正常框架仍在
    expect(screen.getByRole("region", { name: "印度星盘" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "五支" }));
    expect(screen.getByTestId("vedic-panchanga-panel")).toHaveTextContent(j.panchanga.karana.name);
    fireEvent.click(screen.getByRole("tab", { name: "八分" }));
    expect(screen.getByTestId("vedic-ashtakavarga-panel")).toHaveTextContent(String(j.ashtakavarga.bhinna.Sun.Aries));
  });
});
