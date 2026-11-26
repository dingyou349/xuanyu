import React from 'react';
import {act,fireEvent,render,screen} from '@testing-library/react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {AstroUnifiedProgressionPanel} from '../src/direction/AstroUnifiedProgressionPanel';
import {ChartDisplayOptions} from '../src/renderers/astroSettings/ChartDisplayOptions';

const native=vi.hoisted(()=>({invoke:vi.fn(),chart:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:()=>true,invokeUniversalBackendRpc:native.invoke,calculateChartNative:native.chart,
}));

const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30,size:30}));
const natal={params:{birth:'1990-01-01 12:00:00',date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',hsys:1,zodiacal:0},
 result:{chart:{isDiurnal:true,objects:[{id:'Sun',lon:10},{id:'Moon',lon:70}],houses},lots:[{id:'Pars Spirit',lon:44}],
  aspects:{normalAsp:{Sun:{Exact:[{id:'Moon',asp:60}],Separative:[],Applicative:[]}}}}};
const directed={...natal,result:{...natal.result,chart:{...natal.result.chart,objects:[{id:'Sun',lon:20},{id:'Moon',lon:80}]},lots:[{id:'Pars Spirit',lon:54}]}};
const siderealNatal={...natal,params:{...natal.params,zodiacal:1},result:{...natal.result,chart:{...natal.result.chart,objects:[{id:'Sun',lon:11},{id:'Moon',lon:71}]}}};
const method={method:'secondary',label:'Secondary Progression',progressedDate:{date:'1990-02-01',time:'12:00:00',datetime:'1990-02-01 12:00:00'},positions:[],aspectsToNatal:[]};

beforeEach(()=>{
 localStorage.clear();
 localStorage.setItem('horosa.astro.visibleStars',JSON.stringify(['Sun','Moon']));
 localStorage.setItem('horosa.astro.visibleLots',JSON.stringify(['Pars Spirit']));
 native.invoke.mockReset().mockResolvedValue({ageDays:100,methods:[method,
  {...method,method:'tertiary'},{...method,method:'minor'}]});
 native.chart.mockReset().mockImplementation(async ({name}:any)=>name==='恒星本命盘'?siderealNatal:directed);
});

describe('推运参考双盘显示',()=>{
 it.each([['tropical','10.000000'],['sidereal','11.000000']] as const)(
  '%s 内圈及外圈取同一命主的真实结果，跟随星体选择',async(mode,natalSun)=>{
   render(<AstroUnifiedProgressionPanel mode={mode} chart={natal}/>);
   await screen.findByRole('img',{name:'推运双盘：内圈本命，外圈推运'});
   expect(document.querySelector('[data-chart="本命"][data-body="Sun"]')?.getAttribute('data-longitude')).toBe(natalSun);
   expect(document.querySelector('[data-chart="推运"][data-body="Sun"]')?.getAttribute('data-longitude')).toBe('20.000000');
   expect(document.querySelector('[data-chart="本命"][data-body="Pars Spirit"]')?.getAttribute('data-longitude')).toBe('44.000000');
   expect(document.querySelector('[data-chart="推运"][data-body="Pars Spirit"]')?.getAttribute('data-longitude')).toBe('54.000000');
   expect(document.querySelector('[data-inner-aspect="Sun:Moon:60"]')).toBeTruthy();
   act(()=>{localStorage.setItem('horosa.astro.visibleStars',JSON.stringify(['Sun']));window.dispatchEvent(new Event('horosa:astro-visible-stars-changed'));});
   expect(document.querySelectorAll('[data-body="Moon"]')).toHaveLength(0);
  });
 it('共享显示设置即时控制推运双盘，切换时不重新取盘',async()=>{
  render(<><ChartDisplayOptions/><AstroUnifiedProgressionPanel mode="tropical" chart={natal}/></>);
  await screen.findByRole('img',{name:'推运双盘：内圈本命，外圈推运'});
  const calls=native.chart.mock.calls.length;
  const count=(selector:string)=>document.querySelectorAll(selector).length;
  expect(count('[data-reference-zodiac]')).toBe(12);
  expect(count('[data-cusp-label]')).toBe(12);
  fireEvent.click(screen.getByRole('checkbox',{name:'界限环'}));expect(count('[data-term-sign]')).toBe(60);
  fireEvent.click(screen.getByRole('checkbox',{name:'符号盘(隐度数)'}));
  expect(count('[data-chart="本命"][data-body="Sun"] [data-point-position]')).toBe(0);
  fireEvent.click(screen.getByRole('checkbox',{name:'显示宫头度数'}));expect(count('[data-cusp-label]')).toBe(0);
  fireEvent.click(screen.getByRole('checkbox',{name:'行星'}));
  expect(count('[data-chart="本命"][data-body="Sun"]')).toBe(0);
  expect(count('[data-chart="推运"][data-body="Sun"]')).toBe(1);
  expect(native.chart).toHaveBeenCalledTimes(calls);
 });
 it('普通推运沿用恒星本命的黄道与岁差，两圈不会混用坐标',async()=>{
  const sidereal={...siderealNatal,params:{...siderealNatal.params,siderealAyanamsa:'raman'}};
  render(<AstroUnifiedProgressionPanel mode="tropical" chart={sidereal}/>);
  await screen.findByRole('img',{name:'推运双盘：内圈本命，外圈推运'});
  expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'progressions',params:expect.objectContaining({zodiacal:1,siderealAyanamsa:'raman'})}));
  expect(native.chart).toHaveBeenCalledWith(expect.objectContaining({params:expect.objectContaining({zodiacal:1,siderealAyanamsa:'raman'})}));
  expect(document.querySelector('[data-reference-chart-info="natal"]')?.textContent).toContain('恒星黄道');
 });
 it.each([['tropical',true],['sidereal',false]] as const)(
  '%s 双盘资料沿用参考端的本命名称与地点行为',async(mode,includesPlace)=>{
   const named={...natal,params:{...natal.params,name:'测试命主',pos:'杭州',cityName:'杭州'}};
   render(<AstroUnifiedProgressionPanel mode={mode} chart={named}/>);
   await screen.findByRole('img',{name:'推运双盘：内圈本命，外圈推运'});
   const text=document.querySelector('[data-reference-chart-info="natal"]')?.textContent||'';
   expect(text.includes('测试命主')).toBe(includesPlace);
   expect(text.includes('杭州')).toBe(includesPlace);
   expect(text).toContain('经度：120e00');
  });
});
