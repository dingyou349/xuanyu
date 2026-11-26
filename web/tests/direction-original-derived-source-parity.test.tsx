import React from "react";
import {beforeEach,describe,expect,it,vi} from "vitest";
import {render,fireEvent,screen,waitFor,within} from "@testing-library/react";
import {AstroOriginalDerivedPanel} from "../src/direction/AstroOriginalDerivedPanel";
const native=vi.hoisted(()=>({enabled:true,hasBirth:true,invoke:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:()=>native.enabled,invokeUniversalBackendRpc:native.invoke
}));
vi.mock("../src/renderers/astroOriginalRadixParams",()=>({
 buildVerifiedAstroRadix:()=>({hasBirth:native.hasBirth,
  params:{date:"2000/01/01",time:"12:00:00",zone:"+08:00",
   lat:"39N54",lon:"116E24",hsys:3}})
}));
vi.mock("../src/renderers/AstroWheel",()=>({
 AstroWheel:()=> <div data-testid="native-derived-wheel">真实原生星盘</div>
}));
const sourceRow={id:"Sun",natalLon:280.02911295600705,
 lon:0.2620166040633194,sign:"Aries",signlon:0.2620166040633194,su28:"箕"};
beforeEach(()=>{
 native.enabled=true;native.hasBirth=true;native.invoke.mockReset();
 native.invoke.mockImplementation(async(_name,args:any)=>{
  if(args.method==="relocation")return{chart:{chart:{objects:[sourceRow],houses:[]}},
   relocLat:args.params.relocLat,relocLon:args.params.relocLon,
   natalLat:"39N54",natalLon:"116E24"};
  if(args.method==="relative_score")return{score:49.5,
   highlights:[{a:"Sun",b:"Moon",impact:5.25}],
   challenges:[{a:"Venus",b:"Mars",impact:-4.0625}]};
  return{harmonic:9,nodeLon:125.05829715315349,
   chart:{chart:{objects:[sourceRow],houses:[],antiscias:{
    antiscia:[["Mercury","Purple Clouds",0.8710778914385173]],
    cantiscia:[["SaturnMars","MC",0.42796180814400486]]},
    stars:[{id:"Moon",stars:[["Avior","Virgo",23.1309453137018,0.6413711912167344,"海石一"]]}],
    fixedStars:[{id:"Algenib",name:"壁宿一",lon:9.152055696102687,mag:[2.84,"Algenib,gaPeg"]}],
    orientOccident:{Sun:{oriental:[{id:"Mercury",delta:77.92465647223253}],
     occidental:[{id:"Saturn",delta:3.3597036041589377}]}},
    nakshatras:{Sun:{index:11,name:"Purva Phalguni",label:"翼",lord:"Venus",
     pada:4,progress:0.9187347796805845,nak28Index:11,isAbhijit:false,nak28Label:"翼"}},
    displayCoord:"equatorial",fixedStarSu28:[{id:"Alpheratz",name:"壁",
     lon:14.30505048,ra:2.09738324,wuxing:"水"}]}},
   positions:[sourceRow],conjunctions:[],parityLimit:"待核销源附属表"};
 });
});
describe("Windows original harmonic/draconic/relocation/score command integration",()=>{
 it("真实出生参数下发谐波数与容许度并渲染变换黄经",async()=>{
  render(<AstroOriginalDerivedPanel chart={{}} chartParams={{}}/>);
  expect(native.invoke).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox",{name:"展开谐波龙首迁移"}));
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
    "astro_predictive_native",{method:"harmonic",
     params:expect.objectContaining({date:"2000/01/01",harmonic:9,orb:2})}));
  const table=await screen.findByRole("table",{name:"派生盘真实黄经"});
  expect(within(table).getByText("280.029113°")).toBeTruthy();
  expect(screen.getByTestId("native-derived-wheel")).toBeTruthy();
  const details=screen.getByText("映点／反映点接触");
  fireEvent.click(details);
  const contacts=screen.getByRole("table",{name:"派生盘映点明细"});
  expect(within(contacts).getByText("0.871078°")).toBeTruthy();
  expect(within(contacts).getByText("SaturnMars")).toBeTruthy();
  fireEvent.click(screen.getByText(/^恒星合相（/));
  const stars=screen.getByRole("table",{name:"派生盘恒星合相"});
  expect(within(stars).getByText(/Avior/)).toBeTruthy();
  fireEvent.click(screen.getByText(/^固定恒星表（/));
  expect(screen.getByRole("table",{name:"派生盘固定恒星表"})).toBeTruthy();
  fireEvent.click(screen.getByText("七政东出／西入关系"));
  const orient=screen.getByRole("table",{name:"七政东出西入明细"});
  expect(within(orient).getByText("77.924656°")).toBeTruthy();
  expect(within(orient).getByText("3.359704°")).toBeTruthy();
  fireEvent.click(screen.getByText(/恒星黄道二十七宿/));
  const nak=screen.getByRole("table",{name:"恒星黄道宿位明细"});
  expect(within(nak).getByText(/Purva Phalguni/)).toBeTruthy();
  expect(within(nak).getByText("91.87%")).toBeTruthy();
  expect(screen.getByText(/二十八宿星体显示坐标：赤经/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("派生盘恒星容许度"),{target:{value:"0.25"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"harmonic",
    params:expect.objectContaining({starOrb:0.25,starOrbMode:"flat"})}));
  fireEvent.change(screen.getByLabelText("派生盘恒星星等轨档"),
    {target:{value:"byMagnitude"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"harmonic",
    params:expect.objectContaining({starOrbMode:"byMagnitude"})}));
  fireEvent.change(screen.getByLabelText("派生盘映点容许度"),
    {target:{value:"0.5"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
    "astro_predictive_native",{method:"harmonic",
     params:expect.objectContaining({antisciaOrb:0.5})}));
  fireEvent.change(screen.getByLabelText("谐波数"),{target:{value:"13"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
    "astro_predictive_native",{method:"harmonic",
     params:expect.objectContaining({harmonic:13,orb:2})}));
 });
 it("龙首真实北交点可见，迁移保持出生UT但改变地理坐标",async()=>{
  render(<AstroOriginalDerivedPanel chart={{}} chartParams={{}}/>);
  fireEvent.click(screen.getByRole("checkbox",{name:"展开谐波龙首迁移"}));
  fireEvent.change(screen.getByLabelText("派生盘技法"),{target:{value:"draconic"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"draconic",
    params:expect.objectContaining({orb:2,zone:"+08:00"})}));
  expect(await screen.findByText(/125.058297/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("派生盘技法"),{target:{value:"relocation"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"relocation",
    params:expect.objectContaining({date:"2000/01/01",
     lat:"39N54",lon:"116E24",relocLat:"31N14",relocLon:"121E28"})}));
  fireEvent.change(screen.getByLabelText("迁移纬度"),{target:{value:"30N12"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"relocation",
    params:expect.objectContaining({relocLat:"30N12"})}));
 });
 it("二十八宿制式的原生参数与古法子参数逐项下发并显示真实宿界",async()=>{
  render(<AstroOriginalDerivedPanel chart={{}} chartParams={{}}/>);
  fireEvent.click(screen.getByRole("checkbox",{name:"展开谐波龙首迁移"}));
  expect(screen.getByLabelText("二十八宿制式")).toBeTruthy();
  expect((screen.getByRole("option",{name:/斗柄郭氏七十四星/}) as HTMLOptionElement).disabled).toBe(false);
  fireEvent.change(screen.getByLabelText("二十八宿制式"),{target:{value:"1"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"harmonic",params:expect.objectContaining({doubingSu28:1})}));
  fireEvent.change(screen.getByLabelText("派生盘技法"),{target:{value:"draconic"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"draconic",params:expect.objectContaining({doubingSu28:1})}));
  fireEvent.change(screen.getByLabelText("派生盘技法"),{target:{value:"relocation"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"relocation",params:expect.objectContaining({doubingSu28:1})}));
  fireEvent.change(screen.getByLabelText("派生盘技法"),{target:{value:"harmonic"}});
  fireEvent.click(await screen.findByText(/动态二十八宿起界/));
  const stars=screen.getByRole("table",{name:"二十八宿动态起界"});
  expect(getComputedStyle(stars).whiteSpace).toBe("nowrap");
  expect(within(stars).getByText("14.305050°")).toBeTruthy();
  fireEvent.click(screen.getByText("动态置宿结果"));
  const place=screen.getByRole("table",{name:"动态置宿星体"});
  expect(within(place).getByText("箕")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("二十八宿制式"),{target:{value:"6"}});
  expect(screen.getByLabelText("古法推变算法")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("古法推变算法"),{target:{value:"huiyuan"}});
  fireEvent.click(screen.getByLabelText("古法宿界随岁差"));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"harmonic",params:expect.objectContaining({
    doubingSu28:6,guolaoTuibianMethod:"huiyuan",guolaoGufaPrecess:1})}));
  fireEvent.change(screen.getByLabelText("二十八宿制式"),{target:{value:"8"}});
  fireEvent.change(screen.getByLabelText("赤道回归锚定"),{target:{value:"chunfen"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"harmonic",params:expect.objectContaining({
    doubingSu28:8,guolaoEqTropicalAnchor:"chunfen"})}));
  fireEvent.change(screen.getByLabelText("二十八宿制式"),{target:{value:"4"}});
  expect(screen.getByText(/强制切换恒星黄道/)).toBeTruthy();
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"harmonic",params:expect.objectContaining({doubingSu28:4})}));
 });
 it("评分只接收真实ChartComp JSON，不创造虚构相位",async()=>{
  render(<AstroOriginalDerivedPanel chart={{}} chartParams={{}}/>);
  fireEvent.click(screen.getByRole("checkbox",{name:"展开谐波龙首迁移"}));
  fireEvent.change(screen.getByLabelText("派生盘技法"),{target:{value:"relative_score"}});
  const count=native.invoke.mock.calls.length;
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(native.invoke).toHaveBeenCalledTimes(count);
  const comp={outToInAsp:[{id:"Sun",objects:[{id:"Moon",aspect:0,orb:1}]}],
   inToOutAsp:[]};
  fireEvent.change(screen.getByLabelText("ChartComp输入"),{
   target:{value:JSON.stringify(comp)}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"relative_score",params:{comp}}));
  expect(await screen.findByText(/49.5 \/ 100/)).toBeTruthy();
  expect(screen.getByRole("table",{name:"合盘评分权重明细"})).toBeTruthy();
  fireEvent.change(screen.getByLabelText("ChartComp输入"),{target:{value:"{bad"}});
  expect(await screen.findByRole("alert")).toBeTruthy();
 });
});
