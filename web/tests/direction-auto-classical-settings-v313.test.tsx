import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,render,waitFor} from '@testing-library/react';
import {NativeDirectionBoard as AstroDirectBoard} from './support/nativeDirectionHarness';
import {calculateChartNative} from '../src/platform/tauriBridge';
import {DEFAULT_PROFILES} from '../src/profile/profileManager';
import {__resetClassicalGlobalsCacheForTest,setClassicalChartGlobal} from '../src/renderers/astroClassical/classicalChartGlobals.js';
import {natalChatObjFrom} from '../src/ai/original/predictive/panelAdapters';
import {buildPredictiveBirthHeaderLines} from '../src/ai/original/astro/astroAiSnapshot';

vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:vi.fn(()=>false),invokeUniversalBackendRpc:vi.fn(async()=>({})),
 calculateChartNative:vi.fn(async(body:any)=>({kind:'astrology',name:body.name,params:body.params,
  result:{params:{birth:`${String(body.params.date).replace(/\//g,'-')} ${body.params.time}`},
   chart:{objects:[{id:'Sun',lon:280}],houses:[]}}})),
}));
const row=[['jupiter',6],['venus',6],['mercury',6],['mars',6],['saturn',6]];
const day=Array.from({length:12},()=>row.map(cell=>[...cell]));
const night=Array.from({length:12},()=>[...row].reverse().map(cell=>[...cell]));

