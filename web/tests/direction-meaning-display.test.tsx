import React from 'react';
import {beforeEach,describe,expect,it} from 'vitest';
import {act,fireEvent,render,screen,within} from '@testing-library/react';
import {ChartDisplayOptions} from '../src/renderers/astroSettings/ChartDisplayOptions';
import {AstroReturnComparisonWheel} from '../src/direction/AstroReturnComparisonWheel';
import {AstroWheel} from '../src/renderers/astro/AstroWheel';
import {writeAstroWheelVisualStyle} from '../src/renderers/astro/astroWheelVisualStore';

const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const points=[{id:'Sun',type:'Planet',lon:10,sign:'Aries',signlon:10},{id:'Moon',type:'Planet',lon:70,sign:'Gemini',signlon:10}];
const chart:any={result:{chart:{objects:points,houses},aspects:{normalAsp:{Sun:{Exact:[{id:'Moon',asp:60}],Separative:[],Applicative:[]}}}}};

beforeEach(()=>{localStorage.clear();writeAstroWheelVisualStyle('classical');});

describe('星运盘面释义共享设置',()=>{
 it('打开的原生对话框中显示盘面释义',()=>{
  localStorage.setItem('globalSetup',JSON.stringify({showAstroMeaning:1}));
  const {container}=render(<dialog open><AstroReturnComparisonWheel natal={chart} returned={chart} referenceLayout/></dialog>);
  const dialog=container.querySelector('dialog')!;
  fireEvent.focus(dialog.querySelector('[data-chart="返照"][data-body="Sun"]')!);
  const tooltip=screen.getByRole('tooltip');
  expect(tooltip.textContent).toContain('只有我，没有对立');
  expect(dialog.contains(tooltip)).toBe(true);
 });
 it('参考双盘中的相位符号随第一宫旋转并使用无描边字形',()=>{
  const {container}=render(<AstroReturnComparisonWheel natal={chart} returned={chart} referenceLayout showNatalAspects/>);
  const glyph=container.querySelector('[data-inner-aspect="Sun:Moon:60"] [data-aspect-id]')!;
  expect(glyph.getAttribute('transform')).toMatch(/rotate\(-90\)/);
  expect(glyph.getAttribute('stroke')).toBeNull();
 });
 it('开关保留其他全局设置，并能在双盘开启和关闭星、座、相释义',()=>{
  localStorage.setItem('globalSetup',JSON.stringify({unrelated:'keep'}));
  const {container}=render(<><ChartDisplayOptions/><AstroReturnComparisonWheel natal={chart} returned={chart} referenceLayout showNatalAspects showPointDegrees/></>);
  const setting=screen.getByRole('checkbox',{name:'是否显示星 / 宫 / 座 / 相释义'});
  expect(setting).not.toBeChecked();
  const sun=()=>container.querySelector('[data-chart="返照"][data-meaning-planet="Sun"]')!;
  expect(sun().getAttribute('tabindex')).toBeNull();
  fireEvent.click(setting);
  expect(JSON.parse(localStorage.getItem('globalSetup')!)).toMatchObject({unrelated:'keep',showAstroMeaning:1});
  fireEvent.focus(sun());
  expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
  fireEvent.focus(container.querySelector('[data-reference-zodiac="Aries"]')!);
  expect(screen.getByRole('tooltip').textContent).toContain('白羊座');
  fireEvent.focus(container.querySelector('[data-inner-aspect="Sun:Moon:60"]')!);
  expect(screen.getByRole('tooltip').textContent).toContain('六合（60°）');
  fireEvent.click(setting);
  expect(screen.queryByRole('tooltip')).toBeNull();
  expect(JSON.parse(localStorage.getItem('globalSetup')!).showAstroMeaning).toBe(0);
 });

 it('单盘继承同一设置，星体、宫头星座与相位支持键盘和点击，关闭后保留原有星体提示',()=>{
  localStorage.setItem('globalSetup',JSON.stringify({showAstroMeaning:1}));
  const {container}=render(<><ChartDisplayOptions/><AstroWheel chartData={chart} settings={{referenceAspects:{enabled:['Asp60'],includeOuter:false},referenceAngleLines:true,showCuspDegrees:true}}/></>);
  const sun=container.querySelector('[data-natal-point="Sun"]')!;
  fireEvent.focus(sun);
  expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
  const sign=container.querySelector('[data-cusp-degree="House1"] [data-meaning-sign="Aries"]')!;
  fireEvent.click(sign);
  expect(screen.getByRole('tooltip').textContent).toContain('白羊座');
  fireEvent.focus(container.querySelector('[data-single-aspect="Sun:Moon:60"]')!);
  expect(screen.getByRole('tooltip').textContent).toContain('六合（60°）');
  fireEvent.keyDown(document,{key:'Escape'});
  expect(screen.queryByRole('tooltip')).toBeNull();
  fireEvent.click(screen.getByRole('checkbox',{name:'是否显示星 / 宫 / 座 / 相释义'}));
  fireEvent.mouseEnter(sun,{clientX:50,clientY:50});
  expect(within(screen.getByRole('tooltip')).getByText('太阳')).toBeTruthy();
 });

 it('盘面重算后关闭旧释义，重新打开时使用新黄经',()=>{
  localStorage.setItem('globalSetup',JSON.stringify({showAstroMeaning:1}));
  const changed={result:{...chart.result,chart:{...chart.result.chart,objects:[{...points[0],lon:42},{...points[1]}]}}};
  const view=(returned:any)=><AstroReturnComparisonWheel natal={chart} returned={returned} referenceLayout showPointDegrees/>;
  const {container,rerender}=render(view(chart));
  fireEvent.focus(container.querySelector('[data-chart="返照"][data-body="Sun"]')!);
  expect(screen.getByRole('tooltip').textContent).toContain("白羊10°00′00″");
  rerender(view(changed));
  expect(screen.queryByRole('tooltip')).toBeNull();
  fireEvent.focus(container.querySelector('[data-chart="返照"][data-body="Sun"]')!);
  expect(screen.getByRole('tooltip').textContent).toContain("金牛12°00′00″");
 });

 it('键盘释义关联说明、可固定阅读并在关闭后返回触发点',async()=>{
  localStorage.setItem('globalSetup',JSON.stringify({showAstroMeaning:1}));
  const {container}=render(<AstroReturnComparisonWheel natal={chart} returned={chart} referenceLayout showPointDegrees/>);
  const sun=container.querySelector<SVGElement>('[data-chart="返照"][data-body="Sun"]')!;
  act(()=>sun.focus());
  const tooltip=screen.getByRole('tooltip');
  expect(sun.getAttribute('aria-describedby')?.split(' ')).toContain(tooltip.id);
  expect(within(tooltip).queryByRole('button')).toBeNull();
  fireEvent.keyDown(sun,{key:'Enter'});
  const close=screen.getByRole('button',{name:'关闭释义'});
  act(()=>close.focus());
  await new Promise(resolve=>setTimeout(resolve,200));
  expect(screen.getByRole('tooltip')).toBeVisible();
  fireEvent.click(close);
  expect(screen.queryByRole('tooltip')).toBeNull();
  expect(sun).toHaveFocus();
 });

 it('触摸按下后即固定释义，短暂失焦不会令长内容消失',async()=>{
  localStorage.setItem('globalSetup',JSON.stringify({showAstroMeaning:1}));
  const {container}=render(<AstroReturnComparisonWheel natal={chart} returned={chart} referenceLayout showPointDegrees/>);
  const sun=container.querySelector('[data-chart="返照"][data-body="Sun"]')!;
  const touch=new Event('pointerdown',{bubbles:true});Object.defineProperty(touch,'pointerType',{value:'touch'});
  fireEvent(sun,touch);
  fireEvent.focus(sun);
  fireEvent.blur(sun);
  await new Promise(resolve=>setTimeout(resolve,200));
  expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
  fireEvent.click(screen.getByLabelText('关闭释义'));
  expect(screen.queryByRole('tooltip')).toBeNull();
 });
});
