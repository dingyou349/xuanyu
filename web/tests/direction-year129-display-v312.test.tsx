import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {WesternTimeLordsPanel} from '../src/components/result/WesternTimeLordsPanel';
import {ChartDisplayOptions} from '../src/renderers/astroSettings/ChartDisplayOptions';
import type {Chart} from '../src/types';
import {year129V313 as oracle} from './fixtures/v313-fixtures';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:rpc}));

const source=oracle.charts[0];
const chart={kind:'astrology',params:source.params,result:{chart:{...source.chart,
 objects:source.chart.objects.map(o=>o.id==='Sun'?{...o,house:'House1',ruleHouses:['House5']}
  :o.id==='Moon'?{...o,house:'House4',ruleHouses:['House3','House10']}:o)}}} as unknown as Chart;
const root=()=>screen.getByRole('tree').querySelector('[data-year129-level="1"]') as HTMLElement;
const expand=()=>fireEvent.click(within(root()).getByRole('button',{name:/展开 第1段 太阳/}));

beforeEach(()=>{localStorage.clear();rpc.mockReset();});

// 3.13 replaced the old native seven-table request with a local two-level tree.
describe('星运 129 年系统显示（3.13）',()=>{
 it('自动从真实本命位置生成参考主限，不显示旧的手动计算入口',()=>{
  render(<WesternTimeLordsPanel chart={chart} initialMethod="year129" autoCalculate/>);
  expect(screen.getByRole('tree',{name:'129 年系统运期'}).querySelectorAll('[data-year129-level="1"]')).toHaveLength(oracle.cases[0].rows.length);
  expect(screen.queryByLabelText('传统时限技法')).toBeNull();
  expect(screen.queryByRole('button',{name:'计算传统时限'})).toBeNull();
  expect(rpc).not.toHaveBeenCalled();
 });

 it('缺少本命位置时说明原因，补全后自动生成',()=>{
  const incomplete={...chart,result:{chart:{}}} as Chart;
  const view=render(<WesternTimeLordsPanel chart={incomplete} initialMethod="year129" autoCalculate/>);
  expect(screen.getByRole('status').textContent).toContain('缺少真实本命行星位置');
  view.rerender(<WesternTimeLordsPanel chart={chart} initialMethod="year129" autoCalculate/>);
  expect(screen.getByRole('tree',{name:'129 年系统运期'})).toBeTruthy();
  expect(rpc).not.toHaveBeenCalled();
 });

 it('展开主限后逐行显示新版参考的子限日期与时长',()=>{
  render(<WesternTimeLordsPanel chart={chart} initialMethod="year129" autoCalculate/>);
  expect(root().textContent).toContain('2000-02-29');
  expect(root().textContent).toContain('19.00 年');
  expand();
  const rows=[...root().querySelectorAll('[data-year129-level="2"]')];
  const expected=oracle.cases[0].rows[0].subDirect;
  expect(rows).toHaveLength(7);
  rows.forEach((row,i)=>{
   expect(row.textContent).toContain(expected[i].date);
   expect(row.textContent).toContain(`${expected[i].durYears.toFixed(2)} 年`);
  });
 });

 it('后天宫和释义开关联动主限和子限',()=>{
  render(<><ChartDisplayOptions/><WesternTimeLordsPanel chart={chart} initialMethod="year129" autoCalculate/></>);
  expand();
  expect(root().textContent).not.toContain('(1th; 5R)');
  fireEvent.click(screen.getByRole('checkbox',{name:'星曜附带后天宫信息'}));
  expect(root().textContent?.match(/\(1th; 5R\)/g)).toHaveLength(2);
  expect(root().textContent).toContain('(4th; 3R10R)');
  fireEvent.click(screen.getByRole('checkbox',{name:'是否显示星 / 宫 / 座 / 相释义'}));
  fireEvent.focus(within(root()).getAllByRole('button',{name:'太阳释义'})[0]);
  expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
  fireEvent.focus(within(root()).getByRole('button',{name:'月亮释义'}));
  expect(screen.getByRole('tooltip').textContent).toContain('月亮');
  fireEvent.click(screen.getByRole('checkbox',{name:'是否显示星 / 宫 / 座 / 相释义'}));
  expect(screen.queryByRole('tooltip')).toBeNull();
 });

 it('换盘关闭旧释义，并显示新盘主限',()=>{
  localStorage.setItem('globalSetup',JSON.stringify({showAstroMeaning:1}));
  const view=render(<WesternTimeLordsPanel chart={chart} initialMethod="year129" autoCalculate/>);
  fireEvent.focus(within(root()).getByRole('button',{name:'太阳释义'}));
  expect(screen.getByRole('tooltip')).toBeTruthy();
  const next={...chart,params:{...chart.params,birth:'2010-01-01 12:00:00'}} as Chart;
  view.rerender(<WesternTimeLordsPanel chart={next} initialMethod="year129" autoCalculate/>);
  expect(screen.queryByRole('tooltip')).toBeNull();
  expect(root().textContent).toContain('2010-01-01');
  fireEvent.focus(within(root()).getByRole('button',{name:'太阳释义'}));
  expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
 });
});
