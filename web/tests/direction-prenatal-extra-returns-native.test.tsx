import React from "react";
import {chooseSelectValue} from './helpers/select';
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {fireEvent,render,screen,waitFor,within} from "@testing-library/react";
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import {DIRECTION_TECHNIQUES} from "../src/direction/directionConstants";
import {
 AstroExtraReturnsOriginalPanel,AstroPrenatalSyzygyOriginalPanel,
} from "../src/direction/AstroPredictiveOriginalPanels";

const native=vi.hoisted(()=>({
 enabled:true,
 invoke:vi.fn(),
 calculate:vi.fn(),
}));
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:()=>native.enabled,
 invokeUniversalBackendRpc:native.invoke,
 calculateChartNative:native.calculate,
}));
const chart={
 kind:"astrology",name:"原版测试盘",
 params:{date:"2000/01/01",time:"12:00:00",zone:"+08:00",
  lat:"39n54",lon:"116e24"},
 result:{chart:{objects:[
  {id:"Sun",lon:280.1,sign:"Capricorn",signlon:10.1},
  {id:"Moon",lon:220.6,sign:"Scorpio",signlon:10.6}
 ]}},
};
const originalSyzygy={
 type:"new",jd:2451543.12345,datetime:"1999-12-30 22:57:00",
 date:"1999-12-30",time:"22:57:00",sunLon:278.1234,moonLon:278.1233,
 daysBeforeBirth:1.234,hylegBody:"Sun",hylegDegree:278.1234,
 hylegSign:"Capricorn",hylegSignlon:8.1234
};
const returns={
 body:"Saturn",natalLon:52.123,
 returns:[{which:1,date:"2028-06-01",time:"10:05:00",jd:2461923.1,
  passes:[
   {pass:1,date:"2028-06-01",time:"10:05:00",jd:2461923.1,retrograde:false},
   {pass:2,date:"2028-07-02",time:"12:00:00",jd:2461954.1,retrograde:true},
   {pass:3,date:"2028-08-03",time:"11:00:00",jd:2461986.1,retrograde:false},
  ]},
  {which:2,date:"2059-03-04",time:"08:00:00",jd:2473152.2,
   estimated:true,passes:[{pass:1,date:"2059-03-04",time:"08:00:00",jd:2473152.2,retrograde:false}]},
 ],
};
beforeEach(()=>{
 native.enabled=true;
 native.invoke.mockReset();
 native.calculate.mockReset();
 native.invoke.mockImplementation(async (_method,args)=>
  args?.method==="prenatal_syzygy"?originalSyzygy:returns);
 native.calculate.mockResolvedValue({result:{chart:{objects:[
  {id:"Sun",lon:278.1234,sign:"Capricorn",signlon:8.1234},
  {id:"Moon",lon:278.1233,sign:"Capricorn",signlon:8.1233}
 ]}}});
});
afterEach(()=>vi.restoreAllMocks());

