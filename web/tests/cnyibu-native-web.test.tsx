import React from "react";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {act,cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";

/**
 * 网页端 /predict/native 真实取数验收。
 *
 * 五个面板在浏览器（非 Tauri）下必须 POST 同源 `/api/v1/predict/native`，
 * endpoint / params 与桌面 universal_backend_rpc 逐字段一致；回包按
 * `{ResultCode, Result, complete*Available}` 生产信封解包，失败显式「未取数」。
 */
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:vi.fn(()=>false),
 invokeUniversalBackendRpc:vi.fn(),
}));

import {CetianNatalPanel} from "../src/renderers/CetianNatalPanel";
import {CetianYiYuPanel} from "../src/renderers/CetianYiYuPanel";
import {FeiGongNativePanel} from "../src/renderers/FeiGongNativePanel";
import {GuiceCompleteSourcePanel} from "../src/renderers/GuiceCompleteSourcePanel";
import {OtherDivinationSourcePanel} from "../src/renderers/OtherDivinationSourcePanel";
import {isTauri,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
import {resolveTechniqueSnapshot} from "../src/ai/techniqueSnapshots";

const native=vi.mocked(invokeUniversalBackendRpc);
const fetchMock=vi.fn();
const reply=(body:unknown,status=200)=>Promise.resolve({
 ok:status>=200&&status<300,status,json:async()=>body,
} as Response);
const envelope=(Result:unknown,extra:Record<string,unknown>={})=>({
 ResultCode:0,Result,...extra,
});
function posted(call=0){
 const [url,init]=fetchMock.mock.calls[call] as [string,RequestInit];
 return {url,body:JSON.parse(String(init.body)) as Record<string,any>};
}
const palaces=Array.from({length:12},(_,i)=>({
 branch:i,name:["命宮","財帛宮","兄弟宮","田宅宮","男女宮","奴僕宮",
 "妻妾宮","疾厄宮","遷移宮","官祿宮","福德宮","相貌宮"][i],
 stars:[i===0?"紫微":"天庫"],aux_stars:[],da_xian_start:1+i*10,brightness:{}
}));
const fullChart={palaces,lunar_year:2000,lunar_month:2,lunar_day:20,hour_branch:6,
 lunar_year_stem:6,lunar_year_branch:4,ming_gong_branch:0,
 shen_gong_branch:4,ziwei_branch:11,wu_xing_ju:0,method:"book",
 yin_yang:"陽",sihua:{},star_flight:{},active_patterns:[],sanhe_groups:[[0,4,8]],
 solar_term_influence:"立春",missing_sections:[],
 coreChartAvailable:true,completeCetianAvailable:true,fullyCompleteCetianAvailable:true,
 requiresVerifiedLunarBirthInput:true,lunar_input_source:"verified_external",
 lunar_conversion_performed:false,solar_term_source:"input",
 star_order:"reverse",shen_gong_mode:"yizheng",daxian_mode:"yiyu",brightness_school:"yiyu",
 lunar_mode:"sxtwl",is_leap_month:false};
const chart={kind:"cetian-yiyu",name:"策天",params:{},result:{}} as any;

beforeEach(()=>{
 vi.resetAllMocks();
 localStorage.clear();
 vi.mocked(isTauri).mockReturnValue(false);
 vi.stubGlobal("fetch",fetchMock);
});
afterEach(()=>{
 cleanup();
 vi.unstubAllGlobals();
});

function fillCetian(){
 for(const [label,value]of [
  ["真实农历年","2000"],["真实农历月","2"],["真实农历日","20"],
  ["真实时辰地支（子=0…亥=11）","6"]
 ])fireEvent.change(screen.getByLabelText(label),{target:{value}});
}

describe("网页 /predict/native · 策天",()=>{
 it("完整命盘经生产信封取数并按真实字段渲染十二宫",async()=>{
  fetchMock.mockImplementation(async()=>reply(envelope(fullChart,{completeCetianAvailable:true})));
  const onComplete=vi.fn();
  render(<CetianNatalPanel onComplete={onComplete} onSourceDirty={()=>{}}/>);
  fillCetian();
  fireEvent.click(screen.getByText("按实测农历起完整命盘并回填断诀"));
  await waitFor(()=>expect(screen.getByLabelText("策天完整命盘")).toBeTruthy());

  const {url,body}=posted();
  expect(url).toBe("/api/v1/predict/native");
  expect(body.endpoint).toBe("mingother/cetian/full-chart");
  expect(body.params).toMatchObject({
   lunar_year:2000,lunar_month:2,lunar_day:20,hour_branch:6,
   method:"book",star_order:"reverse",shen_gong_mode:"yizheng",
   daxian_mode:"yiyu",brightness_school:"yiyu",gender:"男",
  });
  expect(onComplete).toHaveBeenCalledWith(fullChart);
  expect(screen.getByLabelText("策天完整命盘").textContent).toContain("命宫 子");
  expect(screen.getByLabelText("策天十二宫").textContent).toContain("紫微");
  // 网页不得假调桌面 universal 通道
  expect(native).not.toHaveBeenCalled();
 });

 it("移语子功能经网页端点取数，method 与真实参数同桌面一致",async()=>{
  fetchMock.mockImplementation(async()=>reply(envelope({ganzhi:"甲子",wuxing:"金"},{completeCetianAvailable:false})));
  render(<CetianYiYuPanel chart={chart}/>);
  fireEvent.change(screen.getByLabelText("出生年干（甲=0…癸=9）"),{target:{value:"0"}});
  fireEvent.change(screen.getByLabelText("出生年支（子=0…亥=11）"),{target:{value:"0"}});
  fireEvent.click(screen.getByText("执行规则实算"));
  await waitFor(()=>expect(screen.getByLabelText("策天原生输出").textContent).toContain("甲子"));

  const {body}=posted();
  expect(body.endpoint).toBe("mingother/cetian/yiyu");
  expect(body.method).toBe("compute_nayin");
  expect(body.params).toMatchObject({method:"compute_nayin",year_stem:0,year_branch:0});
  expect(native).not.toHaveBeenCalled();
 });

 it("HTTP 错误 / ResultCode 非 0 / 缺 Result / 残缺十二宫均 fail-closed",async()=>{
  fetchMock.mockImplementation(async()=>reply({code:"ENGINE_ERROR",message:"Rust 计算进程未启动"},503));
  const {unmount}=render(<CetianNatalPanel onComplete={()=>{}} onSourceDirty={()=>{}}/>);
  fillCetian();
  fireEvent.click(screen.getByText("按实测农历起完整命盘并回填断诀"));
  await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("Rust 计算进程未启动"));
  expect(screen.getByRole("alert").textContent).toContain("未取数");
  expect(screen.queryByLabelText("策天完整命盘")).toBeNull();
  unmount();

  fetchMock.mockImplementation(async()=>reply({ResultCode:-2,error:"full-chart 参数被拒绝"}));
  render(<CetianNatalPanel onComplete={()=>{}} onSourceDirty={()=>{}}/>);
  fillCetian();
  fireEvent.click(screen.getByText("按实测农历起完整命盘并回填断诀"));
  await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("ResultCode=-2"));
  expect(screen.getByRole("alert").textContent).toContain("full-chart 参数被拒绝");
  cleanup();

  fetchMock.mockImplementation(async()=>reply({ResultCode:0,completeCetianAvailable:false}));
  render(<CetianNatalPanel onComplete={()=>{}} onSourceDirty={()=>{}}/>);
  fillCetian();
  fireEvent.click(screen.getByText("按实测农历起完整命盘并回填断诀"));
  await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("缺少 Result"));
  expect(screen.queryByLabelText("策天完整命盘")).toBeNull();
  cleanup();

  // 声称 coreChartAvailable=true 却只给 11 宫：拒绝渲染残缺盘。
  fetchMock.mockImplementation(async()=>reply(envelope({...fullChart,palaces:palaces.slice(0,11)},
   {completeCetianAvailable:true})));
  render(<CetianNatalPanel onComplete={()=>{}} onSourceDirty={()=>{}}/>);
  fillCetian();
  fireEvent.click(screen.getByText("按实测农历起完整命盘并回填断诀"));
  await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("拒绝伪造"));
  expect(screen.queryByLabelText("策天完整命盘")).toBeNull();
 });
});

