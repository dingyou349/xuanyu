import React from 'react';
import {chooseOpenValue,chooseSelectValue,openSelect} from './helpers/select';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {AstroDecennialsOriginalPanel} from '../src/direction/AstroDecennialsOriginalPanel';
import {ChartDisplayOptions} from '../src/renderers/astroSettings/ChartDisplayOptions';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot} from '../src/ai/techniqueSnapshots';
import {buildDecennialTimeline} from '../src/direction/decennialsOriginalSource';
import {FixedOffsetDecennialMoment} from '../src/direction/decennialMomentCompat';
import {buildCurrentMomentLines} from '../src/ai/original/astro/astroAiSnapshot';

const objects=[['Sun',15],['Moon',100],['Mercury',25],['Venus',220],['Mars',65],['Jupiter',180],['Saturn',290]].map(([id,lon])=>({id,lon}));
const chart={params:{birth:'2000-01-01 12:00:00',zone:'+08:00'},result:{chart:{isDiurnal:true,objects}}};
beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();});

describe('十年大运原版树、设置及 AI 输出',()=>{
 it('初始展开全部一级周期，各分支可独立展开至第四级',()=>{
  render(<AstroDecennialsOriginalPanel chart={chart}/>);
  const tree=screen.getByRole('tree',{name:'十年大运运期'});
  const roots=tree.querySelectorAll('[data-decennial-level="1"]');
  expect(roots.length).toBeGreaterThanOrEqual(7);
  expect(tree.querySelectorAll('[data-decennial-level="2"]')).toHaveLength(roots.length*7);
  expect(tree.querySelectorAll('[data-decennial-level="3"]')).toHaveLength(0);
  const first=roots[0] as HTMLElement;
  const month=first.querySelector('[data-decennial-level="2"]') as HTMLElement;
  fireEvent.click(within(month).getByRole('button',{name:/展开 第2层 第1段/}));
  const day=month.querySelector('[data-decennial-level="3"]') as HTMLElement;
  fireEvent.click(within(day).getByRole('button',{name:/展开 第3层 第1段/}));
  expect(day.querySelectorAll('[data-decennial-level="4"]')).toHaveLength(7);
  expect(day.textContent).toContain('2000-01-13 20:46');
  const other=roots[1].querySelector('[data-decennial-level="2"]') as HTMLElement;
  fireEvent.click(within(other).getByRole('button',{name:/展开 第2层 第1段/}));
  expect(other.querySelector('[data-decennial-level="3"]')).toBeTruthy();
  expect(first.querySelector('[data-decennial-level="4"]')).toBeTruthy();
  fireEvent.click(within(first).getByRole('button',{name:/收起 第1层 第1段/}));
  expect(first.querySelector('[data-decennial-level="2"]')).toBeNull();
 });

 it('四个口径保存到共享设置，重新进入仍使用所选值并保留其他技法',()=>{
  localStorage.setItem('horosa.direction.settings.v1',JSON.stringify({v:1,values:{yearBand:'greatest'}}));
  const view=render(<AstroDecennialsOriginalPanel chart={chart}/>);
  openSelect('十年大运起始主星');
  expect(screen.getAllByRole('option').map(o=>o.getAttribute('data-value'))).toEqual(['sect_light','Saturn','Jupiter','Mars','Sun','Venus','Mercury','Moon']);
  chooseOpenValue('Saturn');
  chooseSelectValue('十年大运主星排列','chaldean');
  chooseSelectValue('十年大运日数算法','hephaistio');
  chooseSelectValue('十年大运历法长度','calendar_365_25');
  expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values).toMatchObject({yearBand:'greatest',decennialStartMode:'Saturn',decennialOrderType:'chaldean',decennialDayMethod:'hephaistio',decennialCalendarType:'calendar_365_25'});
  expect(screen.getByText('当前实际起运：土星')).toBeTruthy();
  expect(screen.queryByText(/^名义：/)).toBeNull();
  view.unmount();render(<AstroDecennialsOriginalPanel chart={chart}/>);
  expect(screen.getByLabelText('十年大运起始主星')).toHaveAttribute('data-value','Saturn');
  expect(screen.getByLabelText('十年大运主星排列')).toHaveAttribute('data-value','chaldean');
  expect(screen.getByLabelText('十年大运日数算法')).toHaveAttribute('data-value','hephaistio');
  expect(screen.getByLabelText('十年大运历法长度')).toHaveAttribute('data-value','calendar_365_25');
 });

 it('四种 AI 输出范围和逐级选择实际改变快照，刷新返回当前选择',()=>{
  render(<AstroDecennialsOriginalPanel chart={chart}/>);
  openSelect('十年大运 AI 输出范围');
  expect(screen.getAllByRole('option').map(o=>o.getAttribute('data-value'))).toEqual(['l1_all','l2_in_l1','l3_in_l2','l4_in_l3']);
  chooseOpenValue('l2_in_l1');
  chooseSelectValue('十年大运 AI L1 选择','1');
  expect(loadTechniqueSnapshot('decennials')?.content).toContain('L1-2：');
  expect(loadTechniqueSnapshot('decennials')?.content).toContain('L2-7：');
  chooseSelectValue('十年大运 AI 输出范围','l3_in_l2');
  chooseSelectValue('十年大运 AI L2 选择','2');
  expect(loadTechniqueSnapshot('decennials')?.content).toContain('L2-3：');
  expect(loadTechniqueSnapshot('decennials')?.content).toContain('L3-7：');
  chooseSelectValue('十年大运 AI 输出范围','l4_in_l3');
  chooseSelectValue('十年大运 AI L1 选择','1');
  chooseSelectValue('十年大运 AI L2 选择','1');
  chooseSelectValue('十年大运 AI L3 选择','3');
  const detail:{module:string;snapshotText?:string}={module:'decennials'};
  window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));
  expect(detail.snapshotText).toContain('L1-2：');
  expect(detail.snapshotText).toContain('L2-2：');
  expect(detail.snapshotText).toContain('L3-4：');
  expect(detail.snapshotText).toContain('L4-7：');
  expect(loadTechniqueSnapshot('decennials')?.meta).toMatchObject({mode:'l4_in_l3',l1:1,l2:1,l3:3});
  chooseSelectValue('十年大运起始主星','Venus');
  expect(screen.getByLabelText('十年大运 AI L1 选择')).toHaveAttribute('data-value','0');
  expect(screen.getByLabelText('十年大运 AI L2 选择')).toHaveAttribute('data-value','0');
  expect(screen.getByLabelText('十年大运 AI L3 选择')).toHaveAttribute('data-value','0');
 });

 it('换盘重建并刷新快照；部分星位提示回退，缺少昼夜时不推定得时光体',()=>{
  const view=render(<AstroDecennialsOriginalPanel chart={chart}/>);
  const tree=screen.getByRole('tree',{name:'十年大运运期'});
  fireEvent.click(within(tree).getAllByRole('button',{name:/展开 第2层 第1段/})[0]);
  const next={params:{birth:'2010-01-01 12:00:00',zone:'+08:00'},chart:{isDiurnal:false,objects:objects.slice(0,2)}};
  view.rerender(<AstroDecennialsOriginalPanel chart={next}/>);
  expect(screen.getByRole('tree',{name:'十年大运运期'}).querySelector('[data-decennial-level="3"]')).toBeNull();
  expect(screen.getByText('当前实际起运：月亮')).toBeTruthy();
  expect(screen.getByText(/本命七行星黄经不完整/)).toBeTruthy();
  const detail:{module:string;snapshotText?:string}={module:'decennials'};
  window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));
  expect(detail.snapshotText).toContain('2010-01-01');
  expect(detail.snapshotText).not.toContain('2000-01-01');
  view.rerender(<AstroDecennialsOriginalPanel chart={{params:next.params,chart:{objects}}}/>);
  expect(screen.queryByRole('tree',{name:'十年大运运期'})).toBeNull();
  expect(screen.getByText(/缺少真实昼夜盘判定/)).toBeTruthy();
  chooseSelectValue('十年大运起始主星','Sun');
  expect(screen.getByRole('tree',{name:'十年大运运期'})).toBeTruthy();
 });

 it('树中星体跟随共享释义选项',()=>{
  render(<><ChartDisplayOptions/><AstroDecennialsOriginalPanel chart={chart}/></>);
  const tree=screen.getByRole('tree',{name:'十年大运运期'});
  expect(within(tree).queryByRole('button',{name:'太阳释义'})).toBeNull();
  fireEvent.click(screen.getByRole('checkbox',{name:'是否显示星 / 宫 / 座 / 相释义'}));
  fireEvent.focus(within(tree).getAllByRole('button',{name:'太阳释义'})[0]);
  expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
 });
});