describe("Windows 星运产前朔望 + 多重回归真实原生调用与交互",()=>{
 it("切换到缺少本命资料时结束多重回归加载并忽略旧结果",async()=>{
  let resolve!: (value:any)=>void;
  native.invoke.mockReturnValue(new Promise(r=>{resolve=r;}));
  const {rerender}=render(<AstroExtraReturnsOriginalPanel chart={chart}/>);
   expect(screen.getByTestId('technique-skeleton')).toHaveTextContent('正在计算返照时刻');
  rerender(<AstroExtraReturnsOriginalPanel/>);
  expect(screen.getByText(/需要真实本命星盘/)).toBeTruthy();
   expect(screen.queryByTestId('technique-skeleton')).toBeNull();
  resolve(returns);
   await waitFor(()=>expect(screen.queryAllByLabelText("多重回归结果")).toHaveLength(0));
 });
 it("33个星运目录均有独立技法并能从导航进入产前朔望",async()=>{
  expect(DIRECTION_TECHNIQUES).toHaveLength(33);
  expect(new Set(DIRECTION_TECHNIQUES.map(x=>x.key)).size).toBe(33);
  expect(DIRECTION_TECHNIQUES.map(x=>x.key)).toEqual(expect.arrayContaining(["neroman","bezzafigure","jayprofection","michon","timelords"]));
  render(<AstroDirectBoard chart={chart}/>);
  fireEvent.click(screen.getAllByTitle(/瑞士星历回溯出生前最后朔望/)[0]);
  expect(await screen.findByText('朔（日月合）')).toBeTruthy();
  expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",{
   method:"prenatal_syzygy",
   params:expect.objectContaining({date:"2000/01/01",time:"12:00:00",
    zone:"+08:00",lat:expect.anything(),lon:expect.anything()})
  });
  await waitFor(()=>expect(native.calculate).toHaveBeenCalledWith(expect.objectContaining({
   kind:"astrology",name:"产前朔望",fullAstrology:true,chartDefaults:"derived",
   params:expect.objectContaining({date:"1999-12-30",time:"22:57:00"})
  })));
  expect(screen.getByText('1.23 天')).toBeTruthy();
  expect(screen.getByText(/取度发光体/)).toBeTruthy();
  expect(screen.getAllByText(/摩羯 8.12°/).length).toBeGreaterThan(0);
 });
 it("多重回归星体与次数、逆行三过及失败标记不会丢失",async()=>{
  render(<AstroExtraReturnsOriginalPanel chart={chart}/>);
  expect((await screen.findAllByText(/2028-06-01/)).length).toBeGreaterThan(0);
   expect(screen.getByText(/第 2 过（逆）/)).toBeTruthy();
   expect(screen.getByText(/本命黄经 52\.12°/)).toBeTruthy();
  chooseSelectValue('多重回归星体','Node');
   await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",{
    method:"planetreturn",
    params:expect.objectContaining({body:"Node",count:5})
  }));
 });
 it("网页环境同样调用真实原生程序；缺少真实本命时不得出现模拟时间表",async()=>{
  native.enabled=false;
  const {rerender}=render(<AstroPrenatalSyzygyOriginalPanel chart={chart}/>);
  expect(await screen.findByText('朔（日月合）')).toBeTruthy();
  expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",
    expect.objectContaining({method:"prenatal_syzygy"}));
  rerender(<AstroExtraReturnsOriginalPanel chart={chart}/>);
  expect((await screen.findAllByText(/2028-06-01/)).length).toBeGreaterThan(0);
  native.enabled=true;
  const before=native.invoke.mock.calls.length;
  rerender(<AstroExtraReturnsOriginalPanel/>);
  expect(screen.getByText(/需要真实本命星盘/)).toBeTruthy();
   expect(screen.queryAllByLabelText("多重回归结果")).toHaveLength(0);
  expect(native.invoke).toHaveBeenCalledTimes(before);
 });
 it("原生程序错误时展示失败原因，不隐式返回平均周期伪精算",async()=>{
  native.invoke.mockRejectedValueOnce(new Error("Swiss Ephemeris data unavailable"));
  render(<AstroExtraReturnsOriginalPanel chart={chart}/>);
   expect(await screen.findByText(/暂无返照数据/)).toBeTruthy();
   expect(screen.queryAllByLabelText("多重回归结果")).toHaveLength(0);
 });
 it("从完整星运导航打开多重回归并有三回星体说明",async()=>{
  render(<AstroDirectBoard chart={chart}/>);
  fireEvent.click(screen.getAllByTitle(/土星木星真月交精确返照与逆行三过/)[0]);
  const panel=await screen.findByLabelText("多重回归瑞士星历");
  expect(within(panel).getByLabelText("多重回归星体")).toBeTruthy();
   expect(await screen.findByText(/本命黄经 52\.12°/)).toBeTruthy();
 });
});