function feiGongResponse(body:Record<string,any>):Promise<Response>{
 const {family,method,args}=body.params as {family:string;method:string;args:any[]};
 switch(`${family}/${method}`){
  case "ju/resolveQiZhi":return reply(envelope(args[0].zhi,{completeModuleAvailable:false}));
  case "ju/buildJu":return reply(envelope({
   qiZhi:args[0].zhi,longGong:9,jianZhi:"申",tianGan:{zhongGong:["戊","癸"]}
  },{completeModuleAvailable:false}));
  case "ju/liuYue":return reply(envelope({monthNum:args[0].monthNum,zhi:"寅",gong:8,
   shen:"天刑",xing:"满",men:"景"},{completeModuleAvailable:false}));
  case "duan/zhuKe":return reply(envelope({zhuGong:9,keGong:1},{completeModuleAvailable:false}));
  case "duan/yingQi":return reply(envelope({zhongGong:["戊","癸"],shi:"定时",note:"中宫戊癸合"},
   {completeModuleAvailable:false}));
  case "duan/shiXiangKey":return reply(envelope({hint:"求财看金匮"},{completeModuleAvailable:false}));
  case "duan/gongDuan":return reply(envelope({gong:args[1],gua:"坎",wuxing:"水",gan:["甲"],
   men:"杜",menDuan:{ti:"诸事不利",ge:"只宜逃避"},zhis:[]},{completeModuleAvailable:false}));
  case "snapshot/buildFeiGongSnapshotText":return reply(envelope("[问事]\n所问:求财\n\n[起局]\n起支:子",
   {completeModuleAvailable:false}));
  default:throw Error(`unexpected feigong ${family}/${method}`);
 }
}

