import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ShuSuanBoard } from "../src/renderers/ShuSuanBoard";
import { loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { chooseSelectOption } from "./helpers/select";

/**
 * 铁板框架层四柱来源（P3 缺口 1）：
 *  - 原生端 no-op 的 panel kind 无 result → 必须用本地金标历法引擎从 chart.params 推导；
 *  - 左栏「四柱覆写」为高优先级输入，逐柱校验，非法/留空柱回退自动值；
 *  - 推导失败/参数不足 → 显式「未取数」，绝不出现示例四柱。
 */
const baseChart = {
  kind: "tieban",
  params: { date: "2003-11-28", time: "16:30:25", zone: "+08:00", gender: "male" },
  result: {},
} as any;

afterEach(cleanup);

describe("铁板框架层 · 四柱来源", () => {
  it("result 为空时用本地八字历法引擎推导真实四柱并起框架", () => {
    render(<ShuSuanBoard chart={baseChart} />);
    const panel = screen.getByLabelText("铁板神数框架层");
    expect(panel.textContent).toContain("癸未");
    expect(panel.textContent).toContain("癸亥");
    expect(panel.textContent).toContain("乙巳");
    expect(panel.textContent).toContain("甲申");
    expect(panel.textContent).toContain("本地八字历法引擎换算");
    expect(panel.textContent).not.toContain("未取数（原生四柱缺失且本地历法无法推导）");
  });

  it("四柱覆写优先于推导结果，并如实标注来源", () => {
    render(<ShuSuanBoard chart={baseChart} />);
    chooseSelectOption("四柱覆写", "手动覆写");
    fireEvent.change(screen.getByLabelText("四柱覆写年柱"), { target: { value: "甲子" } });
    fireEvent.change(screen.getByLabelText("四柱覆写月柱"), { target: { value: "乙丑" } });
    fireEvent.change(screen.getByLabelText("四柱覆写日柱"), { target: { value: "丙寅" } });
    fireEvent.change(screen.getByLabelText("四柱覆写时柱"), { target: { value: "丁卯" } });
    const panel = screen.getByLabelText("铁板神数框架层");
    expect(panel.textContent).toContain("甲子");
    expect(panel.textContent).toContain("乙丑");
    expect(panel.textContent).toContain("丙寅");
    expect(panel.textContent).toContain("丁卯");
    expect(panel.textContent).toContain("手动覆写（四柱全覆写）");
    // 覆写生效后不再显示自动推导的年柱
    expect(panel.textContent).not.toContain("癸未");
  });

  it("非法/留空覆写柱逐柱回退自动值（与原版 normalizeGanzhiInput 同口径）", () => {
    render(<ShuSuanBoard chart={baseChart} />);
    chooseSelectOption("四柱覆写", "手动覆写");
    fireEvent.change(screen.getByLabelText("四柱覆写年柱"), { target: { value: "XX" } });
    fireEvent.change(screen.getByLabelText("四柱覆写月柱"), { target: { value: "乙丑" } });
    fireEvent.change(screen.getByLabelText("四柱覆写日柱"), { target: { value: "丙寅" } });
    fireEvent.change(screen.getByLabelText("四柱覆写时柱"), { target: { value: "丁卯" } });
    const panel = screen.getByLabelText("铁板神数框架层");
    expect(panel.textContent).toContain("手动覆写 3 柱，其余按自动换算");
    // 非法年柱回退本地推导的癸未
    expect(panel.textContent).toContain("癸未");
  });

  it("主铁板框架保持独立，不展示或导出正传本命与108年流年", () => {
    render(<ShuSuanBoard chart={baseChart} />);
    const panel=screen.getByLabelText("铁板神数框架层");
    expect(panel).toHaveTextContent("太玄配数");
    expect(panel).not.toHaveTextContent("正传完整起数");
    expect(panel).not.toHaveTextContent("本命条文");
    expect(panel).not.toHaveTextContent("108 年全");
    expect(loadTechniqueSnapshot("tieban")?.content || "").not.toContain("[正传·本命条文]");
  });

  it("缺日期/时刻时保持显式未取数，绝不补造四柱", () => {
    render(<ShuSuanBoard chart={{ kind: "tieban", params: {}, result: {} }} />);
    const panel = screen.getByLabelText("铁板神数框架层");
    expect(panel.textContent).toContain("未取数");
    expect(panel.textContent).not.toContain("癸未");
  });
});

it("主盘 envelope 的四柱优先于本地历法，框架不另换四柱来源", () => {
 render(<ShuSuanBoard chart={{...baseChart,result:{tieban:{method:"kunji"},pillars:[{key:"year",ganzhi:"甲子"},{key:"month",ganzhi:"丙寅"},{key:"day",ganzhi:"甲子"},{key:"hour",ganzhi:"甲子"}]}}} />);
 const panel=screen.getByLabelText("铁板神数框架层");
 expect(panel).toHaveTextContent("四柱来源：原生盘四柱");
 expect(panel).toHaveTextContent("甲子");
 expect(panel).not.toHaveTextContent("癸未");
});
