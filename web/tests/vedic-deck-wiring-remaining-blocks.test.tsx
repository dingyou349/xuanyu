import { TechniqueQuickFunctionsProvider } from "../src/components/result/TechniqueQuickFunctions";
import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { VedicDashaDeck } from "../src/renderers/vedic/VedicDashaDeck";
import { VedicStudio } from "../src/renderers/vedic/VedicStudio";
import moduleResults from "./fixtures/module-results.json";

// 接线证据：本批五个高价值引擎块必须挂进 VedicDashaDeck（由 VedicStudio 渲染，
// 不新开主页面），且默认展示全部来自原生 chart result。
const fixture = (moduleResults as any).india;
const j = fixture.jyotish;

describe("VedicDashaDeck 剩余引擎块接线（Kakshya·Sodhana / Muhurta / Significators / perChart / 月宿属性）", () => {
  it("五支页签渲染月宿属性表（原生 panchanga.nakshatra.detail）", () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    fireEvent.click(screen.getByRole("tab", { name: "五支" }));
    expect(screen.getByTestId("nak-detail-varna")).toHaveTextContent(
      j.panchanga.nakshatra.detail.varna,
    );
    expect(screen.getByTestId("nak-detail-yoniAnimal")).toHaveTextContent(
      j.panchanga.nakshatra.detail.yoniAnimal,
    );
  });

  it("星曜页签渲染 Vimśopaka 逐分盘明细（perChart）", () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    fireEvent.click(screen.getByRole("tab", { name: "星曜" }));
    const perChart = j.shadbalaBphs.Sun.vimsopaka.shadvarga.perChart;
    expect(screen.getAllByTestId(/^vimchart-row-/).length).toBe(Object.keys(perChart).length);
    expect(screen.getByTestId("vimchart-row-Sun-shadvarga-1")).toHaveTextContent("D1");
  });

  it("八分页签渲染 Kakshya 格与 Sodhana 归约", () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    fireEvent.click(screen.getByRole("tab", { name: "八分" }));
    const grid = j.ashtakavarga.kakshya.Sun;
    expect(screen.getByTestId("kakshya-cell-Sun-0-0")).toHaveTextContent(String(grid[0][0]));
    expect(screen.getByTestId("sodhana-cell-Sun-0")).toHaveTextContent(
      String(j.ashtakavarga.sodhana.Sun[0]),
    );
  });

  it("KP/详时页签渲染 Significators 与 Muhurta 全量（须臾/Hora/Choghadia/Panchaka/Abhijit）", () => {
    render(<VedicDashaDeck chartObj={fixture} />);
    fireEvent.click(screen.getByRole("tab", { name: "KP/详时" }));
    expect(screen.getByTestId("sig-cell-Sun-A")).toHaveTextContent(
      j.kp.significators.Sun.A.map((h: number) => String(h)).join("、"),
    );
    expect(screen.getByTestId("muhurta-birth-name")).toHaveTextContent(j.muhurta.birthMuhurta.name);
    expect(screen.getByTestId("muhurta-day-1")).toHaveTextContent(j.muhurta.muhurtaTable.day[0].name);
    expect(screen.getByTestId("hora-1")).toHaveTextContent(j.muhurta.horaTable.rows[0].lordCN);
    expect(screen.getByTestId("choghadia-1")).toHaveTextContent(j.muhurta.choghadia.rows[0].cn);
    expect(screen.getByTestId("muhurta-panchaka-label")).toHaveTextContent(
      j.muhurta.panchaka.typeLabel,
    );
    expect(screen.getByTestId("muhurta-abhijit-note")).toHaveTextContent(j.muhurta.abhijit.note);
  });

  it("上述区块确实挂在 VedicStudio 右栏 Deck 内（未另开主页面）", () => {
    render(
      <TechniqueQuickFunctionsProvider kind="india"><VedicStudio
        chart={{ kind: "india", params: { date: "2003-11-28", time: "16:30:25" } }}
        result={fixture}
      /></TechniqueQuickFunctionsProvider>,
    );
    expect(screen.getByRole("region", { name: "印度星盘" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "八分" }));
    expect(screen.getByTestId("kakshya-cell-Sun-0-0")).toHaveTextContent(
      String(j.ashtakavarga.kakshya.Sun[0][0]),
    );
    fireEvent.click(screen.getByRole("tab", { name: "KP/详时" }));
    expect(screen.getByTestId("vedic-muhurta-panel")).toHaveTextContent(
      j.muhurta.birthMuhurta.name,
    );
    expect(screen.getByTestId("sig-row-Sun")).toBeInTheDocument();
  });

  it("原生数据缺失时，新接线区块一律显示未取数（无编造）", () => {
    render(<VedicDashaDeck chartObj={{ chart: { objects: [] }, jyotish: {} }} />);
    fireEvent.click(screen.getByRole("tab", { name: "KP/详时" }));
    const panel = screen.getByTestId("vedic-muhurta-panel");
    expect(panel).toHaveTextContent("未取数");
    expect(panel).not.toHaveTextContent(/\d{1,2}:\d{2}:\d{2}/);
    expect(screen.getByTestId("sig-section")).toHaveTextContent("未取数");
    fireEvent.click(screen.getByRole("tab", { name: "五支" }));
    expect(screen.getByTestId("vedic-panchanga-panel")).toHaveTextContent("未取数");
    expect(screen.queryByTestId("nak-detail-varna")).toBeNull();
  });
});