describe("网页 /predict/native · 飞宫",()=>{
 it("整盘多 family RPC 全部走网页端点并渲染真实宫面",async()=>{
  fetchMock.mockImplementation(async(_url,init)=>{
   const body=JSON.parse(String((init as RequestInit).body));
   expect(body.endpoint).toBe("cnyibu/feigong-original-native");
   return feiGongResponse(body);
  });
  render(<FeiGongNativePanel/>);
  fireEvent.click(screen.getByRole("button",{name:"起局与排全盘"}));
  await waitFor(()=>expect(screen.getByLabelText("飞宫小奇门整盘结果")).toBeTruthy());
  const full=screen.getByLabelText("飞宫小奇门整盘结果").textContent||"";
  expect(full).toContain("冻结起局支 子");
  expect(full).toContain("青龙甲宫 9");
  expect(full).toContain("主宫 9");
  expect(full).toContain("中宫戊癸合");
  expect((screen.getByLabelText("飞宫结构化快照") as HTMLTextAreaElement).value)
   .toContain("[起局]");
  const families=fetchMock.mock.calls.map(([,init])=>
   JSON.parse(String((init as RequestInit).body)).params);
  expect(families).toEqual(expect.arrayContaining([
   expect.objectContaining({family:"ju",method:"resolveQiZhi"}),
   expect.objectContaining({family:"duan",method:"gongDuan"}),
   expect.objectContaining({family:"snapshot",method:"buildFeiGongSnapshotText"}),
  ]));
  expect(native).not.toHaveBeenCalled();
 });

 it("服务失败时状态显示真实原因与未取数，不显示盘",async()=>{
  fetchMock.mockImplementation(async()=>reply({code:"INVALID_INPUT",message:"起局支解析失败"},400));
  render(<FeiGongNativePanel/>);
  fireEvent.click(screen.getByRole("button",{name:"起局与排全盘"}));
  await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("未取数"));
  expect(screen.getByRole("status").textContent).toContain("起局支解析失败");
  expect(screen.queryByLabelText("飞宫小奇门整盘结果")).toBeNull();
 });
});

