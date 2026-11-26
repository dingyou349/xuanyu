import {chooseSelectElementValue} from './helpers/select';
import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';
import {PrimaryDateChartPanel} from '../src/direction/AstroPrimaryDateChartPanel';
import {readOriginalPdSettings} from '../src/direction/pdOriginalSettings';
import {primaryEventPdOptions} from '../src/direction/primaryEventSelection';

const mocks=vi.hoisted(()=>({rpc:vi.fn(),tableSnapshot:vi.fn(),chartSnapshot:vi.fn()}));
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:mocks.rpc}));
vi.mock('../src/ai/original/astro/primaryDirectPersist',()=>({savePrimaryDirectSnapshotFor:mocks.tableSnapshot}));
vi.mock('../src/ai/original/astro/primaryDirChartPersist',()=>({savePrimaryDirChartSnapshotFor:mocks.chartSnapshot}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=> <div>主限双盘</div>}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));

const params={date:'1990/01/01',time:'02:15:00',zone:'+08:00',lat:'30n00',lon:'120e00'};
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const chart={params,result:{chart:{objects:[{id:'Sun',lon:15},{id:'Asc',lon:10}],houses}},predictives:{primaryDirection:[]}};
const rows={pd:[[8.5,'N_Saturn_0','N_Sun_0','Z','1998-07-01 12:00:00']]};
const derived={arc:8.5,date:'1998-07-01 12:00:00',chart:{objects:[{id:'Sun',lon:20},{id:'Asc',lon:11}],houses}};

beforeEach(()=>{
 cleanup();localStorage.clear();sessionStorage.clear();vi.clearAllMocks();
 mocks.rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?rows:derived);
});
describe('3.13 主限日期年长',()=>{
 it('修改扩展草稿后应用，再由同盘法盘和 AI 接收同一设置',async()=>{
  const view=render(<AstroPrimaryDirectionTable chart={chart}/>);
  await within(screen.getByRole('region',{name:'主限推运数据表格'})).findByText('1998-07-01 12:00:00');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  const selector=within(panel).getByLabelText('日期年长');
  expect(selector).toHaveAttribute('data-value','0');
  chooseSelectElementValue(selector,'1');
  expect(mocks.rpc).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button',{name:'重新计算'})).toBeEnabled();
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  await waitFor(()=>expect(mocks.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdYearDays:1})})));
  await waitFor(()=>expect(readOriginalPdSettings(chart,{})).toMatchObject({pdYearDays:1}));
  await waitFor(()=>expect(mocks.tableSnapshot).toHaveBeenCalledWith(expect.objectContaining({params:expect.objectContaining({pdYearDays:1})})));
  expect(primaryEventPdOptions({pdYearDays:1})).toEqual({pdYearDays:1});
  view.unmount();
  render(<PrimaryDateChartPanel chart={chart}/>);
  await waitFor(()=>expect(mocks.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_directed_chart',params:expect.objectContaining({pdYearDays:1})})));
  expect(within(screen.getByRole('table',{name:'主限法盘当前状态'})).getByRole('row',{name:/^日期年长 /})).toHaveTextContent('365 / 366（随主限法表「扩展」）');
  await waitFor(()=>expect(mocks.chartSnapshot).toHaveBeenCalledWith(expect.objectContaining({pdOptions:expect.objectContaining({pdYearDays:1})})));
 });
 it('旧命盘缺省为实际天数，非法持久值也回落',()=>{
  expect(readOriginalPdSettings(chart,{})).toMatchObject({pdYearDays:0});
  expect(readOriginalPdSettings({...chart,params:{...params,pdYearDays:3}},{})).toMatchObject({pdYearDays:0});
 });
});
