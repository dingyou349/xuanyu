import React from 'react';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {AstroUnifiedProgressionPanel} from '../src/direction/AstroUnifiedProgressionPanel';
import {SwissProgressionPanel} from '../src/direction/AstroSwissOriginalPanels';
import {AstroSiderealProgressionPanel} from '../src/direction/AstroSiderealProgressionPanel';
import {setDirectionCalculationCacheSource} from '../src/direction/directionCalculationCache';
import {setProgressionTime} from './helpers/progressionTime';
import {chooseSelectValue} from './helpers/select';

const native=vi.hoisted(()=>({invoke:vi.fn(),chart:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:()=>true,invokeUniversalBackendRpc:native.invoke,calculateChartNative:native.chart,
}));

const sourceId='progression-natal-1';
const natal={calculationId:sourceId,params:{date:'2000/01/01',time:'12:00:00',zone:'+08:00',
 lat:'30n00',lon:'120e00',hsys:1,zodiacal:0,siderealAyanamsa:'lahiri'},
 result:{chart:{objects:[{id:'Sun',lon:100},{id:'Moon',lon:170}]}}};
const wheel=(lon:number)=>({result:{chart:{objects:[{id:'Sun',lon},{id:'Moon',lon:lon+70}]}}});
const progression=(targetDate?:string)=>({ageDays:100,methods:
 ['secondary','tertiary','minor'].map((method,i)=>({method,
  label:['Secondary Progression','Tertiary Progression','Minor Progression'][i],
  jd:2450000+i,progressedDate:{date:`${targetDate==='2030-06-15'?'2001':'2000'}-02-0${i+1}`,
   time:'10:00',timeFull:'10:00:30'},
  positions:[{id:'Sun',lon:200+i,sign:'Libra',signlon:20+i,speed:1}],aspectsToNatal:[],
 }))});

type Panel='desktop tropical'|'desktop sidereal'|'mobile tropical'|'mobile sidereal';
const panels:Panel[]=['desktop tropical','desktop sidereal','mobile tropical','mobile sidereal'];
const sidereal=(panel:Panel)=>panel.includes('sidereal');
const initialCharts=(panel:Panel)=>sidereal(panel)?2:1;
const panelElement=(panel:Panel,chart=natal)=>panel==='desktop tropical'
 ? <AstroUnifiedProgressionPanel mode="tropical" chart={chart} chartParams={chart.params}/>
 : panel==='desktop sidereal'
 ? <AstroUnifiedProgressionPanel mode="sidereal" chart={chart} chartParams={chart.params}/>
 : panel==='mobile tropical'
 ? <SwissProgressionPanel chart={chart} chartParams={chart.params} initialTargetMode="date"/>
 : <AstroSiderealProgressionPanel chart={chart} chartParams={chart.params}/>;
const progressCalls=()=>native.invoke.mock.calls.filter(([,args])=>args?.method==='progressions').length;
const visibleWheel=()=>screen.findByRole('img',{name:/推运双盘/});
const setTargetDate=(panel:Panel,date:string)=>{
 setProgressionTime(sidereal(panel)?'恒星推运':'推运',date);
};
const selectMethod=(panel:Panel,method:'tertiary'|'minor')=>{
 if(panel==='mobile tropical')chooseSelectValue('推运方法',method);
 else fireEvent.click(screen.getByRole('radio',{name:method==='tertiary'?/三次推运/:/小推运/}));
};

beforeEach(()=>{
 localStorage.clear();
 setDirectionCalculationCacheSource(null);
 setDirectionCalculationCacheSource(sourceId);
 native.invoke.mockReset().mockImplementation(async (_name,args)=>progression(args?.params?.targetDate));
 native.chart.mockReset().mockImplementation(async ({name})=>wheel(name==='恒星本命盘'?110:210));
});
afterEach(()=>setDirectionCalculationCacheSource(null));

