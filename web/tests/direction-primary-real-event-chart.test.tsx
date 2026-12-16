import {chooseSelectValue} from './helpers/select';
import React from "react";
import {afterEach,beforeEach,describe,it,expect,vi} from "vitest";
import {act,cleanup,render,fireEvent,screen,waitFor} from "@testing-library/react";
import {calculateChartNative,invokeUniversalBackendRpc,isTauri} from "../src/platform/tauriBridge";
import {AstroPrimaryDirectedEventPanel} from "../src/direction/AstroPrimaryDirectedEventPanel";
import {PdTableView} from "../src/direction/components/PdTableView";
import {PdCardsView} from "../src/direction/components/PdCardsView";
import {directedHorizontal} from "../src/direction/AstroOriginalPrimaryEventSky";
import {AstroOriginalPrimaryEventSky} from
 "../src/direction/AstroOriginalPrimaryEventSky";
import {primaryNatalKey,writePrimaryEvent,readPrimaryEvent,clearPrimaryEvent}
 from "../src/direction/primaryEventSelection";
import {PD_SYNC_REV} from "../src/ai/original/astro/primaryDirectionSync";
import {buildVerifiedAstroRadix} from '../src/renderers/astro/astroOriginalRadixParams';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshotForChart}
 from "../src/ai/techniqueSnapshots";
import {sourceSignature} from "../src/ai/sourceIdentity";
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:vi.fn(()=>true),invokeUniversalBackendRpc:vi.fn(),calculateChartNative:vi.fn()
}));
const natalParams={date:"1990/02/28",time:"23:31:00",zone:"+08:00",
 lat:31.23,lon:121.48,hsys:0,zodiacal:0,siderealAyanamsa:"lahiri"};
const natal={params:natalParams,result:{chart:{objects:[
 {id:"Sun",lon:330.1},{id:"Moon",lon:45.2}],houses:[
 {id:"House1",lon:10}
]}}};
const event=(override:any={})=>({degree:12.5,
 date:"2002-08-20 08:00:00",promittorId:"N_Sun_0",significatorId:"N_MC_0",
 natalKey:primaryNatalKey(natalParams),frame:"alcabitius",
 projection:"ptolemy",timeKey:"Ptolemy",...override});
const houses=Array.from({length:12},(_,i)=>({id:"House"+(i+1),
 lon:12+i*30,ra:15+i*30,decl:0}));
const normalMarkers=[
 {id:"N_Sun_0",role:"promittor" as const,kind:"planet",
  natal:{lon:330,lat:0,ra:340,decl:-8,raZ:340,declZ:-8},
  directed:{lon:342.5,lat:0,ra:352.5,decl:-8,raZ:352.5,declZ:-8,lonZ:342.5}},
 {id:"N_MC_0",role:"significator" as const,kind:"angle",
  natal:{lon:10,lat:0,ra:100,decl:0,raZ:100,declZ:0},
  directed:{lon:22.5,lat:0,ra:112.5,decl:0,raZ:112.5,declZ:0,lonZ:22.5}}
];
const result={arc:12.5,directedArc:12.5,converse:false,date:event().date,
 natalRamc:100,directedRamc:112.5,frame:"alcabitius",
 chart:{objects:[{id:"Sun",lon:342.6,ra:355.11,decl:-5},
 {id:"Moon",lon:57.7,ra:75,decl:18},{id:"Asc",lon:12,ra:16,decl:4}],
 houses},natal:{chart:{objects:[{id:"Sun",lon:330.1,ra:340,decl:-8}],
 houses:[{id:"House1",lon:10}]}},lots:[]};
