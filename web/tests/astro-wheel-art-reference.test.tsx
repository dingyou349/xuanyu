import React from 'react';
import {describe,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen} from '@testing-library/react';
import {AstroWheelArtChart} from '../src/renderers/AstroWheelArtChart';
import {ZODIAC_SIGNS} from '../src/renderers/astro/astroConstants';

const chart={result:{chart:{
 objects:[
  {id:'Asc',sign:'Taurus',lon:35,signlon:5},
  {id:'MC',sign:'Aquarius',lon:310,signlon:10},
  {id:'Sun',sign:'Taurus',lon:42.4999999,signlon:12.4999999,lonspeed:-1},
  {id:'Moon',sign:'Taurus',lon:48,signlon:18},
 ],
 houses:Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30})),
},lots:[{id:'Pars Spirit',name:'灵点',sign:'Taurus',lon:40,signlon:10}]}};

describe('原版方盘显示语义',()=>{
 it('按上升星座定宫，保留上升和天顶，并按星体及阿拉伯点选择过滤',()=>{
  const {container}=render(<AstroWheelArtChart chartData={chart} wheelArt="hellenistic" settings={{
   referencePalette:true,showPlanets:false,showDegrees:false,visibleStars:['Sun'],visibleLots:['Pars Spirit'],
  }}/>);
  const first=container.querySelector('[data-house="1"]')!;
  expect(first.querySelectorAll('.wheelart-obj-item')).toHaveLength(3);
  expect(Array.from(first.querySelectorAll('.wheelart-obj-item')).map(e=>e.getAttribute('title'))).toEqual([
   '上升 5°00′','灵点 10°00′','太阳 12°30′ 逆行',
  ]);
  expect(container.querySelector('[title="天顶 10°00′"]')).toBeTruthy();
  expect(container.querySelector('[title^="月亮"]')).toBeNull();
  expect(container.querySelector('.wheelart-roman-num')?.textContent).toBe('1');
  expect(container.querySelector('.wheelart-sign-sym')?.textContent).toBe('b');
  expect(container.querySelector('.wheelart-cusp-text')).toBeNull();
  expect(container.querySelector('.wheelart-center-box')).toBeNull();
 });
 it('南印盘保留星座格、宫号和中宫名称',()=>{
  const {container}=render(<AstroWheelArtChart chartData={chart} wheelArt="southIndian" settings={{referencePalette:true,visibleStars:['Sun'],visibleLots:[]}}/>);
  expect(container.querySelectorAll('.south-cell')).toHaveLength(12);
  expect(container.querySelector('.south-cell.is-asc')?.getAttribute('title')).toBe('金牛 · 第1宫');
  expect(container.querySelector('.south-center-box')?.textContent).toBe('命盘');
  expect(container.querySelector('[title="太阳 12°30′ 逆行"]')?.textContent).toContain('12°30′');
 });
 it('南印盘依据布局尺寸切换紧凑样式，恢复宽盘并释放观察器',()=>{
  let notify:()=>void=()=>{};
  const disconnect=vi.fn();
  class Observer {constructor(callback:()=>void){notify=callback;} observe(){} disconnect(){disconnect();}}
  vi.stubGlobal('ResizeObserver',Observer);
  try{
   const view=render(<AstroWheelArtChart chartData={chart} wheelArt="southIndian" settings={{referencePalette:true}}/>);
   const board=view.container.querySelector('.wheelart-board') as HTMLElement;
   let width=544,height=544;
   Object.defineProperty(board,'clientWidth',{configurable:true,get:()=>width});
   Object.defineProperty(board,'clientHeight',{configurable:true,get:()=>height});
   act(()=>notify());
   expect(board.hasAttribute('data-reference-compact')).toBe(true);
   expect(board.style.getPropertyValue('--isq-cell')).toBe('136px');
   width=830;height=776;act(()=>notify());
   expect(board.hasAttribute('data-reference-compact')).toBe(false);
   expect(board.style.getPropertyValue('--isq-cell')).toBe('194px');
   view.unmount();expect(disconnect).toHaveBeenCalledOnce();
  }finally{vi.unstubAllGlobals();}
 });
});

describe('占星工作台方盘', () => {
 it.each(['hellenistic', 'medieval', 'northIndian', 'southIndian'] as const)('%s 保留十二宫并共享星座字形', (wheelArt) => {
  const {container} = render(<AstroWheelArtChart chartData={chart} wheelArt={wheelArt}/>);
  const signs = Array.from(container.querySelectorAll('[data-house] [data-zodiac-sign]'));
  expect(signs).toHaveLength(12);
  for (const sign of ZODIAC_SIGNS) {
   const glyph = signs.find(element => element.getAttribute('data-zodiac-sign') === sign.id);
   expect(glyph).toHaveTextContent(sign.glyph);
  }
  const firstHouse = container.querySelector('[data-house="1"]');
  expect(firstHouse).toHaveAttribute('data-angular', 'true');
  expect(firstHouse?.querySelector('[data-zodiac-sign]')).toHaveAttribute('data-zodiac-sign', 'Aries');
 });

 it('密集宫位展开时保留全部星体和判读入口', () => {
  const objects = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']
   .map((id, index) => ({id, sign: 'Taurus', lon: 30 + index, signlon: index}));
  const denseChart = {result: {chart: {...chart.result.chart, objects}}};
  const selectObject = vi.fn();
  render(<AstroWheelArtChart chartData={denseChart} wheelArt="medieval" onSelectObject={selectObject}/>);
  fireEvent.click(screen.getByRole('button', {name: '第2宫：查看全部10颗星体'}));
  const dialog = screen.getByRole('dialog', {name: '第2宫 · 金牛座'});
  expect(dialog.querySelectorAll('li')).toHaveLength(10);
  fireEvent.click(screen.getByRole('button', {name: '冥王星 9°00′'}));
  expect(selectObject).toHaveBeenCalledWith(expect.objectContaining({id: 'Pluto', lon: 39}), expect.any(HTMLElement));
 });
});