it('参考民用历处理儒略闰日、改历断日、公元前和时区输入',()=>{
 vi.useFakeTimers();
 try{
  const run=(birth:string,zone:string|number,nowYear:number)=>{
   const now=new Date(0);now.setUTCFullYear(nowYear,8,15);now.setUTCHours(12,0,0,0);vi.setSystemTime(now);
   return buildDecennialTimeline({params:{birth,zone},chart:{isDiurnal:true,objects}}).list;
  };
  expect(run('1500-02-29 23:45:00','-05:30',1510)[0]).toMatchObject({startText:'1500-02-29',endText:'1510-10-04'});
  expect(run('1582-10-04 12:00:00','+08:00',1590)[0]).toMatchObject({startText:'1582-10-04',endText:'1593-05-19'});
  expect(run('-0001-12-30 03:00:00','+09:30',8)[0]).toMatchObject({startText:'-0001-12-30',endText:'0011-08-05'});
  expect(run('0044-03-15 12:00:00',5.5,54)[0].startText).toBe('0044-03-15');
  expect(run('2000/2-29 24:00:00','-4',2010)[0].startText).toBe('2000-03-01');
  expect(run('1582-10-10 12:00:00','+08:00',1590)).toHaveLength(0);
 }finally{vi.useRealTimers();}
});

it('AI 当前年龄按命盘出生时区而非设备时区计算',()=>{
 vi.useFakeTimers();
 try{
  vi.setSystemTime(new Date('2026-10-18T04:00:00Z'));
  expect(buildCurrentMomentLines({params:{birth:'2010-05-05 06:30:00',zone:'+00:00'}},[])).toContain('盘主当前年龄：16.45 岁');
 }finally{vi.useRealTimers();}
});

it('未知时区按设备本地钟面推进，跨夏令时仍显示当地时间',()=>{
 const offset=vi.spyOn(Date.prototype,'getTimezoneOffset').mockImplementation(function(this:Date){
  return this.getUTCMonth()>=2&&this.getUTCMonth()<=9?240:300;
 });
 try{
  const start=Date.parse('2020-01-15T12:00:00Z');
  const m=new FixedOffsetDecennialMoment(start,-300,true);
  expect(m.format('YYYY-MM-DD HH:mm')).toBe('2020-01-15 07:00');
  expect(m.clone().add(182*1440,'minutes').format('YYYY-MM-DD HH:mm')).toBe('2020-07-15 08:00');
 }finally{offset.mockRestore();}
});
