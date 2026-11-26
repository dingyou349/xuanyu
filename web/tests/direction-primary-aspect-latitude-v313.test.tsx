import {chooseOpenValue,chooseSelectElementValue} from './helpers/select';
import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';
import {PrimaryDirSpherePanel} from '../src/direction/AstroPrimarySkyOriginalPanels';
import {PrimaryDateChartPanel} from '../src/direction/AstroPrimaryDateChartPanel';
import {readOriginalPdSettings} from '../src/direction/pdOriginalSettings';
import {writePdSession} from '../src/direction/pdSettingsSession';
import {buildPrimaryDirectSnapshotText} from '../src/ai/original/astro/primaryDirectSnapshot';

const mock=vi.hoisted(()=>({rpc:vi.fn(),snapshot:vi.fn()}));
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:mock.rpc}));
vi.mock('../src/ai/original/astro/primaryDirectPersist',()=>({savePrimaryDirectSnapshotFor:mock.snapshot}));
vi.mock('../src/direction/AstroOriginalPrimaryEvent3DSphere',()=>({AstroOriginalPrimaryEvent3DSphere:()=>null}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=>null}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));
const params={date:'1990/01/01',time:'02:15:00',zone:'+08:00',lat:'30n00',lon:'120e00'};
const chart={params,result:{chart:{objects:[{id:'Sun',lon:15}]}}};
const rows={pd:[[8.5,'D_Saturn_90','N_Sun_0','Z','1998-07-01 12:00:00']]};
beforeEach(()=>{cleanup();localStorage.clear();sessionStorage.clear();vi.clearAllMocks();
 mock.rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?rows:
  {frame:{},points:{},circles:{},rows:[]});});

describe('3.13 迫星相位点黄纬',()=>{
 it('提供五档，按选择解锁忽略迫星黄纬并同步年表、事件、天球和 AI',async()=>{
  const view=render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  const selector=within(panel).getByRole('combobox',{name:'相位点黄纬'});
  fireEvent.click(selector);
  for(const label of ['在黄道上','合冲带黄纬','余弦递减','线性递减','按宫位'])
   expect(screen.getByRole('option',{name:label})).toBeInTheDocument();
  const ignore=within(panel).getByRole('checkbox',{name:'忽略迫星黄纬'});
  expect(ignore).toHaveAttribute('aria-disabled','true');chooseOpenValue('2');expect(ignore).not.toHaveAttribute('aria-disabled','true');
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdPromAspectLat:2})})));
  expect(readOriginalPdSettings(chart,{})).toMatchObject({pdPromAspectLat:2,pdPreset:'custom'});
  await waitFor(()=>expect(mock.snapshot).toHaveBeenCalledWith(expect.objectContaining({params:expect.objectContaining({pdPromAspectLat:2})})));
  fireEvent.click(screen.getByRole('button',{name:'查看第1条主限事件法盘'}));
  await waitFor(()=>expect(JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null').pdOptions.pdPromAspectLat).toBe(2));
  expect(buildPrimaryDirectSnapshotText({params:{pdPromAspectLat:2},predictives:{primaryDirection:rows.pd}})).toContain('相位点黄纬：余弦递减');
  view.unmount();render(<PrimaryDirSpherePanel chart={chart}/>);
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'pd_sky_geometry',params:expect.objectContaining({pdPromAspectLat:2})})));
 });
 it('不支持的方向按默认计算并保留选择，切回后恢复',async()=>{
  render(<AstroPrimaryDirectionTable chart={{...chart,params:{...params,pdPromAspectLat:4}}}/>);
  await screen.findByRole('button',{name:'已同步'});
  const direction=screen.getByRole('combobox',{name:'主限方向'});
  chooseSelectElementValue(direction,'2');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  let panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  expect(within(panel).getByRole('combobox',{name:'相位点黄纬'})).toHaveAttribute('data-value','4');
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdtype:2,pdPromAspectLat:0})})));
  chooseSelectElementValue(direction,'0');fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  expect(within(panel).getByRole('combobox',{name:'相位点黄纬'})).toHaveAttribute('data-value','4');
 });
 it('日期法盘取首条事件与重算年表沿用该档，流派预设可恢复默认档',async()=>{
  const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
  const dateChart={...chart,result:{chart:{objects:[{id:'Sun',lon:15}],houses}}};
  mock.rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?rows:
   {arc:8.5,date:'1998-07-01 12:00:00',chart:{objects:[{id:'Sun',lon:20}],houses}});
  writePdSession(params,{pdPromAspectLat:3});
  const view=render(<PrimaryDateChartPanel chart={dateChart}/>);
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdPromAspectLat:3})})));
  view.unmount();render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  const preset=screen.getByRole('combobox',{name:'主限流派'});
  expect(preset).toHaveAttribute('data-value','custom');chooseSelectElementValue(preset,'horosa');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  expect(within(screen.getByRole('dialog',{name:'主限应星与迫星扩展'})).getByRole('combobox',{name:'相位点黄纬'})).toHaveAttribute('data-value','0');
 });
});
