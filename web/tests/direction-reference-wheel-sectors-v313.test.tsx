import React from 'react';
import { getThemeTokens } from '../src/theme/themeConfig';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {act,render} from '@testing-library/react';
import {AstroWheel} from '../src/renderers/astro/AstroWheel';
import {writeAstroWheelVisualStyle} from '../src/renderers/astro/astroWheelVisualStore';

const chart={result:{chart:{objects:[
 {id:'Asc',lon:0,sign:'Aries',signlon:0},{id:'Desc',lon:180,sign:'Libra',signlon:0},
 {id:'MC',lon:270,sign:'Capricorn',signlon:0},{id:'IC',lon:90,sign:'Cancer',signlon:0},
 {id:'Sun',lon:42,sign:'Taurus',signlon:12},
],houses:Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}))}}};
const settings={referencePalette:true,showPlanets:true,showHouses:true,showAngles:true,
 referenceAngleLines:true,referenceAspects:{enabled:[0,60,90,120,180],includeOuter:false}};
beforeEach(()=>{localStorage.clear();writeAstroWheelVisualStyle('classical');});
afterEach(()=>{localStorage.clear();vi.restoreAllMocks();vi.unstubAllGlobals()});

describe('参考单盘宫位扇区',()=>{
 it('未启用参考配色的单盘保留原有宫位绘制',()=>{
  vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(()=>({width:800,height:800} as DOMRect));
  vi.stubGlobal('ResizeObserver',class {observe(){} disconnect(){}});
  const view=render(<AstroWheel chartData={chart} settings={{...settings,referencePalette:false}}/>);
  const svg=view.container.querySelector('svg.pc-astro-svg')!;
  expect(svg.querySelectorAll('[data-reference-house-sector]')).toHaveLength(0);
  expect(svg.querySelectorAll('line[data-reference-planet-sector]')).toHaveLength(12);
 });

 it('宫位底色使用本命星盘配色，像素宽度随盘面尺寸缩放',()=>{
  let width=800,resize=()=>{};
  vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(()=>({width,height:width} as DOMRect));
  vi.stubGlobal('ResizeObserver',class {constructor(callback:()=>void){resize=callback} observe(){} disconnect(){}});
  const view=render(<AstroWheel chartData={chart} settings={settings}/>);
  const svg=view.container.querySelector('svg.pc-astro-svg')!;
  expect(svg.querySelectorAll('[data-reference-house-sector]')).toHaveLength(12);
  expect(svg.querySelectorAll('path[data-reference-planet-sector]')).toHaveLength(12);
  const house=svg.querySelector('[data-reference-house-sector]')!;
  expect(house.getAttribute('fill')).toBe(`var(--theme-center-disc, ${getThemeTokens('ink').chart.centerDisc})`);
  expect(house.getAttribute('fill-opacity')).toBe('0.36');
  expect(Number(house.getAttribute('stroke-width'))).toBeCloseTo(1);
  expect(Number(svg.querySelector('[data-reference-angle-line="Asc"]')?.getAttribute('stroke-width'))).toBeCloseTo(2);
  width=600;act(()=>resize());
  expect(Number(house.getAttribute('stroke-width'))*width/800).toBeCloseTo(1);
  expect(Number(svg.querySelector('[data-reference-angle-line="Asc"]')?.getAttribute('stroke-width'))*width/800).toBeCloseTo(2);
  view.rerender(<AstroWheel chartData={chart} settings={{...settings,showBounds:true}}/>);
  const term=svg.querySelector('[data-single-term-sign] path')!;
  expect(Number(term.getAttribute('stroke-width'))*width/800).toBeCloseTo(1);
  view.rerender(<AstroWheel chartData={chart} settings={{...settings,showCuspDegrees:false}}/>);
  const cusp=svg.querySelector('[data-reference-cusp-sector]')!;
  expect(Number(cusp.getAttribute('stroke-width'))*width/800).toBeCloseTo(1);
  view.rerender(<AstroWheel chartData={chart} settings={{...settings,showPlanets:false,referenceAngleLines:false}}/>);
  expect(svg.querySelectorAll('[data-reference-house-sector]')).toHaveLength(12);
  expect(svg.querySelectorAll('[data-reference-planet-sector]')).toHaveLength(0);
  expect(svg.querySelectorAll('[data-reference-angle-line]')).toHaveLength(0);
 });

 it('黄道星释星座环内保留统一宫位底色和行星分区',()=>{
  vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(()=>({width:800,height:800} as DOMRect));
  vi.stubGlobal('ResizeObserver',class {observe(){} disconnect(){}});
  const view=render(<AstroWheel chartData={chart} settings={{...settings,zodiacBand:true,zodiacHighlightSign:'Aries'}}/>);
  const svg=view.container.querySelector('svg.pc-astro-svg')!;
  expect(svg.querySelectorAll('path[data-reference-house-sector]')).toHaveLength(12);
  expect(svg.querySelectorAll('path[data-reference-planet-sector]')).toHaveLength(12);
  expect(svg.querySelector('[data-reference-house-sector]')?.getAttribute('fill')).toBe(`var(--theme-center-disc, ${getThemeTokens('ink').chart.centerDisc})`);
  expect(svg.querySelector('[data-reference-house-sector]')?.getAttribute('fill-opacity')).toBe('0.36');
  expect(svg.querySelectorAll('[data-zr-highlight]')).toHaveLength(4);
  view.rerender(<AstroWheel chartData={chart} settings={{...settings,zodiacBand:true,showPlanets:false,referenceAngleLines:false}}/>);
  expect(svg.querySelectorAll('path[data-reference-house-sector]')).toHaveLength(12);
  expect(svg.querySelectorAll('[data-reference-planet-sector]')).toHaveLength(0);
 });

 it('较窄的参考单盘中，密集星体字形保持可读，放大后恢复原版间距',()=>{
  let width=518,resize=()=>{};
  vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(()=>({width,height:width} as DOMRect));
  vi.stubGlobal('ResizeObserver',class {constructor(callback:()=>void){resize=callback} observe(){} disconnect(){}});
  const crowded={result:{chart:{...chart.result.chart,objects:[
   {id:'Sun',lon:42,signlon:12},{id:'Moon',lon:42.5,signlon:12.5},{id:'Mercury',lon:43,signlon:13},
  ]}}};
  const view=render(<AstroWheel chartData={crowded} settings={{...settings,visibleStars:['Sun','Moon','Mercury']}}/>);
  const glyph=(id:string)=>view.container.querySelector(`[data-natal-glyph="${id}"]`)!;
  const distance=(a:string,b:string)=>{
   const x=(id:string)=>Number(glyph(id).getAttribute('data-glyph-x')??glyph(id).getAttribute('x'));
   const y=(id:string)=>Number(glyph(id).getAttribute('data-glyph-y')??glyph(id).getAttribute('y'));
   return Math.hypot(x(a)-x(b),y(a)-y(b))*width/800;
  };
  expect(distance('Sun','Moon')).toBeGreaterThanOrEqual(31);
  expect(distance('Moon','Mercury')).toBeGreaterThanOrEqual(31);
  width=800;act(()=>resize());
  const sun=glyph('Sun'),moon=glyph('Moon');
  const angle=(point:Element)=>Math.atan2(Number(point.getAttribute('data-glyph-y')??point.getAttribute('y'))-400,Number(point.getAttribute('data-glyph-x')??point.getAttribute('x'))-400)*180/Math.PI;
  expect(Math.abs(angle(sun)-angle(moon))).toBeCloseTo(7.5,5);
 });
});
