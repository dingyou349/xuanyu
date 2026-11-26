import {changeReturnView,returnViewOptionsCount} from './helpers/returnV3132';
import {chooseSelectValue} from './helpers/select';
import React from "react";
import {beforeEach,afterEach,describe,it,expect,vi} from "vitest";
import {render,screen,fireEvent,waitFor,cleanup} from "@testing-library/react";
import {AstroSolarLunarReturnOriginalPanel} from "../src/direction/AstroSolarLunarReturnOriginalPanel";
import {invokeUniversalBackendRpc,isTauri} from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:vi.fn(()=>true),invokeUniversalBackendRpc:vi.fn(),calculateChartNative:vi.fn()
}));
vi.mock("../src/renderers/AstroWheel",()=>({
 AstroWheel:()=>React.createElement("div",{"data-testid":"original-return-wheel"},"原生返照星盘")
}));
const natal={
 kind:"astrology",name:"本命",
 params:{date:"1990-02-28",time:"23:31:00",zone:"+08:00",lat:0,lon:0,
  hsys:24,zodiacal:1,siderealAyanamsa:"true_citra",pdTimeKey:"Naibod"},
 result:{chart:{objects:[{id:"Sun",lon:300},{id:"Moon",lon:180},{id:"Venus",lon:240}]}}
};
// 契约层 solar_lunar_return 回包（rust/horosa-contract/src/astro_predictive.rs:725-787）：
// {date,pos,chart,dirParams,lots,dirChart[,secLuneReturn]}；没有 jd/residual/natalLongitude/returnLongitude/returnParams。
const returnWheel=(sunLon:number)=>({
 objects:[{id:"Sun",lon:sunLon},{id:"Moon",lon:180},{id:"Venus",lon:239.5},{id:"Asc",lon:2.3195924}],
 houses:[{id:"House1",lon:0},{id:"House2",lon:30}]
});
const contractReturn=(over:Record<string,any>={})=>{
 const date=String(over.date??"2026-02-28 09:22:13");
 const [d,t]=date.split(" ");
 return {
  date,pos:{lat:0,lon:0},
  chart:{objects:[{id:"Sun",lon:300}],aspects:[{directId:"Sun",objects:[{natalId:"Sun",aspect:0,delta:0}]}]},
  dirParams:{date:d,time:t,zone:"+08:00",lat:"0n00",lon:"0e00",hsys:24},
  lots:[{id:"Pars Fortune",lon:10}],
  dirChart:{
   params:{birth:date},chart:returnWheel(300),
   lots:[{id:"Pars Fortune",lon:10},{id:"Pars Spirit",lon:20}],
   aspects:{normalAsp:{},immediateAsp:{},signAsp:{}}
  },
  ...over
 };
};
beforeEach(()=>{
 vi.mocked(isTauri).mockReturnValue(true);
 vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(contractReturn());
});
afterEach(()=>{cleanup();vi.clearAllMocks()});
describe("太阳月亮返照：契约层精确时刻与原生返照盘",()=>{
 it.each(["solar","lunar"] as const)("%s 返照传递实算本命的黄道名称",async(type)=>{
  const chart={...natal,result:{...natal.result,params:{zodiacal:"Sidereal"}}};
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenLastCalledWith("astro_predictive_native",
   expect.objectContaining({params:expect.objectContaining({returnType:type,zodiacal:"Sidereal"})})));
 });
 it("无真实本命经纬度时不向原生后端送出示例日期和固定相位",()=>{
   render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={{
    ...natal,params:{date:"1990-02-28",time:"23:31:00",zone:"+08:00"}
   }}/>);
   expect(screen.getByRole("status").textContent).toMatch(/真实本命/);
   expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
   expect(screen.queryByText("2024 年")).toBeNull();
   expect(screen.queryByText("名望机运上升")).toBeNull();
 });
 it("原版太阳返照赤经落宫选项必须传到契约层，不能只更改界面标签",async()=>{
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal}/>);
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalled());
  fireEvent.click(screen.getByText('更多返照设置'));
  chooseSelectValue('返照落宫投影','withLatitude');
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenLastCalledWith("astro_predictive_native",
   expect.objectContaining({params:expect.objectContaining({returnLatitudeMode:"withLatitude"})})));
 });
 it("返照地点时区可独立于出生地时区，真实坐标支持方位度分秒",async()=>{
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(async(_command,args:any)=>{
   const date=String(args.params.targetDate).replace(/\//g,"-");
   return contractReturn({date:`${date} 11:37:32`,
    dirParams:{date,time:"11:37:32",zone:args.params.returnZone,lat:args.params.lat,lon:args.params.lon}});
  });
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal}/>);
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalled());
  fireEvent.click(screen.getByRole("checkbox",{name:"返照地点不同于本命地"}));
  fireEvent.change(screen.getByLabelText("返照地点纬度"),{target:{value:"31n14"}});
  fireEvent.change(screen.getByLabelText("返照地点经度"),{target:{value:"121e28"}});
  fireEvent.change(screen.getByLabelText("返照地点时区"),{target:{value:"+05:30"}});
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenLastCalledWith("astro_predictive_native",
   expect.objectContaining({params:expect.objectContaining({returnZone:"+05:30",
    lat:0,lon:0,returnLat:"31n14",returnLon:"121e28"})})));
  await waitFor(()=>expect(screen.getByText(/返照地点时区 UTC\+05:30/)).toBeTruthy());
 });
 it("无效返照时区与地理坐标严禁调用原生求根",async()=>{
  render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal}/>);
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalled());
  fireEvent.change(screen.getByLabelText("返照地点时区"),{target:{value:"+25:00"}});
  vi.mocked(invokeUniversalBackendRpc).mockClear();
  expect(screen.getByRole("alert").textContent).toContain("时区须为有效");
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("返照地点时区"),{target:{value:"+08:00"}});
  fireEvent.click(screen.getByRole("checkbox",{name:"返照地点不同于本命地"}));
  fireEvent.change(screen.getByLabelText("返照地点纬度"),{target:{value:"92n00"}});
  fireEvent.change(screen.getByLabelText("返照地点经度"),{target:{value:"116e24"}});
  vi.mocked(invokeUniversalBackendRpc).mockClear();
  expect(screen.getByText(/请提供有效返照经纬度/)).toBeTruthy();
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
 it("同月第二次月返照使用契约层 secLuneReturn 自带 dirChart，不复制第一张盘",async()=>{
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(contractReturn({
   date:"2026-02-02 11:00:00",dirParams:{date:"2026-02-02",time:"11:00:00",zone:"+08:00"},
   dirChart:{params:{},chart:returnWheel(180),lots:[{id:"Pars Fortune",lon:11}],aspects:{}},
   secLuneReturn:{date:"2026-02-28 19:30:00",pos:{lat:0,lon:0},
    dirParams:{date:"2026-02-28",time:"19:30:00",zone:"+08:00"},
    chart:{objects:[{id:"Moon",lon:181}],aspects:[]},
    lots:[{id:"Pars Fortune",lon:12}],
    dirChart:{params:{},chart:returnWheel(181),lots:[{id:"Pars Fortune",lon:12}],aspects:{}}}
  }));
  render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal}/>);
  await waitFor(()=>expect(screen.getByRole("region",{name:"同月第二次月亮返照"})).toBeTruthy());
  expect(screen.getByRole("table",{name:"第二次月返照星体黄经表"})).toBeTruthy();
  // 第二次盘是 secLuneReturn.dirChart（Sun=181），不是第一张盘（Sun=180）。
  expect(screen.getByRole("table",{name:"第二次月返照星体黄经表"}).textContent).toContain("181.00000");
  expect(screen.getAllByTestId("original-return-wheel")).toHaveLength(1);
  expect(returnViewOptionsCount()).toBe(5);
  changeReturnView("第二返照盘");
  expect(screen.getAllByTestId("original-return-wheel")).toHaveLength(1);
  changeReturnView("第二返照对比盘");
  expect(screen.getByRole("img",{name:"返照原命双盘：内圈返照，外圈本命"})).toBeTruthy();
 });
 it("单月只存在一个月返照时不得复制第一张星盘伪造第二张",async()=>{
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(contractReturn({date:"2026-02-02 11:00:00"}));
  render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal}/>);
  await waitFor(()=>expect(screen.getByRole("table",{name:"原生返照星体黄经表"})).toBeTruthy());
  expect(screen.queryByRole("region",{name:"同月第二次月亮返照"})).toBeNull();
  expect(returnViewOptionsCount()).toBe(3);
 });
 it("太阳返照调用契约层，保留零坐标、24宫制和恒星岁差，返照盘直接用 dirChart",async()=>{
   render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal}/>);
   await waitFor(()=>expect(screen.getByTestId("original-return-wheel")).toBeTruthy());
   expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("astro_predictive_native",expect.objectContaining({
    method:"solar_lunar_return",params:expect.objectContaining({
      lat:0,lon:0,hsys:24,zodiacal:1,siderealAyanamsa:"true_citra",returnType:"solar",
      solarReturnVariant:"precise"
    })
   }));
   expect(screen.getByRole("table",{name:"原生返照星体黄经表"}).textContent).toContain("300.00000");
   expect(screen.getByLabelText("真实返照本命相位")).toBeTruthy();
 });
 it("切换希腊式太阳返照会重新向 Rust 请求而不替换固定日期",async()=>{
   render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal}/>);
   await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalled());
   fireEvent.click(screen.getByText('更多返照设置'));
   chooseSelectValue('太阳返照流派','hellenistic');
   await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenLastCalledWith(
    "astro_predictive_native",expect.objectContaining({
      params:expect.objectContaining({solarReturnVariant:"hellenistic"})
    })
   ));
 });
 it("月亮返照选择月份保留所选日期并携带真实本命",async()=>{
   render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal}/>);
   fireEvent.click(screen.getByText('更多返照设置'));
   fireEvent.click(screen.getByText('直接输入日期和时间'));
   chooseSelectValue('月亮返照目标月份','8');
   await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenLastCalledWith(
    "astro_predictive_native",expect.objectContaining({
     params:expect.objectContaining({returnType:"lunar",targetDate:expect.stringMatching(/\/08\/28$/)})
    })
   ));
 });
 it("恒星制所选岁差随请求透传，旧求根残差/Lahiri 注记不再出现",async()=>{
  const selected={...natal,params:{...natal.params,siderealAyanamsa:"fagan_bradley"}};
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={selected}/>);
  await waitFor(()=>expect(screen.getByTestId("original-return-wheel")).toBeTruthy());
  expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("astro_predictive_native",
   expect.objectContaining({params:expect.objectContaining({siderealAyanamsa:"fagan_bradley"})}));
  expect(screen.queryByRole("note")).toBeNull();
  expect(screen.queryByText(/求根黄经残差/)).toBeNull();
 });
 it.each([
  ["时刻缺失",{date:undefined}],
  ["时刻不可解析",{date:"not-a-date"}],
  ["缺少返照盘",{dirChart:undefined}],
  ["返照盘无星体",{dirChart:{params:{},chart:{objects:[]},lots:[]}}]
 ])("契约层回包%s时禁止伪装已验收星盘",async(_label,broken:any)=>{
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(contractReturn(broken));
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal}/>);
  expect((await screen.findByRole("alert")).textContent).toContain("未返回可解析的返照时刻与真实返照星盘");
  expect(screen.queryByRole("table",{name:"原生返照星体黄经表"})).toBeNull();
 });
});
