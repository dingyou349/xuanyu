import {readFileSync} from "node:fs";
import {act,cleanup,fireEvent,render,screen,waitFor,within} from "@testing-library/react";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {EastAsiaPanel} from "../src/renderers/eastasia/EastAsiaPanel";
import {ZhufangPanel} from "../src/renderers/zhufang/ZhufangPanel";
import {eastAsiaSettingsStore,zhufangSettingsStore} from "../src/platform/eastasia/settings";
import {TECHNIQUE_MENU} from "../src/design/techniqueMenu";
import {isClientComputedKind} from "../src/platform/clientPanels";
import {TechniqueVisibility} from "../src/pages/technique/TechniqueVisibility";
import {chooseOpenOption,chooseSelectValue} from "./helpers/select";

const {rpc,natal}=vi.hoisted(()=>({rpc:vi.fn(),natal:vi.fn()}));
vi.mock("../src/direction/astroPredictiveNativeRpc",()=>({invokeAstroPredictiveNative:rpc}));
vi.mock("../src/platform/tauriBridge",async importOriginal=>({...await importOriginal<any>(),calculateChartNative:natal}));
const pure=JSON.parse(readFileSync("tests/fixtures/eastasia-zhufang-v314.json","utf8")).eastasia[0];
const native=JSON.parse(readFileSync("../rust/horosa-western/test-data/zhufang-v314.json","utf8")).cases.find((sample:any)=>sample.name==="north-node1-q1");
const source:any={kind:"dongya",name:"合成出生资料",params:{...pure.params,latitude:pure.params.lat,longitude:pure.params.lon},result:{},coreVersion:"test",calculatedAt:"2026-11-14"};
const deferred=()=>{let resolve!:(x:any)=>void,reject!:(e:Error)=>void;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};};
beforeEach(()=>{vi.spyOn(Date,"now").mockReturnValue(Date.parse("2026-11-14T10:30:00Z"));localStorage.clear();eastAsiaSettingsStore.reset();zhufangSettingsStore.reset();rpc.mockReset();natal.mockReset();natal.mockResolvedValue({params:source.params,result:{chart:pure.chart}});rpc.mockResolvedValue(native.result);});
afterEach(()=>{cleanup();vi.restoreAllMocks();});

describe("3.14 East Asian pages",()=>{
  it("routes both new client-owned modules through the existing Other menu",()=>{
    const tabs=TECHNIQUE_MENU.find(x=>x.id==="mingother")!.subtabs!;
    expect(tabs).toEqual(expect.arrayContaining([expect.objectContaining({id:"dongya",kind:"dongya"}),expect.objectContaining({id:"zhufang",kind:"zhufang"})]));
    expect(isClientComputedKind("dongya")).toBe(true);expect(isClientComputedKind("zhufang")).toBe(true);
  });
  it("renders all six diagrams and complete reference tables while year and tab changes reuse natal positions",async()=>{
    render(<EastAsiaPanel chart={source}/>);
    expect(screen.getAllByRole("tab")).toHaveLength(6);
    expect(screen.getByRole("table",{name:"藏历藏占"})).toHaveTextContent("1989 年 11 月 5 日");
    await waitFor(()=>expect(natal).toHaveBeenCalledTimes(1));
    const tables=[["蒙古","蒙古 Zurkhai"],["算命学","算命学三柱"],["九星","九星气学"],["洛书","洛书流年"],["易卦","易卦星盘"]];
    for(const [tab,table] of tables){fireEvent.click(screen.getByRole("tab",{name:tab}));expect(await screen.findByRole("table",{name:table})).toBeInTheDocument();expect(screen.getByRole("img",{name:new RegExp(tab)})).toBeInTheDocument();}
    fireEvent.click(screen.getByRole("button",{name:"下一年"}));
    expect(screen.getByRole("spinbutton",{name:"流年"})).toHaveValue(2027);
    fireEvent.click(screen.getByRole("button",{name:"回今年"}));
    expect(screen.getByRole("spinbutton",{name:"流年"})).toHaveValue(2026);
    expect(natal).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(eastAsiaSettingsStore.key)).not.toMatch(/1990|flowYear|latitude/);
  });
  it("keeps five local calendars usable when natal fails, and retry restores only the current I-Ching source",async()=>{
    natal.mockRejectedValueOnce(Error("natal offline"));
    render(<EastAsiaPanel chart={source}/>);
    await screen.findByText(/natal offline/);
    expect(screen.getByRole("table",{name:"藏历藏占"})).toHaveTextContent("1989 年");
    fireEvent.click(screen.getByRole("tab",{name:"易卦"}));
    expect(screen.queryByRole("table",{name:"易卦星盘"})).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button",{name:"重试本命"}));
    expect(await screen.findByRole("table",{name:"易卦星盘"})).toHaveTextContent("太阳");
  });
});

