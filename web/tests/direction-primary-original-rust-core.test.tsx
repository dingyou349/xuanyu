import {chooseSelectElementValue} from './helpers/select';
import {beforeEach,describe,expect,it,vi} from "vitest";
import React from "react";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {fetchPrimaryDirections,formatPdRawRow,formatPdOrbRange} from "../src/direction/primaryDirectionEngine";
import {AstroPrimaryDirectionTable} from "../src/direction/AstroPrimaryDirectionTable";
const native=vi.hoisted(()=>({enabled:true,invoke:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:()=>native.enabled,
 invokeUniversalBackendRpc:native.invoke,
}));
const params={
 date:"2024/04/05",time:"05:06:00",zone:"-08:00",lat:"57S52",lon:"124W46",
 pdProjection:"ptolemy",pdFrame:"alcabitius",pdTimeKey:"Ptolemy",
 pdtype:0,pdDirect:1,pdConverse:1,pdYears:100,pdaspects:[0,60,90,120,180]
};
const chart={params:{date:params.date,time:params.time,zone:params.zone,
 lat:params.lat,lon:params.lon},result:{chart:{objects:[{id:"Sun",lon:15}]}}};
const golden:{
 pdlist:[number,string,string,string,string][];count:number;projection:string;limitations:string[]
}={
 pdlist:[
 [8.423594058688536,"N_Sun_0","N_Mercury_0","Z","2032-09-07 03:47:02"],
 [-9.611153258212141,"N_Mercury_0","N_Sun_0","Z","2033-11-14 14:48:09"],
 ],count:2,projection:"ptolemy",limitations:["Fortuna and Vertex not migrated"]
};
beforeEach(()=>{
 native.enabled=true;
 native.invoke.mockReset().mockResolvedValue(golden);
});
describe("星运主限表 genuine Rust five-field Windows source response",()=>{
 it("原版五字段真实原版对拍经过非模拟本地桥进入格式化主限表",async()=>{
  const result=await fetchPrimaryDirections(params);
  expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",{
   method:"primary_direction",params
  });
  expect(result.rows).toHaveLength(2);
  expect(result.rows[0]).toMatchObject({degree:8.423594058688536,
    promittorId:"N_Sun_0",significatorId:"N_Mercury_0",
    date:"2032-09-07 03:47:02",category:"Z"});
  expect(result.rows[1].isConverse).toBe(true);
  expect(result.warning).toMatch(/仍未全量核销/);
  expect(result.error).toBeUndefined();
 });
 it("真实 Flatlib Legacy 3617 条独立出生盘五字段原版对拍，且不冒充 Ptolemy",async()=>{
  const q={...params,pdProjection:'horosa_legacy'};
  native.invoke.mockResolvedValueOnce({...golden,projection:'horosa_legacy'});
  const result=await fetchPrimaryDirections(q);
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{
   method:'primary_direction',params:q
  });
  expect(result.rows).toHaveLength(2);
  expect(result.warning).toContain('Flatlib');
  expect(result.warning).toContain('3,617 条五字段事件');
  expect(result.warning).not.toContain('Ptolemy 默认黄道主限已通过四组');
 });
 it('真实 15 恒星与阿拉伯点宫始点扩展参数贯通原生主限及原版对拍范围提示',async()=>{
  const q={...params,pdSignificators:['Stars','Lots','Cusps','Spirit','Syzygy'],
    pdPromissorTypes:['stars','lots','cusps'],zodiacal:1,siderealAyanamsa:'fagan_bradley'};
  native.invoke.mockResolvedValueOnce({...golden,zodiacal:'Sidereal',siderealAyanamsa:'fagan_bradley'});
  const result=await fetchPrimaryDirections(q);
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{method:'primary_direction',params:q});
  expect(result.rows).toHaveLength(2);
  expect(result.warning).toContain('27 组真实出生盘独立五字段校验');
  expect(result.warning).toContain('未来精神点、恒星固定星与中间宫始点');
  expect(result.warning).toContain('其他日期、岁差制与参数交叉组合');
 });
 it('公元前 44 年主限五字段时间字符串原样透传，不截掉负年符号',async()=>{
  const q={...params,date:'0044/03/15',ad:-1,pdProjection:'horosa_legacy'};
  native.invoke.mockResolvedValueOnce({...golden,projection:'horosa_legacy',
    pdlist:[[0.03246272134023973,'D_Pars Fortuna_60','N_MC_0','Z','-44-03-27 07:33:43']],count:1});
  const result=await fetchPrimaryDirections(q);
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{method:'primary_direction',params:q});
  expect(result.rows[0].date).toBe('-44-03-27 07:33:43');
  expect(result.warning).toContain('公元前 44 年');
 });
 it("Placidus/Regio/Campanus/Topo 原生几何投影参数原样传入，显示独立原版对拍边界",async()=>{
  for (const projection of ["placidus","regiomontanus","campanus","topocentric"]){
    native.invoke.mockResolvedValueOnce({...golden,projection});
    const q={...params,pdProjection:projection,pdtype:1};
    const result=await fetchPrimaryDirections(q);
    expect(native.invoke).toHaveBeenLastCalledWith("astro_predictive_native",{
      method:"primary_direction",params:q
    });
    expect(result.rows).toHaveLength(2);
    expect(result.warning).toMatch(/已通过 1990 年五字段完整出生盘校验/);
    expect(result.warning).not.toContain("默认黄道主限已通过四组");
  }
 });
 it('极下半弧、黄道斜升差、赤经直推三种原版非合相投影直接透传真实多相位参数',async()=>{
  for(const pdProjection of ['placidus_under_pole','zodiacal','ra_direct']){
   const q={...params,pdProjection,pdtype:0,pdaspects:[0,60,90],pdYears:30};
   native.invoke.mockResolvedValueOnce({...golden,projection:pdProjection});
   const result=await fetchPrimaryDirections(q);
   expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{
    method:'primary_direction',params:q
   });
   expect(result.rows).toHaveLength(2);
   expect(result.warning).toContain('已通过 1990 年五字段完整出生盘校验');
   expect(result.error).toBeUndefined();
  }
 });
 it("Along Ecliptic 下发投影并说明已对照安装版的范围",async()=>{
  native.invoke.mockResolvedValueOnce({...golden,projection:"in_zodiaco_lon"});
  const q={...params,pdProjection:"in_zodiaco_lon",pdtype:0};
  const result=await fetchPrimaryDirections(q);
  expect(native.invoke).toHaveBeenLastCalledWith("astro_predictive_native",{
    method:"primary_direction",params:q
  });
  expect(result.rows).toHaveLength(2);
  expect(result.warning).toMatch(/对照安装版的多组出生盘、顺逆与扩展设置/);
  expect(result.warning).toMatch(/其他参数组合仍需继续核验/);
  expect(result.warning).not.toContain("默认黄道主限已通过四组");
 });

 it('恒星黄道主限 47 岁差制和自定义 SIDM_USER 下发真实参数且不冒用热带原版原版对拍',async()=>{
  for(const [mode,options] of [
    ['lahiri',{}],
    ['fagan_bradley',{}],
    ['user',{userAyanT0:2451545,userAyanDeg:24.5}]
  ] as const){
   const q={...params,zodiacal:1,siderealAyanamsa:mode,...options};
   native.invoke.mockResolvedValueOnce({...golden,zodiacal:'Sidereal',
     siderealAyanamsa:mode,ayanamsaValue:24.5});
   const result=await fetchPrimaryDirections(q);
   expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{
     method:'primary_direction',params:q
   });
   expect(result.rows).toHaveLength(2);
   expect(result.warning).toContain('SIDEREAL');
   expect(result.warning).toContain(mode);
   if(mode==='user') {
    expect(result.warning).toContain('当前岁差制或投影尚无完整独立出生盘五字段校验');
   } else {
    expect(result.warning).toContain('已完成 1990 年桌面端出生盘完整五字段校验');
    expect(result.warning).toContain('真交点按独立 Lahiri 模式切换并恢复');
   }
   expect(result.warning).not.toContain('默认黄道主限已通过四组');
  }
 });
 it('Release 独立 Hyleg/Anareta 五列事件与原版免责声明，不混作已验默认主限',async()=>{
  const q={...params,pdFramework:'release',pdtype:0};
  const releaseInfo={
    hyleg:{name:'Moon',lon:280,house:10,sect:'nocturnal'},
    candidates:[
       {name:'Moon',lon:280,house:10,aphetic:true,chosen:true},
       {name:'Sun',lon:275,house:10,aphetic:true,chosen:false},
       {name:'Asc',lon:5,house:1,aphetic:true,chosen:false}
    ],anaretaCount:31,priority:[1,10,11,7,9],
    alcocoden:{winner:{planet:'Venus',score:3,hasAspect:true,aspect:0},
      candidates:[{planet:'Venus',score:3,hasAspect:true,aspect:0}],
      note:'仅作技术识别，不输出行星年与寿命估值。'},
    disclaimer:'释放框架为古典寿限技术的还原，仅展示定向弧与对应年龄，不应据以预测真实寿命。'
};
  native.invoke.mockResolvedValueOnce({...golden,pdFramework:'release',pdReleaseInfo:releaseInfo,
   pdlist:[[8.425,'D_Saturn_90','N_Moon_0','Z','2032-09-07 03:47:02']],count:1});
  const result=await fetchPrimaryDirections(q);
  expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native',{
   method:'primary_direction',params:q
  });
  expect(result.releaseInfo).toEqual(releaseInfo);
  expect(result.rows).toHaveLength(1);
  expect(result.rows[0]).toMatchObject({promittorId:'D_Saturn_90',
    significatorId:'N_Moon_0',category:'Z'});
  expect(result.warning).toMatch(/Hyleg/);
  expect(result.warning).toContain('不用于预测真实寿命');
  expect(result.warning).not.toContain('默认黄道主限已通过四组');
 });
 it('使用真实仅含 pd 的接口响应，框架说明跟随已计算的结果',async()=>{
  native.invoke.mockResolvedValue({pd:golden.pdlist});
  render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  const frame=screen.getByLabelText('主限计算框架');
  expect(screen.queryByLabelText('主限框架说明')).toBeNull();
  chooseSelectElementValue(frame,'release');
  expect(screen.queryByLabelText('主限框架说明')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  const note=await screen.findByLabelText('主限框架说明');
  expect(note).toHaveTextContent('应星＝hyleg');
  expect(note).toHaveTextContent('不应据以预测真实寿命');
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',
   expect.objectContaining({params:expect.objectContaining({pdFramework:'release'})}));
  chooseSelectElementValue(frame,'bounds');
  expect(screen.getByLabelText('主限框架说明')).toHaveTextContent('应星＝hyleg');
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  await waitFor(()=>expect(screen.getByLabelText('主限框架说明')).toHaveTextContent('应星＝上升 ASC'));
  chooseSelectElementValue(frame,'aspect');
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  await waitFor(()=>expect(screen.queryByLabelText('主限框架说明')).toBeNull());
 });
 it('从顺逆界限向运切换 Release 时清理 pdtype 2/3，不把旧上升时值模式送入释放框架',async()=>{
   const fromTerm={...chart,params:{...chart.params,pdtype:3,pdFramework:'aspect'}};
   render(<AstroPrimaryDirectionTable chart={fromTerm}/>);
   fireEvent.click(screen.getByRole('button',{name:'更多参数'}));
   const direction=screen.getByRole('combobox',{name:'主限方向'});
   expect(direction).toHaveAttribute('data-value','3');
   chooseSelectElementValue(screen.getByLabelText('主限计算框架'),'release');
   expect(direction).toHaveAttribute('data-value','0');
   expect(screen.queryByLabelText('主限框架说明')).toBeNull();
 });
 it('原版界行不是普通相位主限或附加 pdTerms，真实回传五列 T_→ASC',async()=>{
  const q={...params,pdFramework:'bounds',pdTerms:0,termsVariant:2};
  native.invoke.mockResolvedValueOnce({
   ...golden,pdFramework:'bounds',termsVariant:2,
   pdlist:[[31.25,'T_Jupiter_Aries','N_Asc_0','Z','2055-07-05 12:00:00']],
   count:1
  });
  const result=await fetchPrimaryDirections(q);
  expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native',{
   method:'primary_direction',params:q
  });
  expect(result.rows).toHaveLength(1);
  expect(result.rows[0]).toMatchObject({
   promittorId:'T_Jupiter_Aries',significatorId:'N_Asc_0',
   degree:31.25,category:'Z'
  });
  expect(result.warning).toMatch(/60个界分界线/);
  expect(result.warning).not.toContain('默认黄道主限已通过四组');
 });
 it('界行页面恢复框架，切换迦勒底和自定义昼夜界，请求独立框架并下发清空夜表',async()=>{
  const sourceChart={...chart,params:{...chart.params,pdFramework:'bounds',
   termsVariant:3}};
  render(<AstroPrimaryDirectionTable chart={sourceChart}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
   'astro_predictive_native',expect.objectContaining({
    method:'primary_direction',params:expect.objectContaining({
     pdFramework:'bounds',termsVariant:3,pdTerms:0
    })
   })));
  const select=screen.getByLabelText('主限计算框架');
  expect(select).toHaveAttribute('data-value','bounds');
  expect(await screen.findByLabelText('主限框架说明')).toHaveTextContent('应星＝上升 ASC');
  fireEvent.click(screen.getByRole('button',{name:/扩展/}));
  const variant=screen.getByLabelText('主限界表版本');
  chooseSelectElementValue(variant,'4');
  fireEvent.click(screen.getByRole('button',{name:/应用并重新计算/}));
  expect(await screen.findByRole('alert')).toHaveTextContent(/自定义界表/);
  const day=Array.from({length:12},()=>[
   ['jupiter',6],['venus',6],['mercury',6],['mars',6],['saturn',6]
  ]);
  fireEvent.change(screen.getByLabelText('主限自定义界表JSON'),{
   target:{value:JSON.stringify({day})}
  });
  fireEvent.click(await screen.findByRole('button',{name:/重新计算|已同步/}));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   'astro_predictive_native',{method:'primary_direction',
    params:expect.objectContaining({
     pdFramework:'bounds',pdTerms:0,termsVariant:4,
     customTermsDay:day,customTermsNight:null
    })}));
  chooseSelectElementValue(select,'aspect');
  expect(screen.queryByText(/独立界行框架/)).toBeNull();
 });
 it('原版顺逆界限向运下发pdtype=2/3和界表，不冒充已验Ptolemy默认原版对拍',async()=>{
  for(const pdtype of [2,3]){
   native.invoke.mockResolvedValueOnce({...golden,
    pdtype,pdFramework:'aspect',pdlist:[[4.25,'T_Mars_Cancer',
     'N_Asc_0','T','2028-07-05 12:00:00']],count:1});
   const q={...params,pdFramework:'aspect',pdtype,termsVariant:3,pdTerms:0};
   const result=await fetchPrimaryDirections(q);
   expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{
    method:'primary_direction',params:q
   });
   expect(result.rows).toHaveLength(1);
   expect(result.rows[0]).toMatchObject({category:'T',promittorId:'T_Mars_Cancer'});
   expect(result.rows[0].degree).toBe(4.25);
   expect(result.rows[0].dcText).toBe(pdtype===3?'逆界 ◀':'顺界 ▶');
   expect(result.rows[0].isConverse).toBe(pdtype===3);
   expect(result.warning).toMatch(/TermDirection/);
   expect(result.warning).not.toContain('默认黄道主限已通过四组');
  }
 });
 it('界限逆时针模式支持从保存盘读取及自定义昼夜界表传参，不误启用普通pdTerms',async()=>{
  const source={...chart,params:{...chart.params,pdtype:3,termsVariant:3}};
  render(<AstroPrimaryDirectionTable chart={source}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
    'astro_predictive_native',expect.objectContaining({params:
      expect.objectContaining({pdtype:3,termsVariant:3,pdTerms:0})})));
  fireEvent.click(screen.getByRole('button',{name:'更多参数'}));
  const choice=screen.getByRole('combobox',{name:'主限方向'});
  expect(choice).toHaveAttribute('data-value','3');
  fireEvent.click(screen.getByRole('button',{name:/扩展/}));
  chooseSelectElementValue(screen.getByLabelText('主限界表版本'),'4');
  fireEvent.click(screen.getByRole('button',{name:/应用并重新计算/}));
  const day=Array.from({length:12},()=>[
   ['jupiter',6],['venus',6],['mercury',6],['mars',6],['saturn',6]]);
  fireEvent.change(screen.getByLabelText('主限自定义界表JSON'),{
   target:{value:JSON.stringify({day})}
  });
  fireEvent.click(await screen.findByRole('button',{name:/重新计算|已同步/}));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   'astro_predictive_native',{method:'primary_direction',
    params:expect.objectContaining({pdtype:3,termsVariant:4,
      pdTerms:0,customTermsDay:day,customTermsNight:null})}));
 });
 it("网页端服务不可达时如实报错并拒绝假主限事件",async()=>{
  native.enabled=false;
  native.invoke.mockRejectedValueOnce(new Error("本地预测服务不可达"));
  const result=await fetchPrimaryDirections(params);
  expect(result.rows).toHaveLength(0);
  expect(result.error).toMatch(/不可达/);
  expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",
   expect.objectContaining({method:"primary_direction"}));
 });
 it("主限结果工作台不向用户显示内部核验记录",async()=>{
  render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
  await screen.findByRole('button',{name:'已同步'});
  expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",
   expect.objectContaining({method:"primary_direction"}));
  expect(screen.queryByLabelText("主限部分范围说明")).toBeNull();
 });
 it("主限自定义时钥真实可编辑，不能用默认1度静默替代",async()=>{
  render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
  fireEvent.click(screen.getByRole('button',{name:'更多参数'}));
  const field=screen.getByRole('combobox',{name:'主限时间钥匙'});
  expect(field).toBeTruthy();
  chooseSelectElementValue(field,"User");
  const custom=screen.getByLabelText("主限自定义时钥每年度数") as HTMLInputElement;
  expect(custom.value).toBe("1.00");
  fireEvent.focus(custom);
  fireEvent.change(custom,{target:{value:"2.5"}});
  expect(custom.value).toBe("2.5");
  fireEvent.blur(custom);
  expect(custom.value).toBe("2.50");
  expect(custom).toHaveAttribute('aria-valuenow','2.5');
 });
 it("影响期窗口随列设置变化，事件日期保持不变且无需重新请求 Rust",async()=>{
  const eventDate=golden.pdlist[0][4];
  const originalRange=formatPdOrbRange(eventDate,0.25);
  const expandedRange=formatPdOrbRange(eventDate,1);
  expect(originalRange).not.toBe(expandedRange);
  render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
  await screen.findByRole("button",{name:"已同步"});
  fireEvent.click(screen.getByRole("button",{name:"列"}));
  const orbColumn=screen.getByRole("checkbox",{name:/^影响期$/});
  if(orbColumn.getAttribute("aria-checked")==="false")fireEvent.click(orbColumn);
  await waitFor(()=>expect(screen.getAllByText(originalRange).length).toBeGreaterThan(0));
  expect(native.invoke).toHaveBeenCalledTimes(1);
  const field=screen.getByText("影响期(年)").parentElement?.querySelector("input") as HTMLInputElement;
  expect(field).toBeTruthy();
  fireEvent.change(field,{target:{value:"1"}});
  expect(field.value).toBe("1");
  expect(screen.getAllByText(expandedRange).length).toBeGreaterThan(0);
  expect(screen.queryByText(originalRange)).toBeNull();
  expect(screen.getAllByText(eventDate).length).toBeGreaterThan(0);
  expect(native.invoke).toHaveBeenCalledTimes(1);
  fireEvent.change(field,{target:{value:"9"}});
  expect(field.value).toBe("9");
 });
 it("无效影响期不被格式化成虚假时间范围",()=>{
  expect(formatPdOrbRange("bad date",1)).toBe("—");
  expect(formatPdOrbRange(golden.pdlist[0][4],Number.NaN)).toBe("—");
  expect(formatPdOrbRange("",1)).toBe("—");
 });
 it("三套界、映点、赤纬平行以及自选宫头参数原样交给原生主限",async()=>{
  const options={...params,pdTerms:1,termsVariant:2,pdAntiscia:1,
   pdParallel:1,pdSignificators:["Desc","IC","Spirit","Cusps"],
   pdPromissorTypes:["cusps"],pdYears:400,pdTimeKey:"User",pdTimeKeyCustom:2.5};
  await fetchPrimaryDirections(options);
  expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",{
   method:"primary_direction",params:options
  });
 });
 it("本命经纬度使用真实 lat/lon，不会偷偷落回北京占位值",async()=>{
  const chartWithLatLon={...chart,params:{date:params.date,time:params.time,
    zone:params.zone,lat:"57S52",lon:"124W46"}};
  render(<AstroPrimaryDirectionTable chart={chartWithLatLon} chartParams={{
    date:params.date,time:params.time,zone:params.zone
  }}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",
    expect.objectContaining({params:expect.objectContaining({lat:"57S52",lon:"124W46"})})));
 });
 it("本命经纬度缺失时明确报错，不能依赖 UI 默认地理坐标",async()=>{
  render(<AstroPrimaryDirectionTable chart={{params:{date:params.date,time:params.time,
    zone:params.zone},result:{chart:{objects:[{id:"Sun",lon:10}]}}}}
    chartParams={{date:params.date,time:params.time,zone:params.zone}}/>);
  await waitFor(()=>expect(screen.getByRole("alert")).toHaveTextContent(/真实经纬度/));
  expect(native.invoke).not.toHaveBeenCalled();
 });
  it("本命时区、经纬及岁差变化先拒绝旧盘，完成真实本命重排后才重新请求主限",async()=>{
   const first={date:params.date,time:params.time,zone:"+08:00",lat:0,lon:0,
    hsys:24,zodiacal:1,siderealAyanamsa:"true_citra"};
   const original={...chart,params:{...chart.params,...first}};
   const {rerender}=render(<AstroPrimaryDirectionTable chart={original} chartParams={first}/>);
   await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
    "astro_predictive_native",expect.objectContaining({
     method:"primary_direction",params:expect.objectContaining({
      lat:0,lon:0,hsys:24,zodiacal:1,siderealAyanamsa:"true_citra"
     })
    })
   ));
   const calls=native.invoke.mock.calls.length;
   const changed={...first,zone:"-07:00",hsys:0,lon:-99,
    siderealAyanamsa:"krishnamurti_vp291"};
   rerender(<AstroPrimaryDirectionTable chart={original} chartParams={changed}/>);
   await waitFor(()=>expect(screen.getByRole("alert")).toHaveTextContent(/与当前星盘不一致/));
   expect(native.invoke.mock.calls.length).toBe(calls);
   const recalculated={...chart,params:{...chart.params,...changed}};
   rerender(<AstroPrimaryDirectionTable chart={recalculated} chartParams={changed}/>);
   await waitFor(()=>expect(native.invoke.mock.calls.length).toBeGreaterThan(calls));
   expect(native.invoke).toHaveBeenLastCalledWith("astro_predictive_native",
    expect.objectContaining({method:"primary_direction",params:expect.objectContaining({
     zone:"-07:00",lon:-99,hsys:0,zodiacal:1,siderealAyanamsa:"krishnamurti_vp291"
    })}));
  });
 it("没有真实星盘时主限表不触发系统默认 2000 年计算",async()=>{
  render(<AstroPrimaryDirectionTable chartParams={params}/>);
  expect(await screen.findByRole("alert")).toHaveTextContent(/没有真实出生星盘/);
  expect(native.invoke).not.toHaveBeenCalled();
 });
});

