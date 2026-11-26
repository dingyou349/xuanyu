import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {
  VedicUnifiedPrashnaPanel,kpHousesByPlanet,kpJudgeInputs,moonLonOf,
} from "../src/renderers/vedic/VedicUnifiedPrashnaPanel";
import {invokeUniversalBackendRpc} from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge",()=>({
  invokeUniversalBackendRpc:vi.fn()
}));

/**
 * T10 印占卜卦三端点 + 年盘接线：
 *   india/prashna/segment（分段取用）/ judge（判词）/ timing（应期）+ india/tajaka（年度卡）四个端点
 * 全部经统一 RPC 取真值（桌面进程内 / 网页本地 service）；缺字段 / available:false / RPC 失败 → 各块显式「未取数」。
 */

const fields={date:"1987/9/4",time:"23:48:51",latitude:19.076,longitude:72.8777,
  indiaAyanamsa:"lahiri",hsys:0};
const params={zone:"+05:30"};

const sig=(b:number[],c:number[])=>({A:[],B:b,C:c,D:[],ranked:[...new Set([...b,...c])]});

function kpBlock(){
  const significators:Record<string,unknown>={
    Sun:sig([1],[5]),Moon:sig([4],[4]),Mars:sig([3],[1,8]),Mercury:sig([6],[3,6]),
    Jupiter:sig([9],[9,12]),Venus:sig([7],[2,11]),Saturn:sig([10],[10,11]),
    Rahu:sig([5],[]),Ketu:sig([11],[]),
  };
  return {
    available:true,number:127,targetLon:123.85,matter:"marriage",primaryHouse:7,
    cuspalSubLords:Array.from({length:12},(_,i)=>({
      house:i+1,cuspLon:i*30,nakIndex:i+1,starLord:"Mars",subLord:i===6?"Venus":"Moon",
    })),
    significators,
    nodeProxy:{Rahu:{basis:"conjunct",houses:[5]},Ketu:{basis:"conjunct",houses:[11]}},
    rulingPlanets:{set:["Mars","Venus","Jupiter"],
      components7:["lagnaSignLord","lagnaNakLord","moonSignLord","moonNakLord","weekdayLord","lagnaSubLord","moonSubLord"]},
    // 月宿 index=11 / progress=0.25 → 月亮黄经 = (10+0.25)×(360/27)
    dashaPath:{available:true,seedLord:"Venus",
      moonNakshatra:{index:11,progress:0.25,name:"Magha",lord:"Ketu"},
      levels:[{level:1,levelName:"Maha",periods:[{},{}]}]},
    timingWindows:[{lord:"Mars",start:"2026-10-11 12:34",end:"2026-10-12 13:00",score:2.5}],
    judgement:{verdict:"favorable"},
  };
}

function fullResult(overrides:Record<string,unknown>={}){
  return {
    available:true,questionTime:"2026-10-11 12:34:00",matter:"marriage",
    schools:["kp","parashari","tajika"],
    kp:kpBlock(),
    parashari:{available:true,lagna:{sign:"Sagittarius",signLabel:"射手"},
      moon:{nakshatra:{name:"Chitra",index:11,progress:0.25},tithi:{name:"Pratipada"}},
      taraBala:{label:"危宿"},chandraBala:{house:7}},
    tajika:{available:true,lagnaLord:"Jupiter",karyaLord:"Mercury",
      ithasala:{type:"Ithasala",aspect:"trine"},saham:{key:"vivaha",lon:121.12}},
    ...overrides,
  };
}

const SEGMENT={
  ResultCode:0,
  Result:{available:true,targetLon:123.85,segment:{index:127,signNo:5,nakIndex:10,nakName:"Magha",
    starLord:"Ketu",subLord:"Venus",startLon:123.5,endLon:124.2,widthDeg:0.7}},
};
const JUDGE={
  ResultCode:0,
  Result:{available:true,matter:"marriage",label:"婚姻",verdict:"favorable",primaryHouse:7,
    houses:[2,7,11],negation:[1,6,10],hit:[7],negationHit:[],
    chain:["主判宫 = 第 7 宫(婚姻;可手改)","第 7 宫 CSL = Venus","结论:成(命中事项宫组且无阻碍)"],
    cslSigTiers:{A:[7],B:[2],C:[11],D:[]}},
};
const TIMING={
  ResultCode:0,
  Result:{path:{available:true,seedLord:"Venus",yearLengthDays:365.25,
    levels:[{level:1,levelName:"Maha",periods:[{},{}]}]},
    timingWindows:[{level:1,levelName:"Maha",lord:"Venus",start:"2026-10-11 12:34",
      end:"2027-01-01 00:00",active:true,score:3.1,reasons:["窗主 Venus ∈ RP"]}]},
};
const TAJAKA={
  ResultCode:0,
  Result:{available:true,tajakaYear:2026,annualType:"varsha",ageCompleted:39,dayBirth:true,
    annualLagnaSign:"Leo",yearLord:"Jupiter",
    muntha:{sign:"Sagittarius",lord:"Jupiter",houseFromNatalLagna:3},
    sahams:{vivaha:121.12,putra:88.4},
    yogas:{position:[],pairwise:[],higher:[],catalog:[]},
    dasas:[{}],
    tripatakiNak:{available:true,baseNak:"Chitra"}},
};

