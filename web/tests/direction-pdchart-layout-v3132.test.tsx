import {chooseSelectElementValue} from './helpers/select';
import React from 'react';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {PrimaryDirChartPanel} from '../src/direction/AstroPrimarySkyOriginalPanels';
import {setTimedQuick} from './helpers/timedPredictive';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/original/astro/primaryDirChartPersist',()=>({savePrimaryDirChartSnapshotFor:vi.fn()}));

const objects=[{id:'Asc',lon:10},{id:'Sun',lon:90}];
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 chart:{objects,houses},predictives:{primaryDirection:[]}};
const result={arc:1,date:'1990-01-02 12:00:00',chart:{objects,houses}};

beforeEach(()=>{
 sessionStorage.clear();localStorage.clear();
 rpc.mockReset().mockResolvedValue(result);
});

describe('3.13.2 主限法盘右栏',()=>{
 it('紧凑时间栏与状态、说明卡片保留计算和设置同步',async()=>{
  render(<PrimaryDirChartPanel chart={chart}/>);
  const side=screen.getByRole('region',{name:'主限法盘设置'});
  expect(within(side).getByRole('heading',{name:/主限法盘/})).toBeTruthy();
  expect(within(side).getByRole('button',{name:'主限盘时间选择'})).toBeTruthy();
  expect(screen.getByLabelText('主限盘目标年份')).not.toBeVisible();
  const status=within(side).getByRole('table',{name:'主限法盘当前状态'});
  expect(within(status).getByRole('columnheader',{name:'项目'})).toBeTruthy();
  expect(within(status).getByRole('columnheader',{name:'当前值'})).toBeTruthy();
  expect(within(status).getByRole('row',{name:/盘面宫制/})).toHaveTextContent('Alcabitius');
  expect(within(side).getByRole('region',{name:'说明'})).toBeTruthy();
  await waitFor(()=>expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({method:'primary_directed_chart'})));
  setTimedQuick('主限盘','20261231235800');
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_directed_chart',params:expect.objectContaining({datetime:'2026-12-31 23:58:00',dirZone:'+00:00'})})));
  fireEvent.click(within(side).getByRole('button',{name:'主限盘向后一步'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   params:expect.objectContaining({datetime:'2027-01-01 00:02:00'})})));
  chooseSelectElementValue(within(side).getByRole('combobox',{name:'主限盘宫制'}),'wholesign');
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({pdFrame:'wholesign'})})));
 });

 it('用户开始编辑时，不让迟到的首个事件覆盖当前时间',async()=>{
  let finish!: (value:unknown)=>void;
  rpc.mockImplementation((_endpoint,args)=>args.method==='primary_direction'
   ? new Promise(resolve=>{finish=resolve;}) : Promise.resolve(result));
  const withoutCachedRows={...chart,predictives:undefined};
  render(<PrimaryDirChartPanel chart={withoutCachedRows}/>);
  await waitFor(()=>expect(finish).toBeTypeOf('function'));
  const trigger=screen.getByRole('button',{name:'主限盘时间选择'});
  fireEvent.focus(trigger);
  fireEvent.click(trigger);
  await act(async()=>finish({pd:[[1,'N_Sun_0','N_Moon_0','Z','1995-01-01 12:00:00']]}));
  expect(trigger).toHaveTextContent('1990-01-02 12:00:00');
 });
 it.each([
  ['更多日期字段','主限盘目标年份'],
  ['直接输入时间与时区','主限盘日期'],
 ])('打开%s后开始编辑时，迟到的事件不会覆盖输入',async(summary,label)=>{
  let finish!: (value:unknown)=>void;
  rpc.mockImplementation((_endpoint,args)=>args.method==='primary_direction'
   ? new Promise(resolve=>{finish=resolve;}) : Promise.resolve(result));
  render(<PrimaryDirChartPanel chart={{...chart,predictives:undefined}}/>);
  await waitFor(()=>expect(finish).toBeTypeOf('function'));
  fireEvent.click(screen.getByText(summary));
  fireEvent.focus(screen.getByLabelText(label));
  await act(async()=>finish({pd:[[1,'N_Sun_0','N_Moon_0','Z','1995-01-01 12:00:00']]}));
  expect(screen.getByRole('button',{name:'主限盘时间选择'})).toHaveTextContent('1990-01-02 12:00:00');
 });

 it('时间弹层确认未改变的时刻时仍可重试失败的计算',async()=>{
  rpc.mockRejectedValueOnce(new Error('模拟失败')).mockResolvedValue(result);
  render(<PrimaryDirChartPanel chart={chart}/>);
  await screen.findByText('模拟失败');
  fireEvent.click(screen.getByRole('button',{name:'主限盘时间选择'}));
  const editor=screen.getByRole('dialog',{name:'主限盘时间编辑器'});
  fireEvent.click(within(editor).getByRole('button',{name:'确定'}));
  await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(2));
  await waitFor(()=>expect(screen.queryByText('模拟失败')).toBeNull());
 });

});
