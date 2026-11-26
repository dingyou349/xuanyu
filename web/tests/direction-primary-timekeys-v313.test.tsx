import {chooseSelectElementValue} from './helpers/select';
import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';
import {PrimaryDateChartPanel} from '../src/direction/AstroPrimaryDateChartPanel';
import {readOriginalPdSettings} from '../src/direction/pdOriginalSettings';
import {primaryEventPdOptions} from '../src/direction/primaryEventSelection';
import {SUPPORTED_PD_TIME_KEYS,PD_TIME_KEY_LABELS} from '../src/direction/directionConstants';
import {getPdTimeKeyLabel} from '../src/ai/original/astro/primaryDirectionSync';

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

beforeEach(()=>{cleanup();localStorage.clear();sessionStorage.clear();vi.clearAllMocks();
 mocks.rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?rows:derived);});

describe('3.13 主限时间钥匙',()=>{
 it('显示原版 38 种钥匙和兼容旧存档的一种，并在 AI 使用相同标签',()=>{
  const added=['TrueSolarArcMean','BirthdaySunLon','KeplerClassic','BraheClassic','VerticalArc',
   'WollnerClassic','SynodicYearClassic','SymbolicMoonClassic','SymbolicWeek','Septenary','NovenaryClassic','SubDuodenary'];
  expect(SUPPORTED_PD_TIME_KEYS).toHaveLength(39);
  for(const key of added){expect(SUPPORTED_PD_TIME_KEYS).toContain(key);expect(getPdTimeKeyLabel(key)).toBe(PD_TIME_KEY_LABELS[key]);}
 });
 it('仅适用的太阳钥匙启用开关，应用后同步表格、事件和法盘',async()=>{
  const view=render(<AstroPrimaryDirectionTable chart={chart}/>);
  await within(screen.getByRole('region',{name:'主限推运数据表格'})).findByText('1998-07-01 12:00:00');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  let panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  expect(within(panel).getByRole('checkbox',{name:'逆向弧用出生前太阳'})).toHaveAttribute('aria-disabled','true');
  fireEvent.click(within(panel).getByRole('button',{name:'关闭'}));
  const keySelect=screen.getByRole('combobox',{name:'主限时间钥匙'});
  chooseSelectElementValue(keySelect,'TrueSolarArc');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  const toggle=within(panel).getByRole('checkbox',{name:'逆向弧用出生前太阳'});
  expect(toggle).not.toHaveAttribute('aria-disabled','true');fireEvent.click(toggle);
  expect(mocks.rpc).toHaveBeenCalledTimes(1);
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  await waitFor(()=>expect(mocks.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdTimeKey:'TrueSolarArc',pdSolarArcRegressive:1})})));
  await waitFor(()=>expect(readOriginalPdSettings(chart,{})).toMatchObject({pdSolarArcRegressive:true}));
  await waitFor(()=>expect(mocks.tableSnapshot).toHaveBeenCalledWith(expect.objectContaining({params:expect.objectContaining({pdSolarArcRegressive:1})})));
  expect(primaryEventPdOptions({pdSolarArcRegressive:1})).toEqual({pdSolarArcRegressive:1});
  view.unmount();render(<PrimaryDateChartPanel chart={chart}/>);
  await waitFor(()=>expect(mocks.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_directed_chart',params:expect.objectContaining({pdTimeKey:'TrueSolarArc',pdSolarArcRegressive:1})})));
  await waitFor(()=>expect(mocks.chartSnapshot).toHaveBeenCalledWith(expect.objectContaining({pdOptions:expect.objectContaining({pdSolarArcRegressive:1})})));
 });
});
