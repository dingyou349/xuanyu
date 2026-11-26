import { renderWorkspace } from "./helpers/render-workspace";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { GeoMancyBoard } from "../src/renderers/mantic/GeoMancyBoard";
import { ModuleResults } from "../src/ModuleResults";
import { sanitizeCalculateBody } from "../src/platform/calculateContractParams";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";

// Keep these tests focused on the value and request contract. The shared XQ
// select's real keyboard/portal behavior is exercised by the browser suite.
vi.mock("../src/components/xq-ui", async (original) => {
  const actual = await original<typeof import("../src/components/xq-ui")>();
  return { ...actual, XQSelect: ({ label, value, options, onChange, disabled }: any) => (
    <label>{label}<select aria-label={label} value={value} disabled={disabled}
      onChange={(event) => onChange(event.target.value)}>
      {options.map((option: any) => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
    </select></label>
  ) };
});

const figure = { nameZh: "道路", nameEn: "Via", dots: [1, 1, 1, 1] };
const result = (settings: Record<string, unknown> = {}, profileId = "european_classical") => ({
  reading: {
    seed: 19900101, question: "测试", questionType: "custom", primaryHouse: 1,
    profileId, figures16: Array.from({ length: settings.reconciler === false ? 15 : 16 }, () => figure),
    settings: { direction: "LTR", mark_style: "dots", reconciler: true, wrap_houses: false,
      parity_scope: "shield16", house_placement: "sequential", house_projection: "sequential",
      reconciler_mode: "judge_first_mother", halt_enabled: true, compound_mode: "inverse",
      number_system: "points", asc_source: "h1_figure", house_system: "whole_sign",
      names_system: "latin", ...settings },
  },
});
const chart = (options: Record<string, unknown> = {}, value = result()) => ({
  kind: "geomancy", name: "测试", params: { options: { seed: 19900101, question: "测试", ...options } }, result: value,
} as any);

afterEach(() => { cleanup(); __resetTechniqueSnapshots(); });

describe("地占传本设置", () => {
  it("重算固定当前种子，覆盖与回到预设时保留正确的预设标签", () => {
    const recalculate = vi.fn();
    const first = chart({ castNumbers: "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16" });
    const view = render(<GeoMancyBoard chart={first} result={first.result} onRecalculate={recalculate} />);
    fireEvent.change(screen.getByLabelText("书写方向"), { target: { value: "RTL" } });
    expect(recalculate).toHaveBeenLastCalledWith({ options: expect.objectContaining({ seed: 19900101, direction: "RTL", castNumbers: first.params.options.castNumbers }) });
    // Selection still describes the successful result until the new calculation arrives.
    expect(screen.getByLabelText("书写方向")).toHaveValue("__profile__");
    const second = chart({ direction: "RTL", castNumbers: first.params.options.castNumbers }, result({ direction: "RTL" }));
    view.rerender(<GeoMancyBoard chart={second} result={second.result} onRecalculate={recalculate} />);
    expect(screen.getByLabelText("书写方向")).toHaveValue("RTL");
    expect(within(screen.getByLabelText("书写方向")).getByRole("option", { name: "跟随预设（现为：自左向右）" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("书写方向"), { target: { value: "__profile__" } });
    expect(recalculate).toHaveBeenLastCalledWith({ options: expect.objectContaining({ seed: 19900101, direction: undefined, castNumbers: first.params.options.castNumbers }) });
    fireEvent.change(screen.getByLabelText("流派预设"), { target: { value: "arabic_raml" } });
    const patch = recalculate.mock.calls.at(-1)![0].options;
    expect(patch).toMatchObject({ seed: 19900101, tradition: "arabic_raml", direction: undefined, reconciler: undefined });
    expect(patch).toHaveProperty("castNumbers", first.params.options.castNumbers);
    const third = chart({ tradition: "arabic_raml", castNumbers: first.params.options.castNumbers }, result({ direction: "RTL" }, "arabic_raml"));
    view.rerender(<GeoMancyBoard chart={third} result={third.result} onRecalculate={recalculate} />);
    expect(within(screen.getByLabelText("书写方向")).getByRole("option", { name: "跟随预设（现为：自右向左）" })).toBeTruthy();
  });

  it("初次载入已有覆盖时不把覆盖值谎称预设；false 原样发送", () => {
    const recalculate = vi.fn();
    const current = chart({ direction: "RTL" }, result({ direction: "RTL" }));
    render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    expect(within(screen.getByLabelText("书写方向")).getByRole("option", { name: "跟随预设" })).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "调和者" }), { target: { value: "false" } });
    expect(recalculate).toHaveBeenLastCalledWith({ options: expect.objectContaining({ seed: 19900101, reconciler: false }) });
  });

  it("不取调和者时显示十五图形，而非声称已有第十六图", () => {
    const current = chart({ reconciler: false }, result({ reconciler: false }));
    render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "护盾方盘 · 十五图形" })).toBeTruthy();
    expect(screen.getByRole("article", { name: "调和者" })).toHaveTextContent("不取调和者");
  });

  it("重算期间禁用设置并使旧 AI 快照失效；失败返回后仍显示上次成功盘", () => {
    const recalculate = vi.fn();
    const current = chart();
    const view = render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    expect(resolveTechniqueSnapshot("geomancy")).not.toBeNull();
    view.rerender(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} calculating />);
    expect(screen.getByLabelText("流派预设")).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("正在重算");
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    view.rerender(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} calculating={false} />);
    expect(screen.getByLabelText("流派预设")).toBeEnabled();
    expect(resolveTechniqueSnapshot("geomancy")).not.toBeNull();
  });

  it("结果分发器连接设置；HTTP 契约保留合法选项、false 并丢弃未知项", async () => {
    const recalculate = vi.fn();
    const current = chart();
    await renderWorkspace(<ModuleResults chart={current} onRecalculate={recalculate} />);
    fireEvent.change(screen.getByRole("combobox", { name: "调和者" }), { target: { value: "false" } });
    expect(recalculate).toHaveBeenCalledWith({ options: expect.objectContaining({ seed: 19900101, reconciler: false }) });
    const outgoing = sanitizeCalculateBody({ kind: "geomancy", params: { options: {
      seed: 0, question: "问题", tradition: "arabic_raml", direction: "RTL", reconciler: false,
      castNumbers: "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16", unrelated: 1,
    } } }) as any;
    expect(outgoing.params.options).toEqual({ seed: 0, question: "问题", tradition: "arabic_raml", direction: "RTL",
      reconciler: false, castNumbers: "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16" });
  });

  it("所问宫、报数与记号均对应实际请求和结果", () => {
    const recalculate = vi.fn();
    const current = chart({ quesitedHouse: 7 });
    const view = render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    fireEvent.change(screen.getByRole("combobox", { name: "问题类型" }), { target: { value: "health" } });
    expect(recalculate).toHaveBeenLastCalledWith({ options: expect.objectContaining({ seed: 19900101, questionType: "health", quesitedHouse: 6 }) });
    fireEvent.change(screen.getByRole("combobox", { name: "所问宫" }), { target: { value: "12" } });
    expect(recalculate).toHaveBeenLastCalledWith({ options: expect.objectContaining({ seed: 19900101, quesitedHouse: 12, questionType: "custom" }) });
    fireEvent.change(screen.getByLabelText("起卦法"), { target: { value: "numbers" } });
    fireEvent.change(screen.getByLabelText("报数（十六个）"), { target: { value: "1 2 3" } });
    fireEvent.click(screen.getByRole("button", { name: "起盘" }));
    expect(screen.getByRole("alert")).toHaveTextContent("十六个有效的正整数");
    const numbers = "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16";
    fireEvent.change(screen.getByLabelText("报数（十六个）"), { target: { value: numbers } });
    fireEvent.click(screen.getByRole("button", { name: "起盘" }));
    expect(recalculate).toHaveBeenLastCalledWith({ options: expect.objectContaining({ seed: 19900101, castMethod: "numbers", castNumbers: numbers, question: "测试" }) });
    const updated = chart({ markStyle: "lines", castNumbers: numbers }, result({ mark_style: "lines" }));
    view.rerender(<GeoMancyBoard chart={updated} result={updated.result} onRecalculate={recalculate} />);
    expect(screen.getAllByRole("img", { name: "道路线形" })).toHaveLength(16);
    fireEvent.change(screen.getByLabelText("起卦法"), { target: { value: "manual" } });
    fireEvent.click(screen.getByRole("button", { name: "起盘" }));
    expect(recalculate).toHaveBeenLastCalledWith({ options: expect.objectContaining({ seed: 19900101, castMethod: "manual", castNumbers: undefined, question: "测试" }) });
  });

  it("手选所问宫时，与问题类型预设一致则保留问类，否则转为自订", () => {
    const recalculate = vi.fn();
    const health = result({ quesited_house: 6 });
    health.reading.questionType = "health";
    health.reading.primaryHouse = 6;
    const current = chart({ questionType: "health" }, health);
    render(<GeoMancyBoard chart={current} result={health} onRecalculate={recalculate} />);
    fireEvent.change(screen.getByRole("combobox", { name: "所问宫" }), { target: { value: "7" } });
    expect(recalculate).toHaveBeenLastCalledWith({ options: expect.objectContaining({ seed: 19900101, quesitedHouse: 7, questionType: "custom" }) });
    fireEvent.change(screen.getByRole("combobox", { name: "所问宫" }), { target: { value: "6" } });
    expect(recalculate).toHaveBeenLastCalledWith({ options: expect.objectContaining({ seed: 19900101, quesitedHouse: 6, questionType: "health" }) });
  });
});
