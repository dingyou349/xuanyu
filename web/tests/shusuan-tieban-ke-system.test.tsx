import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ShuSuanOptionsPanel } from "../src/renderers/shusuan/ShuSuanOptionsPanel";
import { TiebanFrameworkPanel } from "../src/renderers/shusuan/TiebanFrameworkPanel";

/**
 * 刻制口径（P3 缺口 4）：明初刻 / 宋九刻在框架层没有真实算法，
 * 必须禁用并标注「本版不提供」；绝不静默按清八刻映射冒充。
 */
afterEach(cleanup);

describe("铁板刻制 · 本版不提供的刻制不得静默映射", () => {
  it("左栏禁用明初刻/宋九刻并标注本版不提供", async () => {
    render(
      <ShuSuanOptionsPanel
        activeSchool="tieban"
        gender="male"
        setGender={vi.fn()}
        tiebanKeSystem="清八刻"
        setTiebanKeSystem={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("combobox", { name: "刻制" }));
    const mingchu = await screen.findByRole("option", { name: /明初刻/ });
    const songjiu = screen.getByRole("option", { name: /宋九刻/ });
    expect(mingchu).toHaveAttribute("aria-disabled", "true");
    expect(songjiu).toHaveAttribute("aria-disabled", "true");
    expect(mingchu).toHaveTextContent("本版不提供");
    expect(songjiu).toHaveTextContent("本版不提供");
    // 真实支持的三种仍可选
    for (const value of ["清八刻", "明百刻", "十二刻斗宫"]) {
      expect(screen.getByRole("option", { name: value })).not.toHaveAttribute("aria-disabled", "true");
    }
  });

  it("真实登记的清八刻不产生「未登记」假告警（内部显示名带朝代前缀）", () => {
    render(
      <TiebanFrameworkPanel
        pillars={{ year: "乙丑", month: "己卯", day: "壬申", hour: "丁未" }}
        opts={{ school: "south", keSystem: "qing8", ke: 1, gender: 1, birthYear: 1985 }}
        requestedKeSystemLabel="清八刻"
        pillarSourceLabel="本地八字历法引擎换算"
      />,
    );
    const panel = screen.getByLabelText("铁板神数框架层");
    expect(panel.textContent).toContain("清制·八刻");
    expect(panel.textContent).not.toContain("未在框架层登记");
    expect(panel.textContent).not.toContain("未接线");
  });

  it("即使外部强行传入明初刻，框架面板也明确提示本版不提供而非冒充清八刻", () => {
    render(
      <TiebanFrameworkPanel
        pillars={{ year: "乙丑", month: "己卯", day: "壬申", hour: "丁未" }}
        opts={{ school: "south", keSystem: "qing8", ke: 1, gender: 1, birthYear: 1985 }}
        requestedKeSystemLabel="明初刻"
        pillarSourceLabel="手动覆写（四柱全覆写）"
      />,
    );
    const panel = screen.getByLabelText("铁板神数框架层");
    expect(panel.textContent).toContain("明初刻");
    expect(panel.textContent).toContain("本版不提供（无真实算法）");
    expect(panel.textContent).toContain("不作原名冒充");
    expect(panel.textContent).toContain("清制·八刻");
  });
});
