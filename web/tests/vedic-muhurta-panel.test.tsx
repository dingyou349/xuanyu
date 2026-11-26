import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { VedicMuhurtaPanel } from "../src/renderers/vedic/VedicMuhurtaPanel";
import moduleResults from "./fixtures/module-results.json";

// 真实 chart result 形状：jyotish.muhurta（india_kp_muhurta.rs::compute_muhurta 728-781）
// birthMuhurta / muhurtaTable(30 须臾) / horaTable(24 Hora) / choghadia / panchaka / abhijit。
const realJyotish = (moduleResults as any).india.jyotish;
const muh = realJyotish.muhurta;

describe("VedicMuhurtaPanel 择时全量（Rust jyotish.muhurta 真值接线）", () => {
  it("出生须臾 birthMuhurta：名称/主神/序号/昼夜/JD 区间与 Abhijit 标记", () => {
    const b = muh.birthMuhurta;
    render(<VedicMuhurtaPanel jyotish={realJyotish} />);

    expect(screen.getByTestId("muhurta-birth-name")).toHaveTextContent(b.name);
    expect(screen.getByTestId("muhurta-birth-name")).toHaveTextContent(b.nameEn);
    expect(screen.getByTestId("muhurta-birth-lord")).toHaveTextContent(b.lord);
    expect(screen.getByTestId("muhurta-birth-index")).toHaveTextContent(String(b.index));
    expect(screen.getByTestId("muhurta-birth-period")).toHaveTextContent(b.period);
    expect(screen.getByTestId("muhurta-birth-nature")).toHaveTextContent(b.nature);
    expect(screen.getByTestId("muhurta-birth-startJd")).toHaveTextContent(String(b.startJd));
    expect(screen.getByTestId("muhurta-birth-endJd")).toHaveTextContent(String(b.endJd));
    if (b.isAbhijit) {
      expect(screen.getByTestId("muhurta-birth-abhijit")).toHaveTextContent("Abhijit");
    }
  });

  it("30 须臾表：昼/夜逐行（序号/名称/梵名/主神/吉凶）均为原生值", () => {
    render(<VedicMuhurtaPanel jyotish={realJyotish} />);
    for (const period of ["day", "night"] as const) {
      const rows = muh.muhurtaTable[period];
      expect(screen.getAllByTestId(new RegExp(`^muhurta-${period}-\\d+$`)).length).toBe(rows.length);
      for (const row of rows) {
        const tr = screen.getByTestId(`muhurta-${period}-${row.index}`);
        expect(tr).toHaveTextContent(String(row.index));
        expect(tr).toHaveTextContent(row.name);
        expect(tr).toHaveTextContent(row.nameEn);
        expect(tr).toHaveTextContent(row.lord);
        expect(tr).toHaveTextContent(row.nature);
      }
      // 昼表第 8 须臾 = Abhijit（isAbhijit），夜表无
      const abhijit = rows.find((r: any) => r.isAbhijit);
      if (abhijit) {
        expect(screen.getByTestId(`muhurta-${period}-${abhijit.index}`)).toHaveTextContent("Abhijit");
      }
    }
  });

  it("Hora 昼夜表：行数与主曜/起止来自原生 horaTable", () => {
    const table = muh.horaTable;
    render(<VedicMuhurtaPanel jyotish={realJyotish} />);
    expect(screen.getAllByTestId(/^hora-\d+$/).length).toBe(table.rows.length);
    for (const row of table.rows) {
      const tr = screen.getByTestId(`hora-${row.index}`);
      expect(tr).toHaveTextContent(row.lordCN);
      expect(tr).toHaveTextContent(row.lord);
      expect(tr).toHaveTextContent(row.start);
      expect(tr).toHaveTextContent(row.end);
      expect(tr).toHaveTextContent(row.period);
    }
    expect(screen.getByTestId("muhurta-hora-weekday")).toHaveTextContent("星期一");
  });

  it("Choghadia：逐行名称/性质/主曜/起止来自原生 choghadia", () => {
    const table = muh.choghadia;
    render(<VedicMuhurtaPanel jyotish={realJyotish} />);
    expect(screen.getAllByTestId(/^choghadia-\d+$/).length).toBe(table.rows.length);
    for (const row of table.rows) {
      const tr = screen.getByTestId(`choghadia-${row.index}`);
      expect(tr).toHaveTextContent(row.cn);
      expect(tr).toHaveTextContent(row.key);
      expect(tr).toHaveTextContent(row.planet);
      expect(tr).toHaveTextContent(row.nature);
      expect(tr).toHaveTextContent(row.start);
      expect(tr).toHaveTextContent(row.end);
    }
    expect(screen.getByTestId("muhurta-choghadia-weekday")).toHaveTextContent("星期一");
  });

  it("Panchaka 与 Abhijit：余数/忌类标签/说明与索引/可用性均为原生值", () => {
    const p = muh.panchaka;
    const a = muh.abhijit;
    render(<VedicMuhurtaPanel jyotish={realJyotish} />);
    expect(screen.getByTestId("muhurta-panchaka-remainder")).toHaveTextContent(
      String(p.remainder),
    );
    expect(screen.getByTestId("muhurta-panchaka-label")).toHaveTextContent(p.typeLabel);
    expect(screen.getByTestId("muhurta-panchaka-note")).toHaveTextContent(p.note);
    // type 为 null（无忌）时按原样显示未取数，不编造忌类
    if (p.type === null) {
      expect(screen.getByTestId("muhurta-panchaka-type")).toHaveTextContent("未取数");
      expect(screen.getByTestId("muhurta-panchaka-type")).not.toHaveTextContent(
        /Mrityu|Agni|Raja|Chora|Roga/,
      );
    }
    expect(screen.getByTestId("muhurta-abhijit-index")).toHaveTextContent(String(a.muhurtaIndex));
    expect(screen.getByTestId("muhurta-abhijit-note")).toHaveTextContent(a.note);
    expect(screen.getByTestId("muhurta-abhijit-auspicious")).toHaveTextContent(
      a.auspicious ? "是" : "否",
    );
  });

  it("muhurta 整块缺失时全面板未取数，且不出现任何须臾/Hora 行或时刻", () => {
    render(<VedicMuhurtaPanel jyotish={{}} />);
    const root = screen.getByTestId("vedic-muhurta-panel");
    expect(screen.getByRole("status")).toHaveTextContent("未取数");
    expect(screen.queryByTestId("muhurta-birth-name")).toBeNull();
    expect(screen.queryAllByTestId(/^muhurta-(day|night)-\d+$/).length).toBe(0);
    expect(screen.queryAllByTestId(/^hora-\d+$/).length).toBe(0);
    expect(screen.queryAllByTestId(/^choghadia-\d+$/).length).toBe(0);
    expect(root).not.toHaveTextContent(/\d{1,2}:\d{2}:\d{2}/);
    expect(root.querySelectorAll("table").length).toBe(0);
  });

  it("部分取数：仅有 birthMuhurta 时该块照常渲染，其余块显示未取数", () => {
    render(<VedicMuhurtaPanel jyotish={{ muhurta: { birthMuhurta: muh.birthMuhurta } }} />);
    expect(screen.getByTestId("muhurta-birth-name")).toHaveTextContent(
      muh.birthMuhurta.name,
    );
    expect(screen.getByTestId("muhurta-table-section")).toHaveTextContent("未取数");
    expect(screen.getByTestId("muhurta-hora-section")).toHaveTextContent("未取数");
    expect(screen.getByTestId("muhurta-choghadia-section")).toHaveTextContent("未取数");
    expect(screen.getByTestId("muhurta-panchaka-section")).toHaveTextContent("未取数");
    expect(screen.getByTestId("muhurta-abhijit-section")).toHaveTextContent("未取数");
    expect(screen.queryAllByTestId(/^hora-\d+$/).length).toBe(0);
    expect(screen.queryAllByTestId(/^choghadia-\d+$/).length).toBe(0);
  });

  it("部分取数：仅给 panchaka 时余数照实渲染（不因缺其他块而停渲染）", () => {
    render(<VedicMuhurtaPanel jyotish={{ muhurta: { panchaka: muh.panchaka } }} />);
    expect(screen.getByTestId("muhurta-panchaka-remainder")).toHaveTextContent(
      String(muh.panchaka.remainder),
    );
    expect(screen.getByTestId("muhurta-birth-section")).toHaveTextContent("未取数");
    expect(screen.queryByTestId("muhurta-birth-name")).toBeNull();
  });
});
