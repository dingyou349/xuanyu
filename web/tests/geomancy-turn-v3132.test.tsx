import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { GeoMancyBoard } from "../src/renderers/mantic/GeoMancyBoard";
import { geomancyHistoryReplay, makeGeomancyHistoryEntry } from "../src/platform/geomancy/history";
import { sanitizeCalculateBody } from "../src/platform/calculateContractParams";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";

vi.mock("../src/components/xq-ui", async (original) => {
  const actual = await original<typeof import("../src/components/xq-ui")>();
  return { ...actual, XQSelect: ({ label, value, options, onChange, disabled }: any) =>
    <label>{label}<select aria-label={label} value={value} disabled={disabled} onChange={e => onChange(e.target.value)}>
      {options.map((option: any) => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
    </select></label> };
});
vi.mock("../src/renderers/horary/DivinationTimeField", () => ({ DivinationTimeField: ({onCommit}: any) =>
  <button type="button" onClick={() => onCommit({date:"2026-11-06",time:"14:12:39",zone:"+08:00"})}>修改时间</button> }));

const key="horosaGeomancyHistory";
const numbers="9007199254740993 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16";
const fig={nameZh:"道路",nameEn:"Via",dots:[1,1,1,1]};
function sample(turn?: number, overrides: Record<string, any> = {}) {
  const options: Record<string, any>={seed:0,castMethod:"numbers",castNumbers:numbers,question:"问题",questionType:"health",quesitedHouse:6,
    direction:"RTL",wrapHouses:false,...overrides};
  if (turn !== undefined) options.turnTo=turn;
  const derived=turn === undefined ? undefined : {turn_to:turn,derived_querent_house:turn,derived_quesited_house:12,
    perfection:"none",perfection_by_aspect:"trine",aspect:"trine",prohibition:3,figure:{name_zh:"民众",latin:"Populus"}};
  const reading={seed:options.seed,question:options.question,questionType:"health",primaryHouse:6,profileId:"european_classical",readingScope:"L3",
    zodiacSystem:"classical",judge:fig,ascendantFigure:fig,figures16:Array.from({length:16},()=>fig),derived,
    settings:{cast_method:options.castMethod,direction:"RTL",reconciler:true,quesited_house:6},technique:{perfection:"none",aspect:"trine"}};
  return {kind:"geomancy",params:{date:"1990-01-01",time:"12:00:00",zone:"+08:00",latitude:30,longitude:120,cityName:"杭州",options},result:{reading}};
}
const stored=()=>JSON.parse(localStorage.getItem(key)||"[]");
function judgement() { fireEvent.click(screen.getByRole("tab",{name:"判断"})); }
beforeEach(()=>localStorage.clear());
afterEach(()=>{cleanup();localStorage.clear();__resetTechniqueSnapshots();vi.restoreAllMocks();vi.useRealTimers();});

describe("地占转宫",()=>{
  it("转宫沿用真实盘、精确报数和待提交时间，结果与 AI 均读取派生宫图；可恢复不转",()=>{
    vi.useFakeTimers();
    const current=sample(), recalculate=vi.fn();
    const view=render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate}/>);
    judgement();
    expect(screen.getByLabelText("转宫（以某宫为新命宫）")).toHaveValue("__none__");
    fireEvent.click(screen.getByRole("button",{name:"修改时间"}));
    fireEvent.change(screen.getByLabelText("转宫（以某宫为新命宫）"),{target:{value:"7"}});
    expect(recalculate).toHaveBeenCalledTimes(1);
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({date:"2026-11-06",time:"14:12:39",
      options:expect.objectContaining({seed:0,castMethod:"numbers",castNumbers:numbers,turnTo:7,wrapHouses:false})}));
    const body=sanitizeCalculateBody({kind:"geomancy",params:recalculate.mock.calls[0][0]}) as any;
    expect(body.params.options.turnTo).toBe(7);
    act(()=>vi.advanceTimersByTime(400));
    expect(recalculate).toHaveBeenCalledTimes(1);
    view.rerender(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} calculating/>);
    expect(screen.getByLabelText("转宫（以某宫为新命宫）")).toBeDisabled();
    const next=sample(7); next.params.date="2026-11-06"; next.params.time="14:12:39";
    view.rerender(<GeoMancyBoard chart={next} result={next.result} onRecalculate={recalculate}/>);
    expect(screen.getByLabelText("转宫（以某宫为新命宫）")).toHaveValue("7");
    expect(screen.getByText("新命宫 7 → 所问宫 12")).toBeTruthy();
    expect(screen.getByText(/未成局.*借拱/)).toBeTruthy();
    expect(screen.getByText("民众")).toBeTruthy();
    expect(String(resolveTechniqueSnapshot("geomancy")?.content)).toContain("派生宫图：民众");
    expect(stored()[0].turnTo).toBe(7);
    fireEvent.change(screen.getByLabelText("转宫（以某宫为新命宫）"),{target:{value:"__none__"}});
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({options:expect.objectContaining({turnTo:undefined,seed:0,castNumbers:numbers})}));
    const reset=sanitizeCalculateBody({kind:"geomancy",params:recalculate.mock.calls.at(-1)![0]}) as any;
    expect(reset.params.options).not.toHaveProperty("turnTo");
  });

  it("转宫返回错误或失败时保留重试，不把旧盘或错误盘交给 AI",()=>{
    const current=sample(), recalculate=vi.fn();
    const view=render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate}/>);
    judgement();
    fireEvent.change(screen.getByLabelText("转宫（以某宫为新命宫）"),{target:{value:"7"}});
    view.rerender(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} calculating/>);
    view.rerender(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate}/>);
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    const wrong=sample(6);
    view.rerender(<GeoMancyBoard chart={wrong} result={wrong.result} onRecalculate={recalculate}/>);
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    expect(stored()[0].turnTo).toBeNull();
    fireEvent.change(screen.getByLabelText("转宫（以某宫为新命宫）"),{target:{value:"7"}});
    const right=sample(7);
    view.rerender(<GeoMancyBoard chart={right} result={right.result} onRecalculate={recalculate}/>);
    expect(resolveTechniqueSnapshot("geomancy")).toBeTruthy();
    expect(stored()[0].turnTo).toBe(7);
    fireEvent.change(screen.getByLabelText("转宫（以某宫为新命宫）"),{target:{value:"__none__"}});
    const reset=sample();
    view.rerender(<GeoMancyBoard chart={reset} result={reset.result} onRecalculate={recalculate}/>);
    expect(screen.getByLabelText("转宫（以某宫为新命宫）")).toHaveValue("__none__");
    expect(stored()[0].turnTo).toBeNull();
    expect(screen.queryByText("新命宫 7 → 所问宫 12")).toBeNull();
  });

  it("转宫历史回放恢复所选宫；请求与返回不一致时不记录或供 AI 使用",()=>{
    const entry={question:"转宫历史",questionType:"health",quesitedHouse:6,seed:0,castMethod:"numbers",castNumbers:numbers.split(" "),
      granular:{direction:"RTL",wrapHouses:false},turnTo:7};
    localStorage.setItem(key,JSON.stringify([entry]));
    const current=sample(undefined,{seed:42,castMethod:"dice",castNumbers:undefined}), recalculate=vi.fn();
    const view=render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate}/>);
    fireEvent.click(screen.getByRole("tab",{name:"历史"}));
    fireEvent.click(screen.getByRole("button",{name:/转宫历史/}));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({options:expect.objectContaining({turnTo:7,seed:0,castNumbers:numbers,wrapHouses:false})}));
    const wrong=sample(6,{question:"转宫历史"});
    view.rerender(<GeoMancyBoard chart={wrong} result={wrong.result} onRecalculate={recalculate}/>);
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    expect(stored()).toContainEqual(entry);
    fireEvent.click(screen.getByRole("button",{name:/转宫历史/}));
    const right=sample(7,{question:"转宫历史"});
    view.rerender(<GeoMancyBoard chart={right} result={right.result} onRecalculate={recalculate}/>);
    expect(stored()[0]).toMatchObject({question:"转宫历史",turnTo:7});
    judgement();
    expect(screen.getByLabelText("转宫（以某宫为新命宫）")).toHaveValue("7");
    expect(resolveTechniqueSnapshot("geomancy")).toBeTruthy();
  });

  it("非法历史转宫和请求结果不一致均不被当作可回放记录",()=>{
    for(const invalid of [0,13,-1,1.5,"abc"]) {
      expect(geomancyHistoryReplay({seed:0,castMethod:"manual",turnTo:invalid}).replay).toBeNull();
    }
    expect(geomancyHistoryReplay({seed:0,castMethod:"manual",turnTo:"7"}).replay?.options.turnTo).toBe(7);
    const missing=sample(7); delete (missing.result.reading as any).derived;
    expect(makeGeomancyHistoryEntry(missing,missing.result.reading)).toBeNull();
    const mismatched=sample(7); mismatched.result.reading.derived!.turn_to=6;
    expect(makeGeomancyHistoryEntry(mismatched,mismatched.result.reading)).toBeNull();
    const stale=sample(); (stale.result.reading as any).derived={turn_to:7};
    expect(makeGeomancyHistoryEntry(stale,stale.result.reading)).toBeNull();
  });

  it("缺少可重算来源时只读显示真实结果，缺字段不编造",()=>{
    const current=sample(7); delete (current.result.reading.derived as any).figure;
    render(<GeoMancyBoard result={current.result}/>);
    judgement();
    expect(screen.getByLabelText("转宫（以某宫为新命宫）")).toBeDisabled();
    expect(screen.getByLabelText("转宫（以某宫为新命宫）")).toHaveValue("7");
    expect(screen.getByText("新命宫 7 → 所问宫 12")).toBeTruthy();
    expect(screen.queryByText("民众")).toBeNull();
  });
});