const fullPan={
 gua:{up:"乾",lo:"坤",dongYao:5,name:"天地否"},
 yan:{mode:"gui",body:216,value:2595,parts:{kept:2595},tiGua:"乾",yongGua:"坤",
  formula:"真策轨公式",siwei:[{wei:"千",gua:"离"}]},
 bian:{bian:{up:"离",lo:"坤"},hu:{shangHu:"艮",xiaHu:"震"}},
 duan:{tiYong:{tiGua:"乾",yongGua:"坤",key:"用生体",duan:"助力"},
  qingZhong:{rows:[{ying:"即应",gua:"坤",key:"用生体",duan:"助力"}],zhongYing:"临终吉利"},
  zhuKe:{zhuSuan:13,keSuan:9,sheng:"主算胜"},guaQi:{ti:{qi:"旺"},yong:{qi:"衰"}},
  kongQue:{quan:"四位皆实"}},
 ying:{label:"心易发微版",recorded:3,total:10,items:[{label:"正应",gua:"坤",duan:"助力"}]},
 shiFang:null,lishi:{zhiNian:{gua:"鼎"},biGua:{gua:"姤"}},dading:null,
};
function guiceResponse(body:Record<string,any>):Promise<Response>{
 const {family,method,args}=body.params as {family:string;method:string;args:any[]};
 if(body.endpoint==="cnyibu/guice-complete-native"&&family==="qigua"&&method==="qiGua")
  return reply(envelope({up:"乾",lo:"坤",dongYao:5,fa:"time",steps:[{label:"动爻",detail:"÷6",value:"5 爻动"}]},
   {completeModuleAvailable:false}));
 if(body.endpoint==="cnyibu/guice-full-pan-native"&&family==="pan"&&method==="buildGuicePan")
  return reply(envelope({...fullPan,gua:{...args[0].gua,name:"天地否"},settings:args[0].settings},
   {completeModuleAvailable:false}));
 if(body.endpoint==="cnyibu/guice-full-pan-native"&&family==="snapshot"&&method==="buildGuiceSnapshotText")
  return reply(envelope("[占事直断]\n| 项 | 值 |\n\n[三要十应]",{completeModuleAvailable:false}));
 throw Error(`unexpected guice ${body.endpoint}/${family}/${method}`);
}

describe("网页 /predict/native · 皇极轨策",()=>{
 it("起卦→整盘→快照三端点全部走网页并渲染真实断法",async()=>{
  fetchMock.mockImplementation(async(_url,init)=>guiceResponse(JSON.parse(String((init as RequestInit).body))));
  render(<GuiceCompleteSourcePanel/>);
  fireEvent.click(screen.getByRole("button",{name:"起卦 → 演数 → 大定"}));
  await waitFor(()=>expect(screen.getByLabelText("皇极轨策完整演算结果")).toBeTruthy());
  const out=screen.getByLabelText("皇极轨策完整演算结果").textContent||"";
  expect(out).toContain("真策轨公式");
  expect(out).toContain("用生体");
  expect(out).toContain("三要十应");
  expect((screen.getByLabelText("结构化快照文本") as HTMLTextAreaElement).value)
   .toContain("[占事直断]");
  const endpoints=fetchMock.mock.calls.map(([,init])=>JSON.parse(String((init as RequestInit).body)).endpoint);
  expect(endpoints).toEqual([
   "cnyibu/guice-complete-native","cnyibu/guice-full-pan-native","cnyibu/guice-full-pan-native"
  ]);
  const params=fetchMock.mock.calls.map(([,init])=>JSON.parse(String((init as RequestInit).body)).params);
  expect(params[0]).toMatchObject({family:"qigua",method:"qiGua"});
  expect(params[0].args[0]).toBe("time");
  expect(params[0].args[1]).toMatchObject({lunarMonth:3,lunarDay:15,hourZhi:"卯"});
  expect(params[1]).toMatchObject({family:"pan",method:"buildGuicePan"});
  expect(params[2]).toMatchObject({family:"snapshot",method:"buildGuiceSnapshotText"});
  expect(native).not.toHaveBeenCalled();
 });

 it("起卦端点失败时显示真实错误并拒绝演数",async()=>{
  fetchMock.mockImplementation(async(_url,init)=>{
   const body=JSON.parse(String((init as RequestInit).body));
   if(body.endpoint==="cnyibu/guice-complete-native")
    return reply({code:"INVALID_INPUT",message:"静物不可起卦"},400);
   throw Error("不应继续调用其它端点");
  });
  render(<GuiceCompleteSourcePanel/>);
  fireEvent.click(screen.getByRole("button",{name:"起卦 → 演数 → 大定"}));
  await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("静物不可起卦"));
  expect(screen.getByRole("status").textContent).toContain("未取数");
  expect(screen.queryByLabelText("皇极轨策完整演算结果")).toBeNull();
  expect(fetchMock).toHaveBeenCalledTimes(1);
 });
});

