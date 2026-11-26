import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import samples from "../../rust/horosa-contract/test-data/geomancy-sikidy-v3132.json";
import { GeoMancyBoard } from "../src/renderers/mantic/GeoMancyBoard";
import { geomancyHistoryReplay, makeGeomancyHistoryEntry } from "../src/platform/geomancy/history";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { readSikidy, sikidyResultMatches } from "../src/platform/geomancy/sikidy";

vi.mock("../src/components/xq-ui", async (original) => {
  const actual = await original<typeof import("../src/components/xq-ui")>();
  return { ...actual, XQSelect: ({ label, value, options, onChange, disabled }: any) => (
    <label>{label}<select aria-label={label} value={value} disabled={disabled}
      onChange={(event) => onChange(event.target.value)}>
      {options.map((option: any) => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
    </select></label>
  ) };
});

const fixture = samples.cases.find((item) => item.id === "seed-100200")!.expected.sikidy;
const figure = { nameZh:"白", nameEn:"Albus", dots:[0,0,1,0] };
const base = { seed:100200, question:"测试", questionType:"custom", primaryHouse:1,
  profileId:"sikidy", readingScope:"L3", zodiacSystem:"classical", figures16:Array.from({length:16},()=>figure),
  judge:figure, settings:{chart_mode:"sikidy",cast_method:"manual",direction:"LTR",reconciler:true,
    house_projection:"sequential",mark_style:"dots"}, sikidy:fixture };
const chart = (reading: Record<string, any> = base, options: Record<string, unknown> = {seed:100200,tradition:"sikidy",castMethod:"manual"}) => ({
  kind:"geomancy", params:{date:"1990-01-01",time:"12:00:00",zone:"+08:00",latitude:30,longitude:120,options}, result:{reading},
});

afterEach(() => { cleanup(); __resetTechniqueSnapshots(); localStorage.removeItem("horosaGeomancyHistory"); });

describe("异或表盘与参考结果", () => {
  it("接受参考端不同种子和起卦选项，拒绝不一致的对照及旧种子", () => {
    for (const sample of samples.cases) {
      const reading = { profileId:"sikidy", seed:sample.options.seed,
        settings:sample.expected.settings, sikidy:sample.expected.sikidy };
      expect(readSikidy(reading), sample.id).not.toBeNull();
      expect(sikidyResultMatches(reading, sample.options), sample.id).toBe(true);
    }
    const incorrect = structuredClone(base);
    incorrect.sikidy.compare["2"].equal = !incorrect.sikidy.compare["2"].equal;
    expect(readSikidy(incorrect)).toBeNull();
    expect(sikidyResultMatches(base, {tradition:"sikidy", seed:1})).toBe(false);
    expect(sikidyResultMatches(base, {tradition:"hakata", seed:100200})).toBe(false);
    expect(sikidyResultMatches({...base,profileId:"hakata",settings:{chart_mode:"hakata"}}, {tradition:"hakata"})).toBe(false);
  });

  it("展示十六列、校验、列比对与合成说明，切换盘式不重算，并可回放和生成快照", () => {
    const current = chart(), recalculate = vi.fn();
    render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("button", {name:"异或表盘"}));
    const board = screen.getByRole("region", {name:"异或表盘"});
    expect(within(board).getByText("三道校验：", {exact:false})).toHaveTextContent("通过");
    expect(within(board).getByText(/红 Sikidy/)).toBeTruthy();
    expect(within(board).getByText("Tale")).toBeTruthy();
    expect(within(board).getByText("Akiba")).toBeTruthy();
    expect(within(board).getByText(/列比对/)).toBeTruthy();
    expect(within(board).getByText(/未载其与十六图形之配对/)).toBeTruthy();
    expect(recalculate).not.toHaveBeenCalled();
    const entry = makeGeomancyHistoryEntry(current, base)!;
    expect(geomancyHistoryReplay(entry).replay?.options).toMatchObject({seed:100200,tradition:"sikidy",castMethod:"manual"});
    expect(resolveTechniqueSnapshot("geomancy")?.content).toContain("红 Sikidy");
    expect(resolveTechniqueSnapshot("geomancy")?.content).toContain("列比对");
  });

  it("无同形列时显示参考端说明", () => {
    const noHits = samples.cases.find((item) => item.id === "seed-2")!;
    const current = chart({...base, seed:2, sikidy:noHits.expected.sikidy}, {seed:2,tradition:"sikidy",castMethod:"manual"});
    render(<GeoMancyBoard chart={current} result={current.result} />);
    fireEvent.click(screen.getByRole("button", {name:"异或表盘"}));
    expect(screen.getByText(/各主题列皆不同形/)).toBeTruthy();
    fireEvent.click(screen.getByText("十六图形马达加斯加名（参考名录）"));
    expect(screen.getByText("Taraiky")).toBeVisible();
  });

  it("切换传本保留种子；损坏或不匹配的数据不得写入历史或 AI", () => {
    const previous = chart({...base, profileId:"european_classical", sikidy:undefined,
      settings:{...base.settings,chart_mode:"shield+house"}}, {seed:100200,tradition:"european_classical",castMethod:"manual"});
    const recalculate = vi.fn();
    const view = render(<GeoMancyBoard chart={previous} result={previous.result} onRecalculate={recalculate} />);
    fireEvent.change(screen.getByLabelText("流派预设"), {target:{value:"sikidy"}});
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({options:expect.objectContaining({seed:100200,tradition:"sikidy"})}));
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    const corrupt = structuredClone(base);
    corrupt.sikidy.columns["9"].rows = [1,1,1,1];
    const invalid = chart(corrupt);
    view.rerender(<GeoMancyBoard chart={invalid} result={invalid.result} onRecalculate={recalculate} />);
    expect(screen.getByRole("alert")).toHaveTextContent("异或表盘数据缺失或不完整");
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    expect(makeGeomancyHistoryEntry(invalid, invalid.result.reading)).toBeNull();
    const stale = chart(base, {seed:1,tradition:"sikidy",castMethod:"manual"});
    view.rerender(<GeoMancyBoard chart={stale} result={stale.result} onRecalculate={recalculate} />);
    expect(screen.getByRole("alert")).toHaveTextContent("与当前请求不符");
    expect(screen.queryByRole("button", {name:"异或表盘"})).toBeNull();
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    expect(makeGeomancyHistoryEntry(stale, stale.result.reading)).toBeNull();
    const valid = chart();
    view.rerender(<GeoMancyBoard chart={valid} result={valid.result} onRecalculate={recalculate} />);
    expect(resolveTechniqueSnapshot("geomancy")?.content).toContain("异或表盘");
  });
});