beforeEach(()=>{
 vi.mocked(isTauri).mockReturnValue(true);
 vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(result);
 sessionStorage.clear();
});
afterEach(()=>{cleanup();vi.clearAllMocks();sessionStorage.clear()});
describe("主限事件表 → Swiss ARM C 原生主限法盘完整联动",()=>{
 it("切换真实事件后旧法盘快照失效，计算完成才绑定新事件与命盘",async()=>{
  __resetTechniqueSnapshots();
  let finish!:(value:any)=>void;
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValueOnce(result)
   .mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}));
  writePrimaryEvent(event());
  const view=render(<AstroPrimaryDirectedEventPanel chart={natal}/>);
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('primarydirchart',natal)?.meta?.sourceSignature)
   .toBe(sourceSignature(natal)));
  const previous=loadTechniqueSnapshot('primarydirchart')?.content;
  expect(previous?.split('[主限法盘配置]')[0]).toMatch(/\[本命盘配置\][\s\S]*宫位宫头/);
  act(()=>writePrimaryEvent(event({degree:13.5,date:'2003-01-02 08:00:00'})));
  await waitFor(()=>expect(finish).toBeTypeOf('function'));
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('primarydirchart',natal)).toBeNull());
  expect(loadTechniqueSnapshot('primarydirchart')?.content).toBe(previous);
  await act(async()=>finish({...result,arc:13.5,directedArc:13.5,directedRamc:113.5,date:'2003-01-02 08:00:00'}));
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('primarydirchart',natal)?.content).toContain('2003-01-02'));
  view.unmount();__resetTechniqueSnapshots();
 });
 it("大规模事件点池超限只省略背景点，保留已选真事件盘和提示",async()=>{
  writePrimaryEvent(event());
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,
   eventCategory:"Z",eventPoints:normalMarkers,sourcePointLimit:4096,
   sourcePoints:[{id:"N_Sun_0",kind:"planet",lon:330,lat:0,
    ra:340,decl:-8,raZ:340,declZ:-8}],
   truncatedSourcePointIds:["N_Moon_0"]});
  render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky
   sourcePointIds={["N_Sun_0","N_MC_0","N_Moon_0"]}/>);
  expect(await screen.findByLabelText("主限三维超大点池截断说明"))
   .toHaveTextContent("另有1 个仅省略三维环境显示");
  expect(screen.getByLabelText("主限三维超大点池截断说明"))
   .toHaveTextContent("已选事件的原始弧、事件坐标和双盘均正常计算");
  expect(screen.getByRole("img",{name:/内圈主限，外圈本命/})).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
 });
 it("不能将真实已返回的点或非请求编号伪装成超限省略点",async()=>{
  for(const dropped of [["N_Sun_0"],["N_Uranus_0"]]){
   vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,
    eventCategory:"Z",eventPoints:normalMarkers,sourcePointLimit:4096,
    sourcePoints:[{id:"N_Sun_0",kind:"planet",lon:330,lat:0,
      ra:340,decl:-8,raZ:340,declZ:-8}],
    truncatedSourcePointIds:dropped});
   writePrimaryEvent(event());
   const view=render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky
    sourcePointIds={["N_Sun_0","N_MC_0","N_Moon_0"]}/>);
   expect(await screen.findByRole("alert"))
    .toHaveTextContent("主限三维超限点池存在重复或非请求事件编号");
   view.unmount();sessionStorage.clear();
  }
 });
 it("只有用户点击真实主限事件后请求精确选中弧，直接/逆向及定局参数不丢失",async()=>{
  render(<AstroPrimaryDirectedEventPanel chart={natal}/>);
  expect(screen.getByText(/请先在「主限法」真实计算的事件列表中点击/)).toBeTruthy();
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  writePrimaryEvent(event());
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
   "astro_predictive_native",expect.objectContaining({
    method:"primary_directed_chart",params:expect.objectContaining({
     eventArc:12.5,eventDate:event().date,pdFrame:"alcabitius",
     pdProjection:"ptolemy",pdTimeKey:"Ptolemy",eventCategory:"Z",
     lat:31.23,lon:121.48
    })
   })));
  await waitFor(()=>expect(screen.getByRole("table",{name:"主限事件推进星体及宫头"})).toBeTruthy());
  expect(screen.getByRole("img",{name:"返照原命双盘：内圈主限，外圈本命"})).toBeTruthy();
  expect(screen.getByText(/推进RAMC 112.500000°/)).toBeTruthy();
 });
 it("选中主限行分宫必须传递pdFrame，三维固定宫首只认Rust实际frame",async()=>{
  // Deliberately distinguish the saved table-row request from the
  // native completed response: never display stale saved geometry.
  writePrimaryEvent(event({frame:"topocentric",projection:"topocentric",
   significatorId:"N_Moon_0"}));
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,
   frame:"regiomontanus",obliquity:23.442512497531567,
   obliquityMean:23.44055439492448,eventCategory:"Z",
   eventPoints:[{
    id:"N_Sun_0",role:"promittor",kind:"planet",
    natal:{lon:330,lat:0,ra:340,decl:-8,raZ:340,declZ:-8},
    directed:{lon:342.5,lat:0,ra:352.5,decl:-8,raZ:352.5,declZ:-8}
   },{
    id:"N_Moon_0",role:"significator",kind:"planet",
    natal:{lon:216,lat:-5,ra:241,decl:-18,raZ:243,declZ:-14},
    directed:{lon:228.5,lat:-5,ra:253.5,decl:-18,raZ:255.5,declZ:-14}
   }],sampledCircles:[[{
    ra:241,decl:-18},{ra:242,decl:-17}]]});
  render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky/>);
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
   "astro_predictive_native",expect.objectContaining({
    params:expect.objectContaining({
     pdFrame:"topocentric",pdProjection:"topocentric"
    })
   })));
  const statusLabel=screen.getByRole("checkbox",{name:"主限三维显示本命定局宫首"});
  fireEvent.click(statusLabel);
  expect(screen.getByLabelText("主限三维本命宫制与宫首完整性").textContent)
   .toContain("regiomontanus · 本命固定宫首 12 个");
  expect(screen.getByLabelText("主限三维双黄赤交角").textContent)
   .toContain("23.440554395");
 });
 it("二维保留瑞士真纬推进坐标，另叠加三维迫星零纬动画终点并计算角距",()=>{
  const points=[{
    id:"D_Sun_60",role:"promittor" as const,kind:"aspect",
    natal:{lon:54,lat:0,ra:100,decl:3,raZ:80,declZ:0},
    directed:{lon:64,lat:0,ra:110,decl:3,raZ:90,declZ:0,lonZ:64}
   },{
    id:"N_Moon_0",role:"significator" as const,kind:"planet",
    natal:{lon:220,lat:-5,ra:248,decl:-18,raZ:251,declZ:-13},
    directed:{lon:230,lat:-5,ra:258,decl:-18,raZ:261,declZ:-13,lonZ:230}
   }];
  const {rerender}=render(<AstroOriginalPrimaryEventSky objects={[]}
    markers={points} ramc={100} latitude={0}
    arc={10} category="Z" significatorId="N_Moon_0"/>);
  const svg=screen.getByRole("img",{name:"真实主限事件地平天球投影"});
  expect(svg.querySelector('[data-event-point="D_Sun_60"]')
    ?.getAttribute("data-event-ra")).toBe("110.000000000");
  const endpoint=svg.querySelector('[data-3d-motion-endpoint="D_Sun_60"]');
  expect(endpoint?.getAttribute("data-3d-motion-ra")).toBe("90.000000000");
  expect(endpoint?.getAttribute("data-3d-motion-decl")).toBe("0.000000000");
  expect(endpoint?.getAttribute("data-source-category")).toBe("Z");
  expect(screen.getByLabelText("主限二维三维动画坐标口径与角距").textContent)
    .toContain("球面角距为");
  // Same two native points, but an M/axial direction rotates the moving
  // point through -arc and keeps the TRUE natal physical declination.
  rerender(<AstroOriginalPrimaryEventSky objects={[]}
    markers={points} ramc={100} latitude={0}
    arc={10} category="M" significatorId="N_Moon_0"/>);
  const m=svg.querySelector('[data-3d-motion-endpoint="D_Sun_60"]');
  expect(m?.getAttribute("data-3d-motion-ra")).toBe("90.000000000");
  expect(m?.getAttribute("data-3d-motion-decl")).toBe("3.000000000");
  expect(m?.getAttribute("data-source-category")).toBe("M");
  expect(svg.querySelector('[data-event-point="D_Sun_60"]')
    ?.getAttribute("data-event-ra")).toBe("110.000000000");
  rerender(<AstroOriginalPrimaryEventSky objects={[]}
    markers={points} ramc={100} latitude={0}
    arc={-20} category="Z" significatorId="N_MC_0"/>);
  const converse=svg.querySelector('[data-3d-motion-endpoint="D_Sun_60"]');
  expect(converse?.getAttribute("data-3d-motion-ra")).toBe("100.000000000");
  cleanup();
 });
 it("所选真实M类主限事件把类别独立送往Rust，3D采用返回的世俗采样标记",async()=>{
  writePrimaryEvent(event({category:"M",projection:"topocentric",
   significatorId:"N_Moon_0"}));
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,eventCategory:"M",
   obliquity:23.44,sampledCircles:[[{
    ra:248.88687517,decl:-60.74603175},{ra:242.1,decl:-55}
   ]],eventPoints:[{
    id:"N_Sun_0",role:"promittor",kind:"body",
    natal:{lon:330,lat:0,ra:340,decl:-8,raZ:340,declZ:-8},
    directed:{lon:342,lat:0,ra:352,decl:-8,raZ:352,declZ:-8,lonZ:342}
   },{
    id:"N_Moon_0",role:"significator",kind:"body",
    natal:{lon:216.021,lat:-5.0847,ra:241.3,decl:-18,raZ:244.5,declZ:-15},
    directed:{lon:228.521,lat:-5.0847,ra:253.8,decl:-18,
      raZ:257,declZ:-15,lonZ:228.521}
   }]});
  render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky/>);
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
    "astro_predictive_native",expect.objectContaining({params:expect.objectContaining({
     eventCategory:"M",pdProjection:"topocentric",
     eventPromittorId:"N_Sun_0",eventSignificatorId:"N_Moon_0"
    })})));
  expect(await screen.findByRole("img",{name:"真实主限事件地平天球投影"})).toBeTruthy();
  // The rendered 3D panel is WebGL-optional; its source category remains
  // visible even when the machine has no WebGL context.
  expect(screen.getByLabelText("主限位置圈类型").textContent)
   .toContain("世俗 M 类采用应星真实黄纬");
  expect(screen.getByLabelText("主限位置圈类型").textContent)
   .toContain("Swiss 2 个实测采样点");
 });
 it('释放黄道事件的位置圈沿用原版点池黄纬，并展示真实月亮坐标',async()=>{
  writePrimaryEvent(event({category:'Z',projection:'topocentric',significatorId:'N_Moon_0',
   pdOptions:{pdFramework:'release',pdtype:4}}));
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,eventCategory:'Z',
   sampledSignificatorLatitudeMode:'source-sky-latitude',obliquity:23.44,
   sampledCircles:[[{ra:248,decl:-60},{ra:242,decl:-55}]],eventPoints:[normalMarkers[0],{
    id:'N_Moon_0',role:'significator',kind:'planet',
    natal:{lon:216,lat:-5,ra:241,decl:-18,raZ:244,declZ:-14},
    directed:{lon:228,lat:-5,ra:253.5,decl:-18,raZ:256.5,declZ:-14,lonZ:228}}]});
  render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky/>);
  expect(await screen.findByLabelText('主限位置圈类型')).toHaveTextContent('位置圈采用古典星点集黄纬');
  expect(screen.getByLabelText('主限选中事件迫星应星真实坐标')).toHaveTextContent('-5.000000');
 });
 it("真实真/平均黄赤交角流向三维框架及事件位置圈，二维仍使用原生推进RA",async()=>{
  writePrimaryEvent(event({projection:"in_zodiaco_lon",category:"Z",
   significatorId:"N_Moon_0"}));
  const start={lon:54.32847355,lat:0,ra:52,decl:20,raZ:52,declZ:20};
  const point={...start,lon:66.2,ra:64.5,raZ:64.5};
  const sigStart={lon:216.021,lat:-5.084,ra:241,decl:-18,
   raZ:242.5,declZ:-13.5};
  const sigDirected={...sigStart,lon:229,ra:253.5,raZ:255};
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,
   obliquity:23.442512497531567,obliquityMean:23.44055439492448,
   eventCategory:"Z",eventPoints:[
    {id:"N_Sun_0",role:"promittor",kind:"planet",natal:start,directed:point},
    {id:"N_Moon_0",role:"significator",kind:"planet",natal:sigStart,directed:sigDirected}
   ]});
  render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky/>);
  const frame=await screen.findByLabelText("主限三维双黄赤交角");
  expect(frame.textContent).toContain("23.442512498");
  expect(frame.textContent).toContain("23.440554395");
  fireEvent.click(screen.getByRole("checkbox",{name:"主限事件显示地平线下星体"}));
  const marker=screen.getByRole("img",{name:"真实主限事件地平天球投影"})
   .querySelector('[data-event-point="N_Sun_0"]');
  expect(marker?.getAttribute("data-event-ra")).toBe("64.500000000");
  expect(marker?.getAttribute("data-event-decl")).toBe("20.000000000");
  expect(screen.getByRole("checkbox",{name:"主限三维显示真实黄道及12星座刻度"})).toBeTruthy();
 });
 it("逆向事件使用原始负弧，不被前端绝对值或出生周年改写",async()=>{
  writePrimaryEvent(event({degree:-23.6,frame:"campanus",date:"1968-10-20 08:00:00"}));
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
   ...result,converse:true,arc:23.6,directedArc:-23.6,frame:"campanus"
  });
  render(<AstroPrimaryDirectedEventPanel chart={natal}/>);
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
   "astro_predictive_native",expect.objectContaining({params:expect.objectContaining({
    eventArc:-23.6,pdFrame:"campanus"
   })})));
  expect(screen.getByText(/逆向主限弧 -23.600000°/)).toBeTruthy();
 });
 it('多圈事件保留原始大弧且验证周期化 RAMC',async()=>{
  for(const large of [732.5,-707.5]){
   writePrimaryEvent(event({degree:large}));
   vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,
    arc:Math.abs(large),directedArc:large,converse:large<0,directedRamc:112.5,
    eventCategory:'Z',eventPoints:normalMarkers});
   const view=render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky/>);
   expect(await screen.findByLabelText('主限事件弧参数')).toHaveTextContent(`${large.toFixed(6)}°`);
   expect(screen.queryByRole('alert')).toBeNull();
   view.unmount();sessionStorage.clear();
  }
  writePrimaryEvent(event({degree:732.5}));
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,
   arc:732.5,directedArc:732.5,directedRamc:113.5,eventCategory:'Z',eventPoints:normalMarkers});
  render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('主限事件弧／RAMC与所选年表事件不一致');
 });
 it("等价度分坐标、数字坐标不误判为不同本命，进阶参数变化则隔离旧事件",()=>{
  const dms={...natalParams,lat:"31n13:48",lon:"121e28:48"};
  expect(primaryNatalKey(dms)).toBe(primaryNatalKey(natalParams));
  writePrimaryEvent(event());
  expect(readPrimaryEvent(dms)?.degree).toBe(12.5);
  expect(readPrimaryEvent({...natalParams,westNodeType:"true"})).toBeNull();
  expect(readPrimaryEvent({...natalParams,topocentricMoon:false})).toBeNull();
  expect(readPrimaryEvent({...natalParams,sectBuffer:"apparent"})).toBeNull();
  const numeric={...natalParams,lat:31.23,lon:121.48,zone:"+0800"};
  expect(readPrimaryEvent(numeric)?.degree).toBe(12.5);
 });
 it('南半球选项的缺省和数值零共用事件身份，开启后仍隔离',()=>{
  writePrimaryEvent(event());
  for(const southchart of [0,false,null,'']){
   expect(readPrimaryEvent({...natalParams,southchart})?.degree).toBe(12.5);
  }
  expect(readPrimaryEvent({...natalParams,options:{southchart:0}})?.degree).toBe(12.5);
  for(const southchart of [1,true,'0','1']){
   expect(readPrimaryEvent({...natalParams,southchart})).toBeNull();
  }
  writePrimaryEvent(event({natalKey:primaryNatalKey({...natalParams,southchart:1})}));
  expect(readPrimaryEvent({...natalParams,options:{southchart:true}})?.degree).toBe(12.5);
  expect(readPrimaryEvent(natalParams)).toBeNull();
 });
 it('本命南半球读法保持来源语义，并拒绝以相反设置复用旧盘',()=>{
  const southern={...natal,params:{...natalParams,lat:-33.86,lon:151.2,options:{southchart:1}}};
  expect(buildVerifiedAstroRadix(southern).params.southchart).toBe(1);
  expect(buildVerifiedAstroRadix(southern,{southchart:true}).hasBirth).toBe(true);
  expect(buildVerifiedAstroRadix(southern,{southchart:0}).hasBirth).toBe(false);
  expect(buildVerifiedAstroRadix(natal,{southchart:0}).hasBirth).toBe(true);
  // The upstream calculator treats any nonempty string, including "0", as true.
  expect(buildVerifiedAstroRadix(natal,{southchart:'0'}).hasBirth).toBe(false);
 });
 it('主限事件区分公元前后，并把负年份与公元前纪元视为同一本命',()=>{
  const bce={...natalParams,date:'0300/04/09',ad:-1};
  const signed={...natalParams,date:'-300/04/09',ad:-1};
  const ce={...natalParams,date:'0300/04/09',ad:1};
  writePrimaryEvent(event({natalKey:primaryNatalKey(bce)}));
  expect(readPrimaryEvent(signed)?.degree).toBe(12.5);
  expect(readPrimaryEvent({...signed,ad:1})?.degree).toBe(12.5);
  expect(readPrimaryEvent({...bce,ad:undefined,options:{ad:-1}})?.degree).toBe(12.5);
  expect(readPrimaryEvent({...bce,date:'+0300-04-09'})?.degree).toBe(12.5);
  expect(readPrimaryEvent(ce)).toBeNull();
 });
 it('会改变本命或界点的古典设置变化时，不能继续使用旧事件',()=>{
  for(const [key,value] of Object.entries({leoBoundFirst:1,geminiBoundEmended:1,
    lotsDocReverse:1,lotFatherCombustAlt:1})){
   writePrimaryEvent(event());
   expect(readPrimaryEvent({...natalParams,[key]:value}),key).toBeNull();
  }
 });
 it('不把旧算法保存的事件弧送入事件法盘，新选事件仍可使用',async()=>{
  for(const stale of [event(),event({revision:'pd_method_sync_v32'}),event({revision:'pd_method_sync_v33'})]){
   sessionStorage.setItem('xuanyu.primary.original.event.v1',JSON.stringify(stale));
   expect(readPrimaryEvent(natalParams)).toBeNull();
  }
  const view=render(<AstroPrimaryDirectedEventPanel chart={natal}/>);
  expect(screen.getByText(/请先在「主限法」真实计算的事件列表中点击/)).toBeTruthy();
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  act(()=>writePrimaryEvent(event({degree:13.5,date:'2003-01-02 08:00:00'})));
  expect(JSON.parse(sessionStorage.getItem('xuanyu.primary.original.event.v1')!).revision).toBe(PD_SYNC_REV);
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
   'astro_predictive_native',expect.objectContaining({params:expect.objectContaining({eventArc:13.5})})));
  view.unmount();
 });
 it('主限行转事件法盘保留用户界表、昼夜、时钥等请求级配置而不允许篡改本命',async()=>{
  const customTermsDay=Array.from({length:12},()=>[
    ['jupiter',6],['venus',6],['mercury',6],['mars',6],['saturn',6]]);
  const customTermsNight=Array.from({length:12},()=>[
    ['saturn',8],['jupiter',7],['mercury',6],['venus',5],['mars',4]]);
  writePrimaryEvent(event({pdOptions:{pdtype:0,pdTimeKeyCustom:2.5,pdYears:1,pdDirect:0,pdConverse:1,
    pdaspects:[0,60,90],
    pdTerms:1,termsVariant:4,customTermsDay,customTermsNight,
    pdAntiscia:1,pdParallel:1,pdSignificators:['Asc'],
    date:'2099/01/01',lat:90}}));
  render(<AstroPrimaryDirectedEventPanel chart={natal}/>);
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
    'astro_predictive_native',{method:'primary_directed_chart',
      params:expect.objectContaining({date:natalParams.date,lat:natalParams.lat,
        pdTerms:1,termsVariant:4,customTermsDay,customTermsNight,
        pdTimeKeyCustom:2.5,pdYears:1,pdDirect:0,pdConverse:1,pdAntiscia:1,pdParallel:1,
        pdaspects:[0,60,90],
        pdSignificators:['Asc']})}));
  expect(readPrimaryEvent(natalParams)?.pdOptions).not.toHaveProperty('date');
  expect(readPrimaryEvent(natalParams)?.pdOptions).not.toHaveProperty('lat');
 });
 it("切换出生星盘或者变更宫制时选中弧不会串盘",()=>{
  writePrimaryEvent(event());
  expect(readPrimaryEvent({...natalParams,lon:121.49})).toBeNull();
  expect(readPrimaryEvent({...natalParams,hsys:10})).toBeNull();
  const changed={...natal,params:{...natalParams,date:"1995/01/01"}};
  render(<AstroPrimaryDirectedEventPanel chart={changed}/>);
  expect(screen.getByText(/请先在「主限法」真实计算的事件列表中点击/)).toBeTruthy();
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
 it('界限顺逆向运事件不能把上升时值弧伪造成赤经三维法盘',async()=>{
  for(const pdtype of [2,3]){
   sessionStorage.clear();
   vi.mocked(invokeUniversalBackendRpc).mockClear();
   writePrimaryEvent(event({degree:12.5,pdOptions:{pdtype}}));
   const view=render(<AstroPrimaryDirectedEventPanel chart={natal}/>);
   expect(await screen.findByRole('alert')).toHaveTextContent(/上升时值弧/);
   expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
   view.unmount();
  }
 });
 it('自定义昼夜界表或自定义岁差数值改变时清除旧主限事件',()=>{
  const first={...natalParams,customTermsDay:[[['jupiter',6]]],userAyanT0:2451545,
    userAyanDeg:20};
  writePrimaryEvent(event({natalKey:primaryNatalKey(first)}));
  expect(readPrimaryEvent(first)?.degree).toBe(12.5);
  expect(readPrimaryEvent({...first,userAyanDeg:21})).toBeNull();
  expect(readPrimaryEvent({...first,customTermsDay:[[['venus',6]]]})).toBeNull();
 });
 it("原生主限阿拉伯点按独立计算字段显示，不混作主限行星",async()=>{
  writePrimaryEvent(event());
  const lots=[{id:"Pars Spirit",lon:231.12345678,ra:221.25,decl:-8.5}];
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,lots});
  render(<AstroPrimaryDirectedEventPanel chart={natal}/>);
  await waitFor(()=>expect(screen.getByRole("button",{name:"显示主限阿拉伯点"})).toBeTruthy());
  expect(screen.queryByRole("table",{name:"主限阿拉伯点原生位置"})).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"显示主限阿拉伯点"}));
  const table=screen.getByRole("table",{name:"主限阿拉伯点原生位置"});
  expect(table.textContent).toContain("Pars Spirit");
  expect(table.textContent).toContain("231.123457");
  expect(screen.getByRole("img",{name:/内圈主限/}).querySelector('[data-body="Pars Spirit"]')).toBeNull();
 });
 it("恒星迫星＋阿拉伯点应星用真实编号与推进坐标联动表格和事件天球",async()=>{
  writePrimaryEvent(event({promittorId:"FS_Aldebaran_0",
   significatorId:"N_Pars Spirit_0"}));
  const selectedPoints=[
   {id:"FS_Aldebaran_0",role:"promittor",kind:"star",
    natal:{lon:69.01,lat:0.34,ra:70.12,decl:21.5,raZ:69.6,declZ:21.4},
    directed:{lon:80.5,lat:0.34,ra:112.5,decl:21.5,
     raZ:82.1,declZ:21.4,lonZ:80.5}},
   {id:"N_Pars Spirit_0",role:"significator",kind:"lot",
    natal:{lon:350.125,lat:0,ra:345.1,decl:-3.2,raZ:345.1,declZ:-3.2},
    directed:{lon:10.5,lat:0,ra:130.5,decl:8.1,
     raZ:130.5,declZ:-3.2,lonZ:10.5}}
  ];
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,
   eventPoints:selectedPoints});
  render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky/>);
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
   "astro_predictive_native",expect.objectContaining({params:expect.objectContaining({
    eventPromittorId:"FS_Aldebaran_0",
    eventSignificatorId:"N_Pars Spirit_0",eventArc:12.5
   })})));
  const table=await screen.findByRole("table",{
   name:"主限选中事件迫星应星真实坐标"});
  expect(table.textContent).toContain("FS_Aldebaran_0");
  expect(table.textContent).toContain("N_Pars Spirit_0");
  expect(table.textContent).toContain("0.340000°");
  expect(table.textContent).toContain("350.125000°");
  expect(table.querySelector('[data-event-source="FS_Aldebaran_0"]')).toBeTruthy();
  const sky=screen.getByRole("img",{name:"真实主限事件地平天球投影"});
  expect(sky.querySelector('[data-event-point="FS_Aldebaran_0"][data-event-role="promittor"]')).toBeTruthy();
  expect(sky.querySelector('[data-event-point="N_Pars Spirit_0"][data-event-role="significator"]')).toBeTruthy();
 });
 it("特殊迫星原生接口未返回真实坐标时拒绝法盘而不画虚构选中点",async()=>{
  writePrimaryEvent(event({promittorId:"LT_Pars Eros_0"}));
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,eventPoints:[]});
  render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky/>);
  await waitFor(()=>expect(screen.getByRole("alert").textContent)
   .toContain("LT_Pars Eros_0"));
  expect(screen.queryByRole("table",{name:"主限选中事件迫星应星真实坐标"})).toBeNull();
  expect(screen.queryByRole("img",{name:"真实主限事件地平天球投影"})).toBeNull();
 });
 it("MP/RP世俗／急动平行选中行不虚构三维迫星，仍保留真实主限双圈宫头",async()=>{
  for(const id of ["MP_Sun_HOR","RP_Mars_MER"]){
   writePrimaryEvent(event({promittorId:id,significatorId:"N_Moon_0",
    category:"M",projection:"placidus",pdOptions:{pdtype:1,
      pdParallel:1,pdRaptParallel:1}}));
   vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,
    unavailableEventMarkers:[{id,role:"promittor",
      reason:"世俗/急动平行事件为轴成相条件，Windows 三维接口没有独立迫星坐标"}],
    eventPoints:[{id:"N_Moon_0",role:"significator",kind:"body",
      natal:{lon:216,lat:-5,ra:241,decl:-18,raZ:244,declZ:-15},
      directed:{lon:228,lat:-5,ra:254,decl:-18,raZ:257,declZ:-15,lonZ:228}}],
    obliquity:23.44});
   render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky/>);
   const unavailable=await screen.findByRole("status",{
      name:"主限平行事件三维标记限制"});
   expect(unavailable.textContent).toContain(id);
   expect(unavailable.textContent).toContain("没有独立迫星坐标");
   expect(screen.getByRole("img",{name:/内圈主限/})).toBeTruthy();
   expect(screen.getByRole("table",{name:"主限事件推进星体及宫头"})).toBeTruthy();
   expect(screen.queryByRole("img",{name:"真实主限事件地平天球投影"})).toBeNull();
   expect(screen.queryByLabelText("主限三维球面画布")).toBeNull();
   cleanup();
  }
 });
 it("平行事件没有后端不支持说明时不静默吞掉迫星标记",async()=>{
  writePrimaryEvent(event({promittorId:"MP_Moon_MER",category:"M"}));
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,eventPoints:[],
    unavailableEventMarkers:[]});
  render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky/>);
  await waitFor(()=>expect(screen.getByRole("alert").textContent)
    .toContain("MP_Moon_MER"));
  expect(screen.queryByRole("img",{name:/内圈主限/})).toBeNull();
 });
 it("从普通法盘切换到三维时重新向Rust验收，不能沿用未验证标记",async()=>{
  writePrimaryEvent(event());
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,
   eventPoints:normalMarkers,obliquity:23.44});
  const view=render(<AstroPrimaryDirectedEventPanel chart={natal}/>);
  await screen.findByRole("table",{name:"主限事件推进星体及宫头"});
  expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(1);
  view.rerender(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky/>);
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(2));
  expect(await screen.findByRole("img",{name:"真实主限事件地平天球投影"})).toBeTruthy();
 });
 it("真实事件表点池输入只传编号，原生多点坐标在3D渲染与拾取复用",async()=>{
  writePrimaryEvent(event());
  const sourcePoints=[
   {id:"N_Sun_0",kind:"planet",lon:330,lat:0,ra:340,decl:-8,raZ:340,declZ:-8},
   {id:"N_Moon_0",kind:"planet",lon:216,lat:-5,ra:241,decl:-18,
    raZ:244,declZ:-15},
   {id:"D_Sun_60",kind:"aspect",lon:30,lat:0,ra:31,decl:10,
    raZ:31,declZ:10}
  ];
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,
   eventPoints:normalMarkers,obliquity:23.44,sourcePoints,
   unavailableSourcePointIds:["MP_Sun_HOR"]});
  const onPickSource=vi.fn((id:string)=>id==="N_Moon_0");
  const ids=sourcePoints.map(x=>x.id);
  render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky
   sourcePointIds={ids} onPickSource={onPickSource}/>);
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
   "astro_predictive_native",expect.objectContaining({params:expect.objectContaining({
    spherePointIds:ids})})));
  expect(await screen.findByLabelText("主限三维点位来源说明"))
   .toHaveTextContent("3 个天球点位");
  expect(screen.getByLabelText("主限三维点池缺失"))
   .toHaveTextContent("1 个");
  chooseSelectValue('主限三维从真实星点选应期','N_Moon_0');
  expect(onPickSource).toHaveBeenCalledWith("N_Moon_0");
  expect(screen.getByText(/已选择真实主限事件/).closest('.xy-toast-stack')).not.toBeNull();
 });
 it("原生全量点池非有限数据与伪字符串数字拒绘",async()=>{
  for(const invalid of [NaN,"12",null]){
   writePrimaryEvent(event());
   vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,
    eventPoints:normalMarkers,obliquity:23.44,
    sourcePoints:[{id:"N_Sun_0",kind:"planet",lon:330,lat:0,
     ra:invalid,decl:1,raZ:2,declZ:3}]});
   const view=render(<AstroPrimaryDirectedEventPanel chart={natal}
    showEventSky/>);
   await waitFor(()=>expect(screen.getByRole("alert")).toHaveTextContent(
    "全量原生点池含非有限坐标"));
   expect(screen.queryByLabelText("主限三维球面画布")).toBeNull();
   view.unmount();
  }
 });
 it("三维多点池拒绝未请求编号、重复编号及与已选事件不一致的本命坐标",async()=>{
  const good={id:"N_Sun_0",kind:"planet",lon:330,lat:0,
    ra:340,decl:-8,raZ:340,declZ:-8};
  for(const [points,message] of [
   [[good,good],"重复"],
   [[{...good,id:"N_Venus_0"}],"未请求"],
   [[{...good,ra:339}],"坐标矛盾"]
  ] as const){
   writePrimaryEvent(event());
   vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,
    eventPoints:normalMarkers,obliquity:23.44,
    sourcePoints:points});
   const view=render(<AstroPrimaryDirectedEventPanel chart={natal}
    showEventSky sourcePointIds={["N_Sun_0"]}/>);
   await waitFor(()=>expect(screen.getByRole("alert").textContent)
     .toContain(message));
   expect(screen.queryByLabelText("主限三维球面画布")).toBeNull();
   view.unmount();
  }
 });
 it("拒绝空值冒充0、重复事件角色、错类别和非有限Swiss采样",async()=>{
  for(const [changed,message] of [
   [{eventPoints:[{...normalMarkers[0],natal:{
     ...normalMarkers[0].natal,ra:null}},normalMarkers[1]]},"非有限坐标"],
   [{eventPoints:[normalMarkers[0],normalMarkers[0],normalMarkers[1]]},"重复"],
   [{eventPoints:normalMarkers,eventCategory:"M"},"事件类别"],
   [{eventPoints:normalMarkers,sampledCircles:[[
      {ra:NaN,decl:12},{ra:30,decl:20}]]},"采样位置圈"],
  ] as const){
   writePrimaryEvent(event({category:"Z"}));
   vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,...changed});
   const view=render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky/>);
   await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain(message));
   expect(screen.queryByRole("img",{name:"真实主限事件地平天球投影"})).toBeNull();
   view.unmount();
  }
 });
 it("M类事件缺少原生类别标识不能默认为Z而绘出错误三维球",async()=>{
  writePrimaryEvent(event({category:"M"}));
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,
   eventPoints:normalMarkers});
  render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky/>);
  await waitFor(()=>expect(screen.getByRole("alert").textContent)
   .toContain("事件类别"));
  expect(screen.queryByRole("img",{
   name:"真实主限事件地平天球投影"})).toBeNull();
 });
 it("普通N家族迫星缺失、非有限坐标或异事件弧均禁止伪三维输出",async()=>{
  for(const [changed,message] of [
   [{eventPoints:[]},"N_Sun_0"],
   [{eventPoints:[{...normalMarkers[0],natal:{
      ...normalMarkers[0].natal,ra:NaN}},normalMarkers[1]]},"非有限坐标"],
   [{eventPoints:normalMarkers,directedArc:18.5},"事件弧／RAMC"],
   [{eventPoints:normalMarkers,directedRamc:116.5},"事件弧／RAMC"],
  ] as const){
   sessionStorage.clear();
   writePrimaryEvent(event());
   vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,...changed});
   const view=render(<AstroPrimaryDirectedEventPanel chart={natal}
      showEventSky/>);
   await waitFor(()=>expect(screen.getByRole("alert").textContent)
    .toContain(message));
   expect(screen.queryByRole("img",{
    name:"真实主限事件地平天球投影"})).toBeNull();
   view.unmount();
  }
 });
 it("宫位输出缺失时拒绝绘制虚假的等分主限盘",async()=>{
  writePrimaryEvent(event());
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,chart:{
   objects:result.chart.objects,houses:[]}
  });
  render(<AstroPrimaryDirectedEventPanel chart={natal}/>);
  await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("缺少真实12宫"));
  expect(screen.queryByRole("img",{name:/内圈主限/})).toBeNull();
 });
 it("网页环境同样经原生 RPC 计算事件法盘，不用默认测试盘伪装",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  writePrimaryEvent(event());
  render(<AstroPrimaryDirectedEventPanel chart={natal}/>);
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
   "astro_predictive_native",expect.objectContaining({method:"primary_directed_chart"})));
  expect(screen.getByText(/主限事件法盘/)).toBeTruthy();
 });
 it("主限事件地平投影直接采用实际推进RA/赤纬和RAMC，地平上下可选择",async()=>{
  const zenith=directedHorizontal(0,0,0,0);
  expect(zenith.altitude).toBeCloseTo(90,8);
  const horizon=directedHorizontal(90,0,0,0);
  expect(horizon.altitude).toBeCloseTo(0,8);
  expect(directedHorizontal(180,0,0,0).altitude).toBeCloseTo(-90,8);
  expect(directedHorizontal(0,30,0,45).altitude).toBeCloseTo(75,8);
  writePrimaryEvent(event());
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,eventPoints:normalMarkers});
  render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky/>);
  await waitFor(()=>expect(screen.getByRole("img",{name:"真实主限事件地平天球投影"})).toBeTruthy());
  const svg=screen.getByRole("img",{name:"真实主限事件地平天球投影"});
  expect(svg.querySelectorAll("[data-event-body]").length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole("checkbox",{name:"主限事件显示地平线下星体"}));
  expect(svg.querySelectorAll("[data-event-body]").length).toBe(3);
 });
 it("年表/移动卡片都提供真实选中入口，精确返回点击行与符号方向",()=>{
  const row:any={seq:7,degree:12.5,date:event().date,
   promittorId:"N_Sun_0",significatorId:"N_MC_0",
   dcText:"顺 D",age:"12.5",promittorText:"太阳本体",
   significatorText:"MC",promittorGlyph:"☉",significatorGlyph:"MC",
   aspectGlyph:"☌",orbRange:"2002-08",isConverse:false};
  const choose=vi.fn();
  render(<PdTableView mobileViewMode="table" visibleCols={["dc"]}
   pagedRows={[row]} loading={false} setActiveLens={vi.fn()} onSelect={choose}/>);
  fireEvent.click(screen.getByRole("button",{name:"查看第7条主限事件法盘"}));
  expect(choose).toHaveBeenCalledWith(row);
  cleanup();
  render(<PdCardsView mobileViewMode="cards" pagedRows={[row]}
   loading={false} onSelect={choose}/>);
  fireEvent.click(screen.getByRole("button",{name:"选择第7条主限事件法盘"}));
  expect(choose).toHaveBeenCalledTimes(2);
 });
 it("主限D/S相位、A/C映点、PD/PC平行及T界点事件显示真实源编号",async()=>{
  for(const [id,kind,lon] of [
   ["D_Sun_60","aspect",205.25],
   ["S_Moon_90","aspect",310.125],
   ["A_Mercury_0","antiscia",128.75],
   ["C_Venus_0","antiscia",287.5],
   ["PD_Sun_0","antiscia",128.5],
   ["PC_Sun_0","antiscia",231.5],
   ["T_Jupiter_Aries","term",0]
  ] as const){
   writePrimaryEvent(event({promittorId:id,significatorId:"N_MC_0"}));
   vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,
    eventPoints:[{id,role:"promittor",kind,
     natal:{lon,lat:0,ra:lon,decl:0,raZ:lon,declZ:0},
     directed:{lon:(lon+12.5)%360,lat:0,ra:(lon+12.5)%360,
      decl:0,raZ:(lon+12.5)%360,declZ:0,lonZ:(lon+12.5)%360}},
     normalMarkers[1]]});
   render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky/>);
   await waitFor(()=>expect(screen.getByRole("table",{
    name:"主限选中事件迫星应星真实坐标"}).textContent).toContain(id));
   const marker=screen.getByRole("img",{name:"真实主限事件地平天球投影"})
    .querySelector('[data-event-point="'+id+'"]');
   // A point under the horizon is intentionally hidden unless requested.
   if(marker)expect(marker.getAttribute("data-kind")).toBe(kind);
   cleanup();
  }
 });
 it("七类虚点坐标缺失都拒绝假主限事件，而非画空转三维球",async()=>{
  for(const id of ["D_Sun_60","S_Moon_90","A_Mercury_0",
   "C_Venus_0","PD_Sun_0","PC_Sun_0","T_Jupiter_Aries"]){
   writePrimaryEvent(event({promittorId:id}));
   vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,eventPoints:[]});
   render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky/>);
   await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain(id));
   expect(screen.queryByRole("table",{
    name:"主限选中事件迫星应星真实坐标"})).toBeNull();
   cleanup();
  }
 });
 });
