import {afterEach,describe,expect,it,vi} from 'vitest';
import {cleanup,render,screen} from '@testing-library/react';
import {AstroReturnComparisonWheel,referenceDoubleWheelGeometry} from '../src/direction/AstroReturnComparisonWheel';

afterEach(()=>{cleanup();vi.restoreAllMocks();});
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const radius=(element:Element)=>Math.hypot(Number(element.getAttribute('x'))-240,Number(element.getAttribute('y'))-240);

describe('双盘阅读空间',()=>{
 it('密集标签避让保持相位线端点朝向真实经度',()=>{
  const data={result:{chart:{objects:[{id:'Sun',lon:20},{id:'Moon',lon:21}],houses},aspects:{normalAsp:{Sun:{Exact:[{id:'Moon',asp:0}]}}}}};
  render(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout showPointDegrees showNatalAspects/>);
  const svg=screen.getByRole('img'),line=svg.querySelector('[data-inner-aspect] line')!;
  const sun=svg.querySelector('[data-chart="返照"][data-body="Sun"]')!;
  expect(Number(sun.getAttribute('data-display-angle'))).not.toBe(20);
  const angle=(180-20)*Math.PI/180,r=referenceDoubleWheelGeometry(856,true).houseInner;
  expect(Number(line.getAttribute('x1'))).toBeCloseTo(240+Math.cos(angle)*r,5);
  expect(Number(line.getAttribute('y1'))).toBeCloseTo(240+Math.sin(angle)*r,5);
 });
 it.each([504,692,856])('%i 像素盘的度分和运动标记留在星体带内',size=>{
  vi.spyOn(SVGSVGElement.prototype,'getBoundingClientRect').mockReturnValue({width:size,height:size} as DOMRect);
  const data={chart:{objects:[{id:'Sun',lon:20,lonspeed:-1},{id:'Moon',lon:21,stationState:'S'}],houses}};
  render(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout showPointDegrees chartFlags={[1,256,1024]}/>);
  const geometry=referenceDoubleWheelGeometry(size,true,true);
  for(const point of screen.getByRole('img').querySelectorAll('[data-chart="返照"]')){
   const labels=point.querySelectorAll('[data-point-glyph],[data-point-position] text,[data-point-motion]');
   for(const label of labels)expect(radius(label)).toBeGreaterThan(geometry.houseOuter+3*geometry.scale);
  }
 });
 it('密集标签绕圈避让后仍有间距，落点保留真实黄经',()=>{
  const ids=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto','North Node','South Node','Chiron','Asc','MC',
   'Desc','IC','Syzygy','Pars Fortuna','Dark Moon','Purple Clouds','Pholus','Ceres','Pallas','Juno','Vesta','Intp_Apog','Intp_Perg','MoonSun','SaturnMars','JupiterVenus'];
  const data={chart:{objects:ids.map((id,i)=>({id,lon:20+i*.01})),houses}};
  render(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout showDerivedPoints showPointDegrees/>);
  const points=Array.from(screen.getByRole('img').querySelectorAll('[data-chart="返照"]'));
  expect(points).toHaveLength(ids.length);
  const angles=points.map(p=>Number(p.getAttribute('data-display-angle'))).sort((a,b)=>a-b);
  expect(Math.min(...angles.map((angle,i)=>(angles[(i+1)%angles.length]-angle+360)%360))).toBeGreaterThan(10);
  for(const [i,point] of points.entries()){
   expect(point.getAttribute('data-longitude')).toBe((20+i*.01).toFixed(6));
   expect(point.querySelector('[data-point-anchor]')).toBeTruthy();
  }
 });
});
