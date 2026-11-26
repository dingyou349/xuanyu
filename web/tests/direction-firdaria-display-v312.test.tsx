import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {WesternTimeLordsPanel} from '../src/components/result/WesternTimeLordsPanel';
import {ChartDisplayOptions} from '../src/renderers/astroSettings/ChartDisplayOptions';
import type {Chart} from '../src/types';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:rpc}));

const rulers=['Sun','Venus','Mercury','Moon','Saturn','Jupiter','Mars','North Node','South Node'];
const periods=rulers.map((id,i)=>({mainDirect:id,subDirect:[
 {subDirect:id,date:`200${i}-01-01`},
 {subDirect:'Moon',date:`200${i}-07-01`},
]}));
const chart={kind:'astrology',params:{zone:'+08:00'},result:{chart:{date:{jd:2447892,utcoffset:'+08:00'},isDiurnal:true,
 objects:[{id:'Sun',house:'House1',ruleHouses:['House5']},{id:'Moon',house:'House4',ruleHouses:['House3','House10']}]}}} as unknown as Chart;

beforeEach(()=>{
 localStorage.clear();
 rpc.mockReset().mockResolvedValue({ResultCode:0,completeWesternTimingAvailable:false,Result:periods});
});

describe('星运法达星限显示',()=>{
 it('计算前显示加载状态，失败时保留标题说明，取得周期后才显示段数',async()=>{
  let fail!:(error:Error)=>void;
  rpc.mockImplementationOnce(()=>new Promise((_resolve,reject)=>{fail=reject;}));
  render(<WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate/>);
  expect(screen.getByRole('status')).toHaveAttribute('aria-busy','true');
  expect(screen.getByRole('status')).toHaveTextContent('正在计算法达星限…');
  expect(screen.queryByRole('table')).toBeNull();
  fail(new Error('测试计算失败'));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.getByRole('heading',{name:/法达星限/})).not.toHaveTextContent('段主限');
  expect(screen.getByText(/按昼夜生定起始星/)).toBeTruthy();
 });

 it('按九个主限分别展示原版主题与子限，保留每条真实日期',async()=>{
  render(<WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate/>);
  const sun=await screen.findByRole('table',{name:'太阳主限周期'});
  const heading=screen.getByRole('heading',{name:/法达星限/});
  expect(heading.textContent).toContain('共 9 段主限');
  expect(screen.getByText(/按昼夜生定起始星/)).toBeTruthy();
  expect(heading.compareDocumentPosition(sun)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  const tables=screen.getAllByRole('table');
  expect(tables).toHaveLength(9);
  expect(within(sun).getAllByRole('row')).toHaveLength(3);
  expect(within(sun).getByText('2000-01-01')).toBeTruthy();
  expect(within(sun).getByText('2000-07-01')).toBeTruthy();
  expect(sun.closest('section')?.textContent).toContain('日主限 · 名誉/权威/事业显达');
  const south=screen.getByRole('table',{name:'南交点主限周期'});
  expect(south.closest('section')?.textContent).toContain('龙尾主限 · 消减离散');
  expect(within(south).getByText('2008-07-01')).toBeTruthy();
 });

 it('后天宫与释义跟随共享设置立即启闭，主限和子限各使用本命星体',async()=>{
  render(<><ChartDisplayOptions/><WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate/></>);
  const table=await screen.findByRole('table',{name:'太阳主限周期'});
  expect(within(table).queryByText('(1th; 5R)')).toBeNull();
  expect(within(table).queryByRole('button',{name:'太阳释义'})).toBeNull();
  fireEvent.click(screen.getByRole('checkbox',{name:'星曜附带后天宫信息'}));
  expect(within(table).getAllByText('(1th; 5R)')).toHaveLength(3);
  expect(within(table).getByText('(4th; 3R10R)')).toBeTruthy();
  fireEvent.click(screen.getByRole('checkbox',{name:'是否显示星 / 宫 / 座 / 相释义'}));
  fireEvent.focus(within(table).getAllByRole('button',{name:'太阳释义'})[0]);
  expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
  fireEvent.focus(within(table).getByRole('button',{name:'月亮释义'}));
  expect(screen.getByRole('tooltip').textContent).toContain('月亮');
  fireEvent.click(screen.getByRole('checkbox',{name:'是否显示星 / 宫 / 座 / 相释义'}));
  expect(screen.queryByRole('tooltip')).toBeNull();
  expect(within(table).queryByRole('button',{name:'月亮释义'})).toBeNull();
  fireEvent.click(screen.getByRole('checkbox',{name:'星曜附带后天宫信息'}));
  expect(within(table).queryByText('(1th; 5R)')).toBeNull();
 });

 it('换本命并开始重算时关闭旧释义，新的周期数据到达后仍可打开',async()=>{
  localStorage.setItem('globalSetup',JSON.stringify({showAstroMeaning:1}));
  let finish!:(value:unknown)=>void;
  rpc.mockResolvedValueOnce({ResultCode:0,completeWesternTimingAvailable:false,Result:periods})
   .mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  const view=render(<WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate/>);
  const table=await screen.findByRole('table',{name:'太阳主限周期'});
  fireEvent.focus(within(table).getAllByRole('button',{name:'太阳释义'})[0]);
  expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
  const next={...chart,result:{chart:{date:{jd:2451545,utcoffset:'+08:00'},isDiurnal:true}}} as Chart;
  view.rerender(<WesternTimeLordsPanel chart={next} initialMethod="firdaria" autoCalculate/>);
  expect(screen.queryByRole('tooltip')).toBeNull();
  finish({ResultCode:0,completeWesternTimingAvailable:false,Result:periods});
  const newTable=await screen.findByRole('table',{name:'太阳主限周期'});
  fireEvent.focus(within(newTable).getAllByRole('button',{name:'太阳释义'})[0]);
  expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
 });
});