function otherResponse(body:Record<string,any>):Promise<Response>{
 const {family,method}=body.params as {family:string;method:string};
 if(body.endpoint!=="cnyibu/interpretation-history")throw Error("unexpected endpoint "+body.endpoint);
 if(family==="xiaoliuren"&&method==="qiKe")return reply(envelope({
  chuan:["大安","留连","小吉"],
  analysis:{stages:[
   {name:"大安",role:"我/事件主体",info:{wuxing:"木"}},
   {name:"留连",role:"他人与外界因素",info:{wuxing:"木"}},
   {name:"小吉",role:"事情的结果",info:{wuxing:"水"}}
  ],
   pairs:[{relText:"大安木与留连木比和",note:"文档未系断语"}],
   teLi:[],baiJie:[],across:{rel:"被生",note:"原文无定论"}},
 },{completeModuleAvailable:false}));
 if(family==="guice-lishi"&&method==="zhiNianGua")
  return reply(envelope({gua:"鼎",huajia:{start:1984},shiGua:{gua:"鼎"}},{completeModuleAvailable:false}));
 if(family==="guice-lishi"&&method==="biGuaOf")
  return reply(envelope({gua:"姤"},{completeModuleAvailable:false}));
 throw Error(`unexpected other ${family}/${method}`);
}