describe("东亚与诸方时地传导",()=>{
  it.each([["东亚","dongya",EastAsiaPanel],["诸方","zhufang",ZhufangPanel]])("%s 连续编辑立即提交实际时刻",(label,kind,Panel)=>{
    const submit=vi.fn();
    render(<Panel chart={{...source,kind}} onRecalculate={submit}/>);
    fireEvent.click(screen.getByRole("button",{name:`${label}时间`}));
    chooseSelectValue("分钟","5");
    chooseSelectValue("分钟","6");
    expect(submit).toHaveBeenCalledTimes(2);
    expect(submit.mock.calls[0][0]).toMatchObject({time:"12:05:00",zone:"+08:00",latitude:30,longitude:120});
    expect(submit.mock.calls[1][0]).toMatchObject({time:"12:06:00",zone:"+08:00",latitude:30,longitude:120});
  });
  it("诸方旧时刻的迟到响应不会覆盖新时刻",async()=>{
    const old=deferred(),next=deferred();rpc.mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
    render(<ZhufangPanel chart={{...source,kind:"zhufang"}}/>);
    fireEvent.click(screen.getByRole("tab",{name:"人类图"}));
    await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button",{name:"诸方时间"}));
    chooseSelectValue("分钟","5");
    await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(2));
    await act(async()=>next.resolve(native.result));
    expect(screen.getByRole("table",{name:"人类图要点"})).toHaveTextContent("生产者");
    const obsolete=structuredClone(native.result);obsolete.humanDesign.type="过期类型";
    await act(async()=>old.resolve(obsolete));
    expect(screen.getByRole("table",{name:"人类图要点"})).toHaveTextContent("生产者");
    expect(screen.getByRole("table",{name:"人类图要点"})).not.toHaveTextContent("过期类型");
  });
});

describe("3.14 miscellaneous arts pages",()=>{
  it("shows all four views, comparison constants, thirteen point pairs, and spirit scores",async()=>{
    render(<ZhufangPanel chart={{...source,kind:"zhufang"}}/>);
    expect(screen.getByRole("table",{name:"玛雅历"})).toHaveTextContent("12.18.16.12.10");
    expect(within(screen.getByRole("table",{name:"关联常数对照"})).getAllByRole("row")).toHaveLength(4);
    fireEvent.click(screen.getByRole("tab",{name:"十三月亮历"}));
    expect(screen.getByRole("table",{name:"十三月亮历"})).toHaveTextContent("Kin");
    fireEvent.click(screen.getByRole("tab",{name:"人类图"}));
    expect(await screen.findByRole("table",{name:"人类图要点"})).toHaveTextContent("生产者");
    expect(within(screen.getByRole("table",{name:"个人与设计"})).getAllByRole("row")).toHaveLength(14);
    fireEvent.click(screen.getByRole("tab",{name:"灵名字母"}));
    expect(screen.getByRole("table",{name:"灵名宫主评分"})).toHaveTextContent("11");
    fireEvent.click(screen.getByRole("combobox",{name:"玛雅历关联常数"}));chooseOpenOption("584285");
    await waitFor(()=>expect(zhufangSettingsStore.read().mayanCorrelation).toBe(584285));
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("clears obsolete native results immediately and ignores requests that finish after a source switch",async()=>{
    const old=deferred(),next=deferred();rpc.mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
    const {rerender}=render(<ZhufangPanel chart={{...source,kind:"zhufang"}}/>);
    fireEvent.click(screen.getByRole("tab",{name:"人类图"}));
    await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(1));
    rerender(<ZhufangPanel chart={{...source,kind:"zhufang",params:{...source.params,date:"2000/01/01"}}}/>);
    expect(screen.queryByRole("table",{name:"人类图要点"})).not.toBeInTheDocument();
    await act(async()=>old.resolve(native.result));
    expect(screen.queryByRole("table",{name:"人类图要点"})).not.toBeInTheDocument();
    await act(async()=>next.resolve(native.result));
    expect(screen.getByRole("table",{name:"人类图要点"})).toHaveTextContent("生产者");
  });
  it("starts no hidden request and allows manual retry while preserving the two local calendars",async()=>{
    rpc.mockRejectedValueOnce(Error("native offline"));
    const {rerender}=render(<TechniqueVisibility.Provider value={false}><ZhufangPanel chart={{...source,kind:"zhufang"}}/></TechniqueVisibility.Provider>);
    expect(rpc).not.toHaveBeenCalled();
    rerender(<TechniqueVisibility.Provider value={true}><ZhufangPanel chart={{...source,kind:"zhufang"}}/></TechniqueVisibility.Provider>);
    await screen.findByText(/native offline/);
    expect(screen.getByRole("table",{name:"玛雅历"})).toHaveTextContent("12.18.16.12.10");
    fireEvent.click(screen.getByRole("button",{name:"重算诸方"}));
    fireEvent.click(screen.getByRole("tab",{name:"人类图"}));
    expect(await screen.findByRole("table",{name:"人类图要点"})).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});
