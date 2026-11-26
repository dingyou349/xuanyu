import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {VedicKpHoraryPanel} from "../src/renderers/vedic/VedicKpHoraryPanel";
import {invokeUniversalBackendRpc} from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge",()=>({
  invokeUniversalBackendRpc:vi.fn()
}));
const fields={indiaAyanamsa:"lahiri",latitude:19.076,longitude:72.8777};
const chartParams={zone:"+05:30"};
// Numbers are from the real Windows StarQue Prashna original oracle case "number-1".
// UI-only stub: active periods and candidate windows below are copied from
// independent original number-1 output. The remaining eight siblings in each
// level are inert rendering placeholders, NOT a mathematical golden oracle.
const sourceActive=[
  ["Maha","Mars","2022-07-27 18:28","2029-07-27 12:28","2022-07-27T18:28:55.663326","2029-07-27T12:28:55.663326"],
  ["Antar","Mercury","2026-01-26 03:28","2027-01-23 08:25","2026-01-26T03:28:55.663326","2027-01-23T08:25:55.663326"],
  ["Pratyantar","Jupiter","2026-10-09 16:59","2026-11-27 00:02","2026-10-09T16:59:18.163326","2026-11-27T00:02:54.163326"],
  ["Sookshma","Jupiter","2026-10-09 16:59","2026-10-16 03:31","2026-10-09T16:59:18.163326","2026-10-16T03:31:46.963326"],
  ["Prana","Saturn","2026-10-10 13:35","2026-10-11 14:03","2026-10-10T13:35:38.003326","2026-10-11T14:03:46.563326"]
];
const sourceDashaUI={
  available:true,seedLord:"Mars",yearLengthDays:365.25,moonNakshatra:{},
  levels:sourceActive.map(([levelName,lord,start,end,startIso,endIso],i)=>({
    level:i+1,levelName,
    periods:Array.from({length:9},(_,j)=>({
      lord,start,end,startIso,endIso,...(j===0?{active:true}:{})
    }))
  }))
};
const sourceWindowUI=[
  {level:5,levelName:"Prana",lord:"Jupiter",
    start:"2026-10-09 16:59",end:"2026-10-10 13:35",active:false,
    score:2.5,reasons:["窗主 Jupiter ∈ RP"]},
  {level:5,levelName:"Prana",lord:"Mercury",
    start:"2026-10-11 14:03",end:"2026-10-12 11:57",active:false,
    score:2.5,reasons:["窗主 Mercury ∈ RP"]}
];
const original={
  available:true,number:1,targetLon:0.38888888888888895,
  dashaPath:sourceDashaUI,timingWindows:sourceWindowUI,
  cuspMode:"asc_driven_placidus",cuspAscMismatchDeg:null,
  kpFrame:{indiaAyanamsa:"krishnamurti",indiaHsys:3},ownHousesBasis:"cusp",
  cusps:[0.388889,32.20228,58.716436,83.742202,110.841646,143.063499,
    180.388889,212.20228,238.716436,263.742202,290.841646,323.063499],
  notes:["KP 框架强制:KP Ayanamsa + Placidus(与页面岁差选择解耦)"],
  invariantCslMatchesSegment:true,
  vara:{civil:"Sun",sunrise:"Sun",basisUsed:"sunrise",
    note:"日界=日出;民用日口径并列回显,二者不同时以日出为准"},
  rulingPlanets:{lagnaSignLord:"Jupiter",lagnaNakLord:"Venus",
    moonSignLord:"Venus",moonNakLord:"Mars",weekdayLord:"Sun",
    lagnaSubLord:"Venus",moonSubLord:"Mercury",
    set:["Jupiter","Venus","Mars","Sun","Mercury"],
    components7:["lagnaSignLord","lagnaNakLord","moonSignLord",
      "moonNakLord","weekdayLord","lagnaSubLord","moonSubLord"]},
  segment:{starLord:"Ketu",subLord:"Ketu"},
  // Exact CSL rows exported by original webindiasrv.py for number-1.
  // Original frozen number-1 Prashna service output, nine-graha A/B/C/D rankings.
  significators:{
    Sun:{A:[1,4,8,9],B:[6],C:[6],D:[],ranked:[1,4,8,9,6]},
    Moon:{A:[1,4,8,9],B:[7],C:[5],D:[],ranked:[1,4,8,9,7,5]},
    Mars:{A:[11,12],B:[4],C:[1,8,9],D:[5,6,7,11],ranked:[11,12,4,1,8,9,5,6,7]},
    Mercury:{A:[11],B:[7],C:[4],D:[5,10],ranked:[11,7,4,5,10]},
    Jupiter:{A:[4,7],B:[5],C:[10],D:[],ranked:[4,7,5,10]},
    Venus:{A:[11],B:[7],C:[2,3,7],D:[],ranked:[11,7,2,3]},
    Saturn:{A:[11,12],B:[12],C:[11,12],D:[1,4,8,9],ranked:[11,12,1,4,8,9]},
    Rahu:{A:[1,4,8,9],B:[11],C:[],D:[2,3,4,7],ranked:[1,4,8,9,11,2,3,7]},
    Ketu:{A:[5],B:[5],C:[],D:[],ranked:[5]}
  },
  nodeProxy:{
    Rahu:{basis:"signLord",houses:[11,12]},
    Ketu:{basis:"signLord",houses:[6]}
  },
  judgement:{available:true,matter:"general",label:"通用(不裁决)",
    verdict:"undetermined",primaryHouse:1,
    chain:["通用问事不设宫组,不作成否裁决","第 1 宫 CSL = Ketu"],
    cslSigTiers:{A:[5],B:[5],C:[],D:[]}},
  cuspalSubLords:[
    [0.38888892231287286,"Ketu","Ketu"],
    [32.20227985923161,"Sun","Jupiter"],
    [58.71643603546113,"Mars","Saturn"],
    [83.74220239491605,"Jupiter","Saturn"],
    [110.84164579946089,"Mercury","Venus"],
    [143.06349935393865,"Venus","Saturn"],
    [180.38888892231287,"Mars","Mercury"],
    [212.2022798592316,"Jupiter","Rahu"],
    [238.71643603546113,"Mercury","Saturn"],
    [263.74220239491603,"Venus","Saturn"],
    [290.8416457994609,"Moon","Venus"],
    [323.06349935393865,"Jupiter","Saturn"]
  ].map(([cuspLon,starLord,subLord],i)=>({house:i+1,cuspLon,starLord,subLord}))
};
afterEach(cleanup);
beforeEach(()=>{vi.clearAllMocks();});

