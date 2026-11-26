import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {act,render} from '@testing-library/react';
import {AstroWheel} from '../src/renderers/AstroWheel';

const chart={result:{chart:{objects:[
 {id:'Asc',lon:0,sign:'Aries',signlon:0},{id:'Desc',lon:180,sign:'Libra',signlon:0},
 {id:'MC',lon:270,sign:'Capricorn',signlon:0},{id:'IC',lon:90,sign:'Cancer',signlon:0},
 {id:'Sun',lon:42,sign:'Taurus',signlon:12},
],houses:Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}))}}};

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals()});

it('内外刻度在画布缩小时保持一像素线宽',()=>{
 let width=800,resize=()=>{};
 vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(()=>({width,height:width} as DOMRect));
 vi.stubGlobal('ResizeObserver',class {constructor(callback:()=>void){resize=callback} observe(){} disconnect(){}});
 const view=render(<AstroWheel chartData={chart} settings={{showPlanets:true,outerDegreeTicks:true,innerDegreeTicks:true,referenceAspects:{enabled:[],includeOuter:false}}}/>);
 const svg=view.container.querySelector('svg.pc-astro-svg')!;
 for(const band of ['outer','inner'])expect(svg.querySelectorAll(`[data-degree-tick="${band}"]`)).toHaveLength(360);
 width=600;act(()=>resize());
 for(const band of ['outer','inner']){
  const tick=svg.querySelector(`[data-degree-tick="${band}"]`)!;
  expect(Number(tick.getAttribute('stroke-width'))*width/800).toBeCloseTo(1);
 }
});
