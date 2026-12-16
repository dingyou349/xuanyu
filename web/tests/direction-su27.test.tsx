import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {AstroDisplayStyleSection} from '../src/renderers/astroSettings/AstroDisplayStyleSection';
import {DEFAULT_ASTRO_SETTINGS} from '../src/renderers/astroSettings/astroSettingsConstants';
import {AstroSolarLunarReturnOriginalPanel} from '../src/direction/AstroSolarLunarReturnOriginalPanel';
import {referenceSingleWheelGeometry} from '../src/renderers/astro/astroWheelMath';
import {ResultPanel} from '../src/ResultPanel';
import {AstroWheel} from '../src/renderers/astro/AstroWheel';
import {chooseSelectOption} from './helpers/select';
import {writeAstroWheelVisualStyle} from '../src/renderers/astro/astroWheelVisualStore';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/techniqueSnapshots',async importOriginal=>({...await importOriginal<typeof import('../src/ai/techniqueSnapshots')>(),saveTechniqueSnapshot:vi.fn()}));

const names=['娄','胃','昴','毕','觜','参','井','鬼','柳','星','张','翼','轸','角','亢','氐','房','心','尾','箕','斗','女','虚','危','室','壁','奎'];
const guo=(life:string,category:string,sixhouse:string)=>{
 const start=names.indexOf(life);
 return {houses:names.map((_,i)=>({id:names[(start+i)%27],category,sixhouse:i===0?sixhouse:null}))};
};
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const objects=[{id:'Sun',lon:10},{id:'Moon',lon:70},{id:'Asc',lon:0},{id:'MC',lon:270}];
const natal={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects,houses},lots:[],guoStarSect:guo('角','和善','意')}};
const result={date:'2026-01-01 12:00:00',chart:{aspects:[]},dirParams:{date:'2026-01-01',time:'12:00:00',zone:'+08:00'},dirChart:{chart:{objects,houses},lots:[],guoStarSect:guo('胃','急速','事')}};

beforeEach(()=>{localStorage.clear();sessionStorage.clear();writeAstroWheelVisualStyle('classical');rpc.mockReset();});

