import {chooseSelectElementValue} from './helpers/select';
import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';
import {PrimaryDirSpherePanel} from '../src/direction/AstroPrimarySkyOriginalPanels';
import {PrimaryDateChartPanel} from '../src/direction/AstroPrimaryDateChartPanel';
import {readOriginalPdSettings} from '../src/direction/pdOriginalSettings';
import {writePdSession} from '../src/direction/pdSettingsSession';
import {primaryEventPdOptions} from '../src/direction/primaryEventSelection';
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
const keys={pdIgnoreSigLat:1,pdIgnorePromLat:1,pdLunarParallax:1,pdTruePosition:1};
beforeEach(()=>{cleanup();localStorage.clear();sessionStorage.clear();vi.clearAllMocks();
 mock.rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?rows:
  {frame:{},points:{},circles:{},rows:[]});});

describe('3.13 主限取点选项',()=>{
 it('选择后同步年表、同盘会话、事件、天球与 AI',async()=>{
  const view=render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  expect(within(panel).getByRole('checkbox',{name:'忽略迫星黄纬'})).toHaveAttribute('aria-disabled','true');
  for(const label of ['忽略应星黄纬','月亮视差','真位置'])
   fireEvent.click(within(panel).getByRole('checkbox',{name:label}));
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({...keys,pdIgnorePromLat:0})})));
  expect(readOriginalPdSettings(chart,{}).pdPointOptions).toEqual({
   pdIgnoreSigLat:true,pdIgnorePromLat:false,pdLunarParallax:true,pdTruePosition:true});
  expect(primaryEventPdOptions(keys)).toEqual(keys);
  await waitFor(()=>expect(mock.snapshot).toHaveBeenCalledWith(expect.objectContaining({params:expect.objectContaining({...keys,pdIgnorePromLat:0})})));
  fireEvent.click(screen.getByRole('button',{name:'查看第1条主限事件法盘'}));
  await waitFor(()=>expect(JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null').pdOptions).toMatchObject({...keys,pdIgnorePromLat:0}));
  const snapshot=buildPrimaryDirectSnapshotText({params:keys,predictives:{primaryDirection:rows.pd}});
  for(const label of ['忽略应星黄纬','忽略迫星黄纬','月亮视差','真位置'])expect(snapshot).toContain(`${label}：开`);
  view.unmount();render(<PrimaryDirSpherePanel chart={chart}/>);
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'pd_sky_geometry',params:expect.objectContaining({...keys,pdIgnorePromLat:0})})));
 });
 it('不支持的组合停止传入选项并保留原设置，返回后恢复',async()=>{
  render(<AstroPrimaryDirectionTable chart={{...chart,params:{...params,...keys}}}/>);
  await screen.findByRole('button',{name:'已同步'});
  const selector=screen.getByRole('combobox',{name:'主限方向'});
  chooseSelectElementValue(selector,'2');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  const checkbox=within(panel).getByRole('checkbox',{name:'真位置'});
  expect(checkbox).toHaveAttribute('aria-disabled','true');expect(checkbox).not.toBeChecked();
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdtype:2,
    pdIgnoreSigLat:0,pdIgnorePromLat:0,pdLunarParallax:0,pdTruePosition:0})})));
  chooseSelectElementValue(selector,'0');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  expect(within(screen.getByRole('dialog',{name:'主限应星与迫星扩展'})).getByRole('checkbox',{name:'真位置'})).toBeChecked();
 });
 it('日期法盘获取首条事件和切换算法重算时保留并传入设置',async()=>{
  const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
  const dateChart={...chart,result:{chart:{objects:[{id:'Sun',lon:15}],houses}}};
  mock.rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?rows:
   {arc:8.5,date:'1998-07-01 12:00:00',chart:{objects:[{id:'Sun',lon:20}],houses}});
  writePdSession(params,{...keys,pdAspectSide:1});
  render(<PrimaryDateChartPanel chart={dateChart}/>);
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({...keys,pdAspectSide:1})})));
  chooseSelectElementValue(screen.getByRole('combobox',{name:'主限盘弧算法'}),'horosa_legacy');
  fireEvent.click(screen.getByRole('button',{name:'计算'}));
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdProjection:'horosa_legacy',pdAspectSide:1,...keys})})));
  await waitFor(()=>expect(screen.getByRole('button',{name:'已同步'})).toBeDisabled());
  expect(readOriginalPdSettings(dateChart,{})).toMatchObject({pdAspectSide:1,pdPointOptions:{
   pdIgnoreSigLat:true,pdIgnorePromLat:true,pdLunarParallax:true,pdTruePosition:true}});
  chooseSelectElementValue(screen.getByRole('combobox',{name:'主限盘弧算法'}),'ptolemy');
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdProjection:'ptolemy',...keys,pdAspectSide:1})})));
 });
});