type Router=(endpoint:string,payload:any)=>any;

function route(handler:Router){
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (endpoint:string,payload:any)=>
    handler(endpoint,payload));
}

function enterAndSubmit(){
  fireEvent.change(screen.getByLabelText("Prashna 冻结问事时刻"),{target:{value:"2026-10-11T12:34"}});
  fireEvent.change(screen.getByLabelText("Prashna 事项"),{target:{value:"marriage"}});
  fireEvent.click(screen.getByRole("button",{name:"计算统一 Prashna"}));
}

beforeEach(()=>{vi.clearAllMocks();});
afterEach(cleanup);

describe("Prashna 三段式端点（segment / judge / timing）",()=>{
  it("命中：三段分别调原生端点并按真实字段渲染（分段行 / 判词判链 / 应期窗口）",async()=>{
    route((endpoint)=>{
      if(endpoint==="india/prashna/full") return {ResultCode:0,Result:fullResult(),completePrashnaAvailable:true};
      if(endpoint==="india/prashna/segment") return SEGMENT;
      if(endpoint==="india/prashna/judge") return JUDGE;
      if(endpoint==="india/prashna/timing") return TIMING;
      throw new Error(`unexpected endpoint ${endpoint}`);
    });
    render(<VedicUnifiedPrashnaPanel fields={fields} chartParams={params}/>);
    enterAndSubmit();

    // ① 分段：真实 Star/Sub Lord 与黄经区间
    const seg=await screen.findByLabelText("Prashna 分段取用（原生 segment 端点）");
    await waitFor(()=>expect(seg.textContent).toContain("Ketu"));
    expect(seg.textContent).toContain("Venus");
    expect(seg.textContent).toContain("123.500000° – 124.200000°");
    expect(seg.textContent).toContain("123.850000°");
    expect(vi.mocked(invokeUniversalBackendRpc)).toHaveBeenCalledWith("india/prashna/segment",
      expect.objectContaining({number:127,prashnaNumber:127}));

    // ② 判词：主判宫/结论/判链/A~D 分层；输入取自 full 的 kp 段真实 CSL
    const judge=await screen.findByLabelText("Prashna 判词（原生 judge 端点）");
    await waitFor(()=>expect(judge.textContent).toContain("favorable"));
    expect(judge.textContent).toContain("第 7 宫 CSL = Venus");
    expect(judge.textContent).toContain("A=7");
    expect(vi.mocked(invokeUniversalBackendRpc)).toHaveBeenCalledWith("india/prashna/judge",
      expect.objectContaining({matter:"marriage",primaryCslHouses:[7,2,11],primaryHouse:7}));

    // ③ 应期：窗口真值 + 打分输入全部来自原生返回（RP / 事项宫组 / 宫位图 / 月宿反解）
    const timing=await screen.findByLabelText("Prashna 应期（原生 timing 端点）");
    await waitFor(()=>expect(timing.textContent).toContain("Venus"));
    expect(timing.textContent).toContain("3.10");
    expect(timing.textContent).toContain("窗主 Venus ∈ RP");
    const timingCall=(vi.mocked(invokeUniversalBackendRpc).mock.calls as any[])
      .find((call)=>call[0]==="india/prashna/timing");
    expect(timingCall).toBeTruthy();
    expect(timingCall[1].rulingPlanets).toEqual(["Mars","Venus","Jupiter"]);
    expect(timingCall[1].matterHouses).toEqual([2,7,11]);
    expect(timingCall[1].housesByPlanet.Venus).toEqual([2,7,11]);
    expect(timingCall[1].housesByPlanet.Rahu).toEqual([5]);
    expect(Math.abs(timingCall[1].moonLon-10.25*(360/27))).toBeLessThan(1e-9);
    expect(timingCall[1].questionTime).toBe("2026-10-11 12:34:00");
  });

  it("缺字段：kp 段缺失（未勾 KP）→ judge/timing 显式未取数说明缺什么，segment 照常取数",async()=>{
    route((endpoint)=>{
      if(endpoint==="india/prashna/full") return {ResultCode:0,completePrashnaAvailable:true,
        Result:fullResult({schools:["tajika"],kp:undefined,parashari:undefined,
          tajika:{available:true,lagnaLord:"Jupiter",karyaLord:"Mercury"}})};
      if(endpoint==="india/prashna/segment") return SEGMENT;
      throw new Error(`unexpected endpoint ${endpoint}`);
    });
    render(<VedicUnifiedPrashnaPanel fields={fields} chartParams={params}/>);
    fireEvent.change(screen.getByLabelText("Prashna 冻结问事时刻"),{target:{value:"2026-10-11T12:34"}});
    fireEvent.click(screen.getByRole("checkbox", { name: "KP 问数" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Parāśarī 问时" }));
    fireEvent.click(screen.getByRole("button",{name:"计算统一 Prashna"}));
    const judge=await screen.findByLabelText("Prashna 判词（原生 judge 端点）");
    await waitFor(()=>expect(judge.textContent).toContain("未取数"));
    expect(judge.textContent).toContain("primaryHouse");
    const timing=await screen.findByLabelText("Prashna 应期（原生 timing 端点）");
    expect(timing.textContent).toContain("未取数");
    expect(timing.textContent).toContain("事项宫组");
    // 不因缺 kp 而调用 judge/timing（不猜、不空跑）
    const endpoints=(vi.mocked(invokeUniversalBackendRpc).mock.calls as any[]).map((c)=>c[0]);
    expect(endpoints).not.toContain("india/prashna/judge");
    expect(endpoints).not.toContain("india/prashna/timing");
  });

  it("available:false 分支：分段/判词/应期路径三处都有显式文案",async()=>{
    route((endpoint)=>{
      if(endpoint==="india/prashna/full") return {ResultCode:0,Result:fullResult(),completePrashnaAvailable:true};
      if(endpoint==="india/prashna/segment") return {ResultCode:0,Result:{available:false,segment:null,targetLon:null}};
      if(endpoint==="india/prashna/judge") return {ResultCode:0,Result:{available:false,reason:"unknown_matter"}};
      if(endpoint==="india/prashna/timing") return {ResultCode:0,Result:{
        path:{available:false,reason:"missing_moon_or_time"},timingWindows:[]}};
      throw new Error(`unexpected endpoint ${endpoint}`);
    });
    render(<VedicUnifiedPrashnaPanel fields={fields} chartParams={params}/>);
    enterAndSubmit();
    const seg=await screen.findByLabelText("Prashna 分段取用（原生 segment 端点）");
    await waitFor(()=>expect(seg.textContent).toContain("分段不可用（available:false）"));
    const judge=screen.getByLabelText("Prashna 判词（原生 judge 端点）");
    await waitFor(()=>expect(judge.textContent).toContain("判词不可用（available:false：unknown_matter）"));
    const timing=screen.getByLabelText("Prashna 应期（原生 timing 端点）");
    await waitFor(()=>expect(timing.textContent).toContain("应期路径不可用（available:false：missing_moon_or_time）"));
  });

  it("RPC 失败：该块显式失败原因且不渲染任何推测值",async()=>{
    route((endpoint)=>{
      if(endpoint==="india/prashna/full") return {ResultCode:0,Result:fullResult(),completePrashnaAvailable:true};
      if(endpoint==="india/prashna/segment") return SEGMENT;
      if(endpoint==="india/prashna/judge") return JUDGE;
      if(endpoint==="india/prashna/timing") throw new Error("Swiss Ephemeris: sepl_18.se1 missing");
      throw new Error(`unexpected endpoint ${endpoint}`);
    });
    render(<VedicUnifiedPrashnaPanel fields={fields} chartParams={params}/>);
    enterAndSubmit();
    const timing=await screen.findByLabelText("Prashna 应期（原生 timing 端点）");
    await waitFor(()=>expect(timing.textContent).toContain("调用失败"));
    expect(timing.textContent).toContain("sepl_18.se1 missing");
    expect(timing.textContent).not.toContain("窗主");
  });

  it("网页服务失败：问事与年盘均如实上屏，不构造示例盘",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error(
      "[TauriBridge] 本地预测服务不可达：Failed to fetch"));
    render(<VedicUnifiedPrashnaPanel fields={fields} chartParams={params}/>);
    enterAndSubmit();
    expect((await screen.findByRole("alert")).textContent).toContain("本地预测服务不可达");
    expect(vi.mocked(invokeUniversalBackendRpc)).toHaveBeenCalledWith(
      "india/prashna/full",expect.any(Object));
    fireEvent.click(screen.getByRole("button",{name:"计算年度 Tajaka 年盘"}));
    expect(await screen.findByText(/india\/tajaka 调用失败/)).toBeTruthy();
    expect(vi.mocked(invokeUniversalBackendRpc)).toHaveBeenCalledWith(
      "india/tajaka",expect.any(Object));
  });
});

describe("Tajaka 年度卡（india/tajaka）",()=>{
  it("命中：按本命参数调原生端点，并按真实字段渲染年主/年盘上升/Muntha/各段",async()=>{
    route((endpoint,payload)=>{
      if(endpoint==="india/tajaka"){
        expect(payload).toMatchObject({date:"1987/9/4",lat:19.076,lon:72.8777,zone:"+05:30"});
        return TAJAKA;
      }
      if(endpoint==="india/prashna/full") return {ResultCode:0,Result:fullResult(),completePrashnaAvailable:true};
      if(endpoint==="india/prashna/segment") return SEGMENT;
      if(endpoint==="india/prashna/judge") return JUDGE;
      if(endpoint==="india/prashna/timing") return TIMING;
      throw new Error(`unexpected endpoint ${endpoint}`);
    });
    render(<VedicUnifiedPrashnaPanel fields={fields} chartParams={params}/>);
    fireEvent.click(screen.getByRole("button",{name:"计算年度 Tajaka 年盘"}));
    const card=await screen.findByLabelText("Tajaka 年度卡结果");
    expect(card.textContent).toContain("Jupiter");
    expect(card.textContent).toContain("Leo");
    expect(card.textContent).toContain("Sagittarius");
    expect(card.textContent).toContain("第 3 宫");
    expect(card.textContent).toContain("2026");
    expect(card.textContent).toContain("已返回 2 项");
    expect(card.textContent).toContain("Chitra");
  });

  it("端点报错（如年度 Tajaka 不适用本请求）→ 显式失败原因，不画示例年盘",async()=>{
    route((endpoint)=>{
      if(endpoint==="india/tajaka") throw new Error("Native Tajaka is unavailable for this request");
      throw new Error(`unexpected endpoint ${endpoint}`);
    });
    render(<VedicUnifiedPrashnaPanel fields={fields} chartParams={params}/>);
    fireEvent.click(screen.getByRole("button",{name:"计算年度 Tajaka 年盘"}));
    const alert=await screen.findByRole("alert");
    expect(alert.textContent).toContain("india/tajaka 调用失败");
    expect(alert.textContent).toContain("Native Tajaka is unavailable");
    expect(screen.queryByLabelText("Tajaka 年度卡结果")).toBeNull();
  });

  it("年盘缺字段：逐项「未取数」，不补值",async()=>{
    route((endpoint)=>{
      if(endpoint==="india/tajaka") return {ResultCode:0,Result:{available:true,tajakaYear:2026}};
      throw new Error(`unexpected endpoint ${endpoint}`);
    });
    render(<VedicUnifiedPrashnaPanel fields={fields} chartParams={params}/>);
    fireEvent.click(screen.getByRole("button",{name:"计算年度 Tajaka 年盘"}));
    const card=await screen.findByLabelText("Tajaka 年度卡结果");
    expect(card.textContent).toContain("未取数");
    expect(card.textContent).not.toContain("undefined");
  });
});

describe("三段式输入还原（纯函数，便于复核口径）",()=>{
  it("kpJudgeInputs 取主判宫与 CSL 分层指示宫；缺段给出具体原因",()=>{
    expect(kpJudgeInputs(kpBlock())).toEqual({primaryHouse:7,cslHouses:[7,2,11]});
    expect(kpJudgeInputs(undefined)).toEqual({reason:"kp 段缺 primaryHouse（主判宫）"});
    expect(kpJudgeInputs({primaryHouse:7})).toEqual({reason:"kp 段缺 cuspalSubLords（十二宫 CSL）"});
  });

  it("kpHousesByPlanet 还原「本宫 ∪ 落宫」（罗计并入 nodeProxy 代理宫）",()=>{
    const byPlanet=kpHousesByPlanet(kpBlock())!;
    expect(byPlanet.Venus).toEqual([2,7,11]);
    expect(byPlanet.Mars).toEqual([1,3,8]);
    expect(byPlanet.Rahu).toEqual([5]);
    expect(byPlanet.Ketu).toEqual([11]);
    expect(kpHousesByPlanet({})).toBeNull();
  });

  it("moonLonOf 为 nakshatra_from_lon 的逆运算；缺 index/progress 返回 null",()=>{
    expect(moonLonOf({index:11,progress:0.25})).toBeCloseTo(10.25*(360/27),10);
    expect(moonLonOf({index:0,progress:0.2})).toBeNull();
    expect(moonLonOf({index:27,progress:2})).toBeNull();
    expect(moonLonOf({name:"Chitra"})).toBeNull();
  });
});