describe('返照二十七宿环',()=>{
 it('显示设置控制单盘三层并按本盘资料切换，双盘不显示',async()=>{
  const second={...result,date:'2026-01-28 12:00:00',dirChart:{...result.dirChart,guoStarSect:guo('壁','安重','聚')}};
  rpc.mockResolvedValue({...result,secLuneReturn:second});
  render(<><AstroDisplayStyleSection settings={DEFAULT_ASTRO_SETTINGS} updateSetting={vi.fn()}/><AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal}/></>);
  await screen.findByText('精确返照：');
  fireEvent.click(screen.getByTitle('切换显示与样式'));
  fireEvent.click(screen.getByRole('checkbox',{name:'二十七宿'}));
  const count=(layer:string)=>document.querySelectorAll(`[data-su27-layer="${layer}"] [data-su27-sector]`).length;
  expect([count('category'),count('name'),count('relation')]).toEqual([27,27,27]);
  expect(document.querySelector('[data-su27-layer="category"] [data-su27-sector="胃"]')?.textContent).toBe('急速(事)');
  expect(document.querySelector('[data-su27-layer="category"] [data-su27-sector="胃"] path')?.getAttribute('fill')).toBe('var(--xy-accent)');
  expect(document.querySelector('[data-su27-layer="category"] [data-su27-sector="胃"] path')?.getAttribute('fill-opacity')).toBe('0.2');
  expect(document.querySelector('[data-su27-layer="category"] [data-su27-sector="胃"] text')?.getAttribute('fill')).toBe('var(--theme-ring-stroke, #C6A772)');
  expect(document.querySelector('[data-su27-layer="relation"] [data-su27-sector="胃"]')?.textContent).toBe('命');
  const list=screen.getByLabelText('二十七宿清单');
  expect(list.querySelectorAll('li')).toHaveLength(27);
  expect(list.textContent).toContain('胃 · 命 · 急速 · 事');
  fireEvent.click(screen.getByRole('button',{name:'关闭抽屉'}));
  chooseSelectOption('返照显示','原命盘');
  expect(document.querySelector('[data-su27-layer="category"] [data-su27-sector="角"]')?.textContent).toBe('和善(意)');
  expect(document.querySelector('[data-su27-layer="relation"] [data-su27-sector="角"]')?.textContent).toBe('命');
  chooseSelectOption('返照显示','第二返照盘');
  expect(document.querySelector('[data-su27-layer="category"] [data-su27-sector="壁"]')?.textContent).toBe('安重(聚)');
  expect(document.querySelector('[data-su27-layer="relation"] [data-su27-sector="壁"]')?.textContent).toBe('命');
  chooseSelectOption('返照显示','对比盘');
  expect(document.querySelector('[data-su27-layer]')).toBeNull();
 });

 it('缺少完整本盘宿资料时不虚构命宿关系',async()=>{
  localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,4,8192]));
  rpc.mockResolvedValue({...result,dirChart:{...result.dirChart,guoStarSect:{houses:[{id:'胃',category:'急速'}]}}});
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal}/>);
  await screen.findByText('精确返照：');
  await waitFor(()=>expect(screen.getByText('当前盘缺少完整二十七宿资料')).toBeInTheDocument());
  expect(document.querySelector('[data-su27-layer]')).toBeNull();
  chooseSelectOption('返照显示','原命盘');
  expect(document.querySelectorAll('[data-su27-layer]')).toHaveLength(3);
 });

 it('宿环占据宫位内缘的三个 30 像素层，相位半径相应内移',()=>{
  const normal=referenceSingleWheelGeometry(856,true,false)!;
  const withSu=referenceSingleWheelGeometry(856,true,false,false,true,true)!;
  expect(withSu.houseOuter).toBe(normal.houseOuter);
  expect(withSu.houseInner).toBeCloseTo(157*800/856);
  expect(withSu.aspect).toBeCloseTo(67*800/856);
  const hidden=referenceSingleWheelGeometry(584,false,false,false,true,true)!;
  expect(hidden.houseInner).toBeCloseTo(182*800/584);
  expect(hidden.aspect).toBeCloseTo(92*800/584);
 });

 it('统一配色突出六宫与命业胎扇区，不影响透明扇区',()=>{
  render(<AstroWheel chartData={natal} settings={{showSu27:true,referencePalette:true,referenceAspects:{enabled:[],includeOuter:false}}}/>);
  const sector=(layer:string,name:string)=>document.querySelector(`[data-su27-layer="${layer}"] [data-su27-sector="${name}"] path`)?.getAttribute('fill');
  expect(sector('category','角')).toBe('var(--xy-accent)');
  expect(sector('relation','角')).toBe('var(--xy-accent)');
  expect(sector('category','亢')).toBe('transparent');
  expect(sector('relation','亢')).toBe('transparent');
 });

 it('宿环开启时角线停在宫位内缘、相位端点内移并补绘宿环外刻度',()=>{
  const rect=vi.spyOn(Element.prototype,'getBoundingClientRect').mockReturnValue({width:856,height:856,left:0,top:0,right:856,bottom:856,x:0,y:0,toJSON(){}} as DOMRect);
  try{
   const sample={...natal,result:{...natal.result,aspects:{normalAsp:{Sun:{Exact:[{id:'Moon',asp:60}]}}}}};
   render(<AstroWheel chartData={sample} settings={{showSu27:true,showPlanets:true,referenceAngleLines:true,outerDegreeTicks:true,referenceAspects:{enabled:['Asp60'],includeOuter:false}}}/>);
   expect(document.querySelectorAll('[data-degree-tick="su27-outer"]')).toHaveLength(360);
   const scale=800/856;
   const angle=document.querySelector('[data-reference-angle-line="Asc"]')!;
   expect(Number(angle.getAttribute('x1'))).toBeCloseTo(400-157*scale);
   const aspect=document.querySelector('[data-single-aspect="Sun:Moon:60"] line')!;
   const x=Number(aspect.getAttribute('x1')),y=Number(aspect.getAttribute('y1'));
   expect(Math.hypot(x-400,y-400)).toBeCloseTo(67*scale);
  }finally{rect.mockRestore();}
 });

 it('共享设置在本命页也能打开并关闭本命宿环',async()=>{
  render(<ResultPanel chart={{...natal,kind:'astrology'} as any} onSave={()=>{}}/>);
  expect(document.querySelector('[data-su27-layer]')).toBeNull();
  act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,4,8192]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  await waitFor(()=>expect(document.querySelector('[data-su27-layer="relation"] [data-su27-sector="角"]')?.textContent).toBe('命'));
  act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,8192]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  await waitFor(()=>expect(document.querySelector('[data-su27-layer]')).toBeNull());
 });
});