describe('星运自动本命使用全局古典设置',()=>{
 beforeEach(()=>{localStorage.clear();__resetClassicalGlobalsCacheForTest();vi.mocked(calculateChartNative).mockClear();});
 afterEach(()=>{cleanup();localStorage.clear();__resetClassicalGlobalsCacheForTest();});
 it('新档案基准盘和下游本命继承非默认值',async()=>{
  setClassicalChartGlobal('termsVariant',1);
  setClassicalChartGlobal('triplicity','Ptolemaic');
  setClassicalChartGlobal('antisciaOrb',3);
  setClassicalChartGlobal('fixedStarOrb',5);
  setClassicalChartGlobal('fixedStarOrbMode','byMagnitude');
  const onChart=vi.fn();
  render(<AstroDirectBoard chart={null} activeProfile={DEFAULT_PROFILES[0]} onEffectiveChartChange={onChart}/>);
  const expected={termsVariant:1,triplicity:'Ptolemaic',antisciaOrb:3,starOrb:5,starOrbMode:'byMagnitude'};
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
   fullAstrology:true,params:expect.objectContaining({...expected,options:expect.objectContaining(expected)})
  })));
  await waitFor(()=>expect(onChart).toHaveBeenCalledWith(expect.objectContaining({params:expect.objectContaining(expected)})));
 });
 it.each([
  ['-0300-07-05','-300-07-05'],
  ['0001-01-05','1-01-05'],
  ['1990-05-18','1990-05-18'],
 ])('自动创建 %s 本命时，快照出生时间使用参考端年份 %s',async(date,referenceDate)=>{
  const onChart=vi.fn();
  const profile={...DEFAULT_PROFILES[0],date,time:'12:00:00'};
  render(<AstroDirectBoard chart={null} activeProfile={profile} onEffectiveChartChange={onChart}/>);
  await waitFor(()=>expect(onChart.mock.calls.some(([chart])=>chart?.result?.chart?.objects?.length)).toBe(true));
  const chart=onChart.mock.calls.find(([value])=>value?.result?.chart?.objects?.length)?.[0];
  expect(buildPredictiveBirthHeaderLines(natalChatObjFrom(chart))).toContain(`出生时间：${referenceDate} 12:00:00`);
  expect(chart.params.date).toBe(referenceDate);
 });
 it('新盘使用已保存的自定义昼夜界表，缺表时回退默认界系',async()=>{
  setClassicalChartGlobal('termsVariant',4);
  localStorage.setItem('horosa.astro.customTerms.v1',JSON.stringify({day,night}));
  const view=render(<AstroDirectBoard chart={null} activeProfile={DEFAULT_PROFILES[0]}/>);
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
   params:expect.objectContaining({termsVariant:4,customTermsDay:day,customTermsNight:night})
  })));
  view.unmount();vi.mocked(calculateChartNative).mockClear();
  localStorage.removeItem('horosa.astro.customTerms.v1');
  render(<AstroDirectBoard chart={null} activeProfile={DEFAULT_PROFILES[0]}/>);
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalled());
  const params=vi.mocked(calculateChartNative).mock.calls[0][0].params;
  expect(params.termsVariant).toBeUndefined();
  expect(params.customTermsDay).toBeUndefined();
 });
 it('夜表无效时沿用有效昼表，昼表含无效星体时回退默认',async()=>{
  setClassicalChartGlobal('termsVariant',4);
  localStorage.setItem('horosa.astro.customTerms.v1',JSON.stringify({day,night:[['invalid']]}));
  const view=render(<AstroDirectBoard chart={null} activeProfile={DEFAULT_PROFILES[0]}/>);
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalled());
  const first=vi.mocked(calculateChartNative).mock.calls[0][0].params;
  expect(first.termsVariant).toBe(4);
  expect(first.customTermsDay).toEqual(day);
  expect(first.customTermsNight).toBeUndefined();
  view.unmount();vi.mocked(calculateChartNative).mockClear();
  const badDay=day.map(row=>row.map(cell=>[...cell]));badDay[0][0][0]='sun';
  localStorage.setItem('horosa.astro.customTerms.v1',JSON.stringify({day:badDay,night}));
  render(<AstroDirectBoard chart={null} activeProfile={DEFAULT_PROFILES[0]}/>);
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalled());
  expect(vi.mocked(calculateChartNative).mock.calls[0][0].params.termsVariant).toBeUndefined();
 });
 it('已验证本命盘的设置优先，并用这些设置重新排盘',async()=>{
  setClassicalChartGlobal('termsVariant',1);
  const profile=DEFAULT_PROFILES[0];
  const saved={kind:'astrology',params:{date:profile.date,time:profile.time,zone:profile.zone,
   lat:profile.latitude,lon:profile.longitude,gender:profile.gender,termsVariant:3},
   result:{chart:{objects:[{id:'Sun',lon:280}]}}};
  const onChart=vi.fn();
  render(<AstroDirectBoard chart={saved} activeProfile={profile} onEffectiveChartChange={onChart}/>);
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
   fullAstrology:true,params:expect.objectContaining({termsVariant:3})
  })));
  await waitFor(()=>expect(onChart).toHaveBeenCalledWith(expect.objectContaining({
   calculationId:expect.any(String),params:expect.objectContaining({termsVariant:3})
  })));
 });
 it('默认全局设置不在请求里附加非默认古典参数',async()=>{
  render(<AstroDirectBoard chart={null} activeProfile={DEFAULT_PROFILES[0]}/>);
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalled());
  const params=vi.mocked(calculateChartNative).mock.calls[0][0].params;
  for(const key of ['termsVariant','customTermsDay','customTermsNight','triplicity','antisciaOrb','starOrb','starOrbMode']){
   expect(params[key]).toBeUndefined();
   expect(params.options?.[key]).toBeUndefined();
  }
 });
 it.each([
  ['损坏的 JSON','{'],
  ['缺少昼表',JSON.stringify({night})],
  ['界宽不为正',JSON.stringify({day:day.map((r,i)=>i===0?[['jupiter',0],['venus',12],...r.slice(2)]:r),night})],
  ['每宫界宽不合计 30',JSON.stringify({day:day.map((r,i)=>i===0?[['jupiter',7],...r.slice(1)]:r),night})],
 ])('%s 时不发送自定义界系',async(_name,raw)=>{
  setClassicalChartGlobal('termsVariant',4);
  localStorage.setItem('horosa.astro.customTerms.v1',raw);
  render(<AstroDirectBoard chart={null} activeProfile={DEFAULT_PROFILES[0]}/>);
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalled());
  const params=vi.mocked(calculateChartNative).mock.calls[0][0].params;
  for(const key of ['termsVariant','customTermsDay','customTermsNight']){
   expect(params[key]).toBeUndefined();
   expect(params.options?.[key]).toBeUndefined();
  }
 });
 it('切换档案后，旧请求迟到不能取代新档案及其古典设置',async()=>{
  let finishFirst:(chart:any)=>void=()=>{};
  vi.mocked(calculateChartNative).mockImplementationOnce(()=>new Promise(resolve=>{finishFirst=resolve;}));
  setClassicalChartGlobal('termsVariant',1);
  const first=DEFAULT_PROFILES[0],second={...first,id:'second-classical',name:'第二档案',date:'1985-09-13'};
  const onChart=vi.fn();
  const view=render(<AstroDirectBoard chart={null} activeProfile={first} onEffectiveChartChange={onChart}/>);
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledTimes(1));
  setClassicalChartGlobal('termsVariant',3);
  view.rerender(<AstroDirectBoard chart={null} activeProfile={second} onEffectiveChartChange={onChart}/>);
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledTimes(2));
  await waitFor(()=>expect(onChart).toHaveBeenCalledWith(expect.objectContaining({
   name:'第二档案',params:expect.objectContaining({date:'1985-09-13',termsVariant:3})
  })));
  const before=onChart.mock.calls.length;
  finishFirst({kind:'astrology',name:'旧档案',params:{termsVariant:1},result:{chart:{objects:[{id:'Sun',lon:280}]}}});
  await new Promise(resolve=>setTimeout(resolve,0));
  expect(onChart.mock.calls.slice(before).some(([value])=>value?.name==='旧档案')).toBe(false);
 });
});