describe("KP 星阙问数宫始原生服务消费",()=>{
  it("问数与冻结问时实时透传且渲染原版十二宫始",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:original,completePrashnaAvailable:false
    });
    render(<VedicKpHoraryPanel fields={fields} chartParams={chartParams}/>);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"),{
      target:{value:"2026-10-11T12:34"}});
    fireEvent.change(screen.getByLabelText("KP 问数"),{target:{value:"1"}});
    fireEvent.click(screen.getByRole("button",{name:"计算 KP 十二宫始"}));
    const result=await screen.findByLabelText("原生 KP 十二宫始");
    expect(result.querySelectorAll(":scope > ol > li")).toHaveLength(12);
    expect(result.textContent).toContain("32.202280");
    const csl=screen.getByRole("table",{name:"KP 问事十二宫 CSL"});
    expect(csl.querySelectorAll("tbody tr")).toHaveLength(12);
    expect(csl.textContent).toContain("32.20227986");
    expect(result.textContent).toContain("问数子主星与第一宫 CSL：一致");
    expect(screen.getByRole("table",{name:"KP 九曜 Significator"}).querySelectorAll("tbody tr")).toHaveLength(9);
    expect(screen.getByLabelText("KP CSL 问事裁决").textContent).toContain("第 1 宫 CSL = Ketu");
    const rp=screen.getByLabelText("KP 日出星期主星与七项 Ruling Planets");
    expect(rp.textContent).toContain("最近日出曜日：Sun");
    expect(rp.textContent).toContain("lagnaSubLord");
    expect(rp.textContent).toContain("Jupiter、Venus、Mars、Sun、Mercury");
    const dasha=screen.getByLabelText("KP 问事五层 Vimshottari 运期");
    expect(dasha.querySelectorAll("details")).toHaveLength(5);
    expect(dasha.textContent).toContain("Prana");
    expect(dasha.textContent).toContain("Saturn");
    const timing=screen.getByLabelText("KP 问事应期候选窗口");
    expect(timing.querySelectorAll("ol li")).toHaveLength(2);
    expect(timing.textContent).toContain("2026-10-11 14:03");
    expect(timing.textContent).toContain("窗主 Mercury ∈ RP");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/kp-cusps",
      expect.objectContaining({
        prashnaTime:"2026-10-11 12:34:00",prashnaNumber:1,
        prashnaCuspMode:"asc_driven_placidus",
        indiaAyanamsa:"lahiri",lat:19.076,lon:72.8777,zone:"+05:30"
      }));
  });
  it("事项和自选主判宫变化进入原生 RPC，不保留旧判事链",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:original,completePrashnaAvailable:false
    });
    render(<VedicKpHoraryPanel fields={fields} chartParams={chartParams}/>);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"),{
      target:{value:"2026-10-11T12:34"}});
    fireEvent.change(screen.getByLabelText("KP 问事主题"),{target:{value:"marriage"}});
    fireEvent.change(screen.getByLabelText("KP 主判宫"),{target:{value:"7"}});
    fireEvent.click(screen.getByRole("button",{name:"计算 KP 十二宫始"}));
    await screen.findByLabelText("原生 KP 十二宫始");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/kp-cusps",
      expect.objectContaining({prashnaMatter:"marriage",prashnaPrimaryHouse:7}));
    fireEvent.change(screen.getByLabelText("KP 问事主题"),{target:{value:"wealth"}});
    expect(screen.queryByLabelText("KP CSL 问事裁决")).toBeNull();
  });
  it("运年长度透传 Rust 且变动后清空旧应期",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:original,completePrashnaAvailable:false
    });
    render(<VedicKpHoraryPanel fields={fields} chartParams={chartParams}/>);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"),{
      target:{value:"2026-10-11T12:34"}});
    fireEvent.change(screen.getByLabelText("KP 运年长度"),{target:{value:"360"}});
    fireEvent.click(screen.getByRole("button",{name:"计算 KP 十二宫始"}));
    await screen.findByLabelText("KP 问事应期候选窗口");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/kp-cusps",
      expect.objectContaining({dashaYearLength:360}));
    fireEvent.change(screen.getByLabelText("KP 运年长度"),{target:{value:"365.25"}});
    expect(screen.queryByLabelText("KP 问事应期候选窗口")).toBeNull();
  });
  it("五层运期缺失时拒绝构造占位预测应期",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{...original,dashaPath:null},completePrashnaAvailable:false
    });
    render(<VedicKpHoraryPanel fields={fields} chartParams={chartParams}/>);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"),{
      target:{value:"2026-10-11T12:34"}});
    fireEvent.click(screen.getByRole("button",{name:"计算 KP 十二宫始"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("宫始无效"));
    expect(screen.queryByLabelText("KP 问事应期候选窗口")).toBeNull();
  });
  it("CSL 字段缺失时立即拒绝显示看似完整的结果",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{...original,cuspalSubLords:[]},completePrashnaAvailable:false
    });
    render(<VedicKpHoraryPanel fields={fields} chartParams={chartParams}/>);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"),{
      target:{value:"2026-10-11T12:34"}});
    fireEvent.click(screen.getByRole("button",{name:"计算 KP 十二宫始"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("宫始无效"));
    expect(screen.queryByLabelText("原生 KP 十二宫始")).toBeNull();
  });
  it("排名窗口结构不完整时拒绝展示无依据的评分",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{...original,timingWindows:[{level:5,lord:"Mars",score:5}]},
      completePrashnaAvailable:false
    });
    render(<VedicKpHoraryPanel fields={fields} chartParams={chartParams}/>);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"),{
      target:{value:"2026-10-11T12:34"}});
    fireEvent.click(screen.getByRole("button",{name:"计算 KP 十二宫始"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("宫始无效"));
    expect(screen.queryByLabelText("KP 问事应期候选窗口")).toBeNull();
  });
  it("原生日出曜日缺失时不能借民用日星期冒充完整 RP",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{...original,vara:null},completePrashnaAvailable:false
    });
    render(<VedicKpHoraryPanel fields={fields} chartParams={chartParams}/>);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"),{
      target:{value:"2026-10-11T12:34"}});
    fireEvent.click(screen.getByRole("button",{name:"计算 KP 十二宫始"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("宫始无效"));
    expect(screen.queryByLabelText("KP 日出星期主星与七项 Ruling Planets")).toBeNull();
  });
  it("Significator 响应缺九曜时拒绝展示并报错",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{...original,significators:{Sun:original.significators.Sun}},
      completePrashnaAvailable:false
    });
    render(<VedicKpHoraryPanel fields={fields} chartParams={chartParams}/>);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"),{
      target:{value:"2026-10-11T12:34"}});
    fireEvent.click(screen.getByRole("button",{name:"计算 KP 十二宫始"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("宫始无效"));
    expect(screen.queryByLabelText("KP 九曜 Significator")).toBeNull();
  });
  it("网页本地服务不可达时如实上屏，不构造虚构分宫",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error(
      "[TauriBridge] 本地预测服务不可达（india/prashna/kp-cusps）：Failed to fetch"));
    render(<VedicKpHoraryPanel fields={fields} chartParams={chartParams}/>);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"),{
      target:{value:"2026-10-11T12:34"}});
    fireEvent.click(screen.getByRole("button",{name:"计算 KP 十二宫始"}));
    expect((await screen.findByRole("alert")).textContent)
      .toContain("本地预测服务不可达");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/kp-cusps",
      expect.objectContaining({prashnaNumber:127}));
  });
  it("后端缺少十二宫始立即报错，不渲染不完整的数据",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{...original,cusps:[0,30]},completePrashnaAvailable:false
    });
    render(<VedicKpHoraryPanel fields={fields} chartParams={chartParams}/>);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"),{
      target:{value:"2026-10-11T12:34"}});
    fireEvent.click(screen.getByRole("button",{name:"计算 KP 十二宫始"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("宫始无效"));
    expect(screen.queryByLabelText("原生 KP 十二宫始")).toBeNull();
  });
});