describe('推运双盘重复进入',()=>{
 it.each(panels)('%s 卸载再进入时复用推运数据与完整双盘',async panel=>{
  const first=render(panelElement(panel));
  await visibleWheel();
  expect(progressCalls()).toBe(1);
  expect(native.chart).toHaveBeenCalledTimes(initialCharts(panel));
  for(const [request] of native.chart.mock.calls)expect(request).toMatchObject({kind:'astrology',fullAstrology:true});
  first.unmount();
  render(panelElement(panel));
  const svg=await visibleWheel();
  expect(progressCalls()).toBe(1);
  expect(native.chart).toHaveBeenCalledTimes(initialCharts(panel));
  expect(svg.querySelector('[data-chart="本命"][data-body="Sun"]'))
   .toHaveAttribute('data-longitude',sidereal(panel)?'110.000000':'100.000000');
  expect(svg.querySelector('[data-chart="推运"][data-body="Sun"]'))
   .toHaveAttribute('data-longitude','210.000000');
 });

 it.each(panels)('%s 刷新 AI 快照后再次进入使用刷新后的推运数据',async panel=>{
  const first=render(panelElement(panel));
  await visibleWheel();
  const refreshed=progression();
  refreshed.methods=refreshed.methods.map(method=>({...method,positions:[{...method.positions[0],lon:205,signlon:25}]}));
  native.invoke.mockResolvedValueOnce(refreshed);
  const detail:{module:string;snapshotText?:string}={module:sidereal(panel)?'vedicprog':'prog'};
  act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
  await waitFor(()=>expect(detail.snapshotText).toBeTruthy());
  expect(progressCalls()).toBe(2);
  first.unmount();
  render(panelElement(panel));
  await visibleWheel();
  const table=screen.getByRole('table',{name:panel==='mobile tropical'?'瑞士星历推进行星表':
   sidereal(panel)?'恒星制推运位置':'推运位置'});
  expect(table).toHaveTextContent('25');
  expect(progressCalls()).toBe(2);
 });

 it.each(panels)('%s 离开在途完整盘后立即回来复用同一请求',async panel=>{
  const pending:Array<{name:string;resolve:(value:any)=>void}>=[];
  native.chart.mockImplementation(({name})=>new Promise(resolve=>pending.push({name,resolve})));
  const first=render(panelElement(panel));
  await waitFor(()=>expect(pending).toHaveLength(initialCharts(panel)));
  first.unmount();
  render(panelElement(panel));
  await waitFor(()=>expect(progressCalls()).toBe(1));
  await screen.findByRole('table',{name:panel==='mobile tropical'?'瑞士星历推进行星表':
   sidereal(panel)?'恒星制推运位置':'推运位置'});
  expect(pending).toHaveLength(initialCharts(panel));
  await act(async()=>{for(const request of pending)request.resolve(wheel(request.name==='恒星本命盘'?110:210));});
  const svg=await visibleWheel();
  expect(svg.querySelector('[data-chart="推运"][data-body="Sun"]')).toHaveAttribute('data-longitude','210.000000');
 });

 it.each(panels)('%s 改变目标日期后请求新的实际推运历元',async panel=>{
  render(panelElement(panel));
  await visibleWheel();
  const count=initialCharts(panel);
  setTargetDate(panel,'2030-06-15');
  await waitFor(()=>expect(native.chart).toHaveBeenCalledTimes(count+1));
  expect(native.chart).toHaveBeenLastCalledWith(expect.objectContaining({fullAstrology:true,
   params:expect.objectContaining({date:'2001/02/01',time:'10:00:30',birth:'2001/02/01 10:00:30'})}));
  await visibleWheel();
 });

 it.each(panels)('%s 宫制、出生坐标和岁差改变时重新请求完整盘',async panel=>{
  let chart=natal;
  const view=render(panelElement(panel,chart));
  await visibleWheel();
  let count=initialCharts(panel);
  for(const [key,value] of [['hsys',10],['lat','39n54'],['lon','116e24'],['siderealAyanamsa','raman']] as const){
   if(panel==='mobile sidereal'&&key==='siderealAyanamsa'){
    chooseSelectValue('岁差制式',value);
   }else{
    chart={...chart,params:{...chart.params,[key]:value}};
    view.rerender(panelElement(panel,chart));
   }
   const before=count;
   count+=initialCharts(panel);
   await waitFor(()=>expect(native.chart).toHaveBeenCalledTimes(count));
   expect(native.chart.mock.calls.slice(before).every(([request])=>request.params[key]===value)).toBe(true);
   await visibleWheel();
  }
 });

 it.each(panels)('%s 三种推运方法都能跨卸载各自复用完整盘',async panel=>{
  const view=render(panelElement(panel));
  await visibleWheel();
  let count=initialCharts(panel);
  for(const method of ['tertiary','minor'] as const){
   selectMethod(panel,method);
   count++;
   await waitFor(()=>expect(native.chart).toHaveBeenCalledTimes(count));
   await visibleWheel();
  }
  view.unmount();
  render(panelElement(panel));
  await visibleWheel();
  for(const method of ['tertiary','minor'] as const){
   selectMethod(panel,method);
   await visibleWheel();
   expect(native.chart).toHaveBeenCalledTimes(count);
  }
  expect(progressCalls()).toBe(1);
 });

 it('桌面推运的返回标签相同时仍按实际方法分别保留完整盘',async()=>{
  const response=progression();
  native.invoke.mockResolvedValue({...response,methods:response.methods.map(method=>({...method,label:'推进'}))});
  const view=render(panelElement('desktop tropical'));
  await visibleWheel();
  for(const [method,count] of [['tertiary',2],['minor',3]] as const){
   selectMethod('desktop tropical',method);
   await waitFor(()=>expect(native.chart).toHaveBeenCalledTimes(count));
   await visibleWheel();
  }
  view.unmount();
  render(panelElement('desktop tropical'));
  await visibleWheel();
  expect(native.chart).toHaveBeenCalledTimes(3);
 });

 it.each(panels)('%s 相同资料新本命代次立即隐藏旧双盘并重新取完整盘',async panel=>{
  const view=render(panelElement(panel));
  await visibleWheel();
  const pending:Array<{name:string;resolve:(value:any)=>void}>=[];
  native.chart.mockImplementation(({name})=>new Promise(resolve=>pending.push({name,resolve})));
  setDirectionCalculationCacheSource('progression-natal-2');
  view.rerender(panelElement(panel,{...natal,calculationId:'progression-natal-2'}));
  expect(screen.queryByRole('img',{name:/推运双盘/})).toBeNull();
  await waitFor(()=>expect(pending).toHaveLength(initialCharts(panel)));
  await act(async()=>{for(const request of pending)request.resolve(wheel(request.name==='恒星本命盘'?120:220));});
  const svg=await visibleWheel();
  expect(svg.querySelector('[data-chart="推运"][data-body="Sun"]')).toHaveAttribute('data-longitude','220.000000');
 });

 it.each(panels)('%s 空完整盘不缓存并允许显式重试',async panel=>{
  let attempts=0;
  native.chart.mockImplementation(async ({name})=>{
   if(name==='恒星本命盘')return wheel(110);
   return ++attempts===1?{result:{chart:{objects:[]}}}:wheel(210);
  });
  const view=render(panelElement(panel));
  expect(await screen.findByRole('alert')).toHaveTextContent('推运盘');
  const retry=panel.startsWith('desktop')?'确定':panel==='mobile tropical'?'重试推运盘':'重试排盘';
  fireEvent.click(screen.getByRole('button',{name:retry}));
  await visibleWheel();
  expect(attempts).toBe(2);
  const count=native.chart.mock.calls.length;
  view.unmount();
  render(panelElement(panel));
  await visibleWheel();
  expect(native.chart).toHaveBeenCalledTimes(count);
 });

 it.each(['desktop sidereal','mobile sidereal'] as Panel[])('%s 本命完整盘失败后可重试并复用成功结果',async panel=>{
  let attempts=0;
  native.chart.mockImplementation(async ({name})=>{
   if(name!=='恒星本命盘')return wheel(210);
   if(++attempts===1)throw new Error('offline');
   return wheel(110);
  });
  const view=render(panelElement(panel));
  expect(await screen.findByRole('alert')).toHaveTextContent('恒星本命盘');
  fireEvent.click(screen.getByRole('button',{name:panel.startsWith('desktop')?'确定':'重试排盘'}));
  await visibleWheel();
  expect(attempts).toBe(2);
  const count=native.chart.mock.calls.length;
  view.unmount();
  render(panelElement(panel));
  await visibleWheel();
  expect(native.chart).toHaveBeenCalledTimes(count);
 });

 it.each(['desktop tropical','mobile tropical'] as Panel[])('%s 没有已激活的本命代次时每次都真实取盘',async panel=>{
  setDirectionCalculationCacheSource(null);
  const noId={...natal,calculationId:''};
  const view=render(panelElement(panel,noId));
  await visibleWheel();
  view.unmount();
  render(panelElement(panel,noId));
  await visibleWheel();
  expect(native.chart).toHaveBeenCalledTimes(2);
 });
});
