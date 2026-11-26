import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { GeoMancyBoard } from "../src/renderers/mantic/GeoMancyBoard";
import { geomancyHistoryReplay, makeGeomancyHistoryEntry } from "../src/platform/geomancy/history";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";

vi.mock("../src/components/xq-ui", async (original) => {
  const actual = await original<typeof import("../src/components/xq-ui")>();
  return { ...actual, XQSelect: ({ label, value, options, onChange, disabled }: any) => (
    <label>{label}<select aria-label={label} value={value} disabled={disabled}
      onChange={(event) => onChange(event.target.value)}>
      {options.map((option: any) => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
    </select></label>
  ) };
});

const figure = { nameZh:"白", nameEn:"Albus", dots:[0,0,1,0] };
const hakata = {
  tablets:[{id:"laonan",label:"老男",open:false},{id:"laonv",label:"老女",open:true},
    {id:"shaonan",label:"少男",open:true},{id:"shaonv",label:"少女",open:false}],
  bits:[0,1,1,0], int:6, figure:"Coniunctio", figure_zh:"会合", tone:"neutral",
  reading:"中性·利结合", orientation:"诊断病因/祖灵取向(占位合成,待补正宗断语)",
};
const base = { seed:0, question:"测试", questionType:"custom", primaryHouse:1,
  profileId:"hakata", readingScope:"L3", zodiacSystem:"classical", figures16:Array.from({length:16},()=>figure),
  judge:figure, settings:{chart_mode:"hakata",cast_method:"manual",direction:"LTR",reconciler:true,
    house_projection:"sequential",mark_style:"tablets"}, hakata };
const chart = (reading: Record<string, any> = base, options: Record<string, unknown> = {seed:0,tradition:"hakata",castMethod:"manual"}) => ({
  kind:"geomancy", params:{date:"1990-01-01",time:"12:00:00",zone:"+08:00",latitude:30,longitude:120,options}, result:{reading},
});

afterEach(() => { cleanup(); __resetTechniqueSnapshots(); localStorage.removeItem("horosaGeomancyHistory"); });

describe("四片盘与参考结果", () => {
  it("按返回的四片开合及占位说明展示，盘式切换不重算，并能重放与提供准确快照", () => {
    const current = chart(), recalculate = vi.fn();
    render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("button", {name:"四片盘"}));
    const board = screen.getByRole("region", {name:"四片盘"});
    expect(within(board).getByText("老男")).toBeTruthy();
    expect(within(board).getByText("老女")).toBeTruthy();
    expect(within(board).getAllByText("合（双）")).toHaveLength(2);
    expect(within(board).getAllByText("开（单）")).toHaveLength(2);
    expect(within(board).getByText("会合")).toBeTruthy();
    expect(within(board).getByText(/占位合成,待补正宗断语/)).toBeTruthy();
    expect(recalculate).not.toHaveBeenCalled();
    const entry = makeGeomancyHistoryEntry(current, base)!;
    expect(geomancyHistoryReplay(entry).replay?.options).toMatchObject({seed:0,tradition:"hakata",castMethod:"manual"});
    expect(resolveTechniqueSnapshot("geomancy")?.content).toContain("老男合 老女开 少男开 少女合");
    expect(resolveTechniqueSnapshot("geomancy")?.content).toContain("占位合成");
  });

  it("选择传本保留种子；等待和损坏结果不记录历史或发给 AI", () => {
    const previous = chart({...base, profileId:"european_classical", hakata:undefined,
      settings:{...base.settings,chart_mode:"shield+house"}}, {seed:0,tradition:"european_classical",castMethod:"manual"});
    const recalculate = vi.fn();
    const view = render(<GeoMancyBoard chart={previous} result={previous.result} onRecalculate={recalculate} />);
    fireEvent.change(screen.getByLabelText("流派预设"), {target:{value:"hakata"}});
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({options:expect.objectContaining({seed:0,tradition:"hakata"})}));
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    const invalid = chart({...base,hakata:{...hakata,bits:[0,1,1,1]}});
    view.rerender(<GeoMancyBoard chart={invalid} result={invalid.result} onRecalculate={recalculate} />);
    expect(screen.getByRole("alert")).toHaveTextContent("四片盘数据缺失或不完整");
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    expect(makeGeomancyHistoryEntry(invalid, invalid.result.reading)).toBeNull();
    const valid = chart();
    view.rerender(<GeoMancyBoard chart={valid} result={valid.result} onRecalculate={recalculate} />);
    expect(resolveTechniqueSnapshot("geomancy")?.content).toContain("四片盘");
  });
});