describe("网页 /predict/native · 小六壬/皇极值年",()=>{
 it("三路真实取数并渲染三传与值年辟卦",async()=>{
  fetchMock.mockImplementation(async(_url,init)=>otherResponse(JSON.parse(String((init as RequestInit).body))));
  render(<OtherDivinationSourcePanel/>);
  fireEvent.change(screen.getByLabelText("第一数"),{target:{value:"8"}});
  fireEvent.click(screen.getByRole("button",{name:"Rust 起课与判读"}));
  await waitFor(()=>expect(screen.getByLabelText("小六壬判读结果")).toBeTruthy());
  expect(screen.getByLabelText("小六壬判读结果").textContent).toContain("小吉");
  expect(screen.getByText(/大安木与留连木比和/)).toBeTruthy();
  await waitFor(()=>expect(screen.getByLabelText("皇极轨策值年与辟卦").textContent).toContain("鼎"));
  await waitFor(()=>expect(screen.getByLabelText("皇极轨策值年与辟卦").textContent).toContain("姤"));
  expect(fetchMock).toHaveBeenCalledTimes(3);
  const params=fetchMock.mock.calls.map(([,init])=>JSON.parse(String((init as RequestInit).body)).params);
  expect(params).toEqual(expect.arrayContaining([
   expect.objectContaining({family:"xiaoliuren",method:"qiKe",args:[{m:8,d:5,h:7,school:"dao"}]}),
   expect.objectContaining({family:"guice-lishi",method:"zhiNianGua",args:[2026]}),
   expect.objectContaining({family:"guice-lishi",method:"biGuaOf",args:["午"]}),
  ]));
  expect(native).not.toHaveBeenCalled();
 });

 it("服务失败时报真实原因，不渲染半截判读",async()=>{
  fetchMock.mockImplementation(async(_url,init)=>{
   const body=JSON.parse(String((init as RequestInit).body));
   if((body.params as any).method==="qiKe")
    return reply({code:"ENGINE_ERROR",message:"小六壬引擎不可用"},500);
   return otherResponse(body);
  });
  render(<OtherDivinationSourcePanel/>);
  fireEvent.click(screen.getByRole("button",{name:"Rust 起课与判读"}));
  await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("小六壬引擎不可用"));
  expect(screen.getByRole("status").textContent).toContain("未取数");
  expect(screen.queryByLabelText("小六壬判读结果")).toBeNull();
  await waitFor(()=>expect(screen.getByLabelText("皇极轨策值年与辟卦")).toHaveTextContent("鼎"));
 });
 it("值年服务失败不会阻断小六壬实算和快照",async()=>{
  fetchMock.mockImplementation(async(_url,init)=>{
   const body=JSON.parse(String((init as RequestInit).body));
   if(body.params.method==="zhiNianGua")return reply({message:"值年服务失败"},500);
   return otherResponse(body);
  });
  render(<OtherDivinationSourcePanel/>);
  fireEvent.click(screen.getByRole("button",{name:"Rust 起课与判读"}));
  await screen.findByLabelText("小六壬判读结果");
  await waitFor(()=>expect(screen.getByRole("status")).toHaveTextContent("值年服务失败"));
  expect(resolveTechniqueSnapshot("xiaoliuren")?.content).toContain("三传");
  await waitFor(()=>expect(screen.getByLabelText("皇极轨策值年与辟卦")).toHaveTextContent("姤"));
 });
 it("更改输入时忽略迟到结果，已完成结果保留原始年月",async()=>{
  const deferred:Array<()=>Promise<void>>=[];
  fetchMock.mockImplementation((_url,init)=>{
   const body=JSON.parse(String((init as RequestInit).body));
   if(deferred.length<3)return new Promise<Response>(resolve=>{
    deferred.push(async()=>resolve(await otherResponse(body)));
   });
   return otherResponse(body);
  });
  render(<OtherDivinationSourcePanel/>);
  fireEvent.click(screen.getByRole("button",{name:"Rust 起课与判读"}));
  expect(deferred).toHaveLength(3);
  fireEvent.change(screen.getByLabelText("第一数"),{target:{value:"8"}});
  fireEvent.click(screen.getByRole("button",{name:"Rust 起课与判读"}));
  await waitFor(()=>expect(screen.getByLabelText("小六壬判读结果")).toHaveTextContent("8、5、7"));
  await waitFor(()=>expect(screen.getByLabelText("皇极轨策值年与辟卦")).toHaveTextContent("午"));
  await waitFor(()=>expect(screen.getByLabelText("皇极轨策值年与辟卦")).toHaveTextContent("2026年"));
  await act(async()=>{await Promise.all(deferred.map(resolve=>resolve()));});
  expect(screen.getByLabelText("小六壬判读结果")).toHaveTextContent("8、5、7");
  fireEvent.change(screen.getByLabelText("皇极轨策年份"),{target:{value:"2027"}});
  fireEvent.change(screen.getByLabelText("皇极轨策月支"),{target:{value:"子"}});
  expect(screen.getByLabelText("皇极轨策值年与辟卦")).toHaveTextContent("2026年");
  expect(screen.getByLabelText("皇极轨策值年与辟卦")).toHaveTextContent("月支 午");
  expect(screen.getByLabelText("皇极轨策值年与辟卦")).toHaveTextContent("上一次实算");
  fireEvent.change(screen.getByLabelText("第一数"),{target:{value:"9"}});
  expect(resolveTechniqueSnapshot("xiaoliuren")).toBeNull();
 });
});
