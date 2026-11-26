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
const rows={pd:[[-8.5,'D_Saturn_90','N_Sun_0','Z','1998-07-01 12:00:00']]};
beforeEach(()=>{cleanup();localStorage.clear();sessionStorage.clear();vi.clearAllMocks();
 mock.rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?rows:
  {frame:{},points:{},circles:{},rows:[]});});

describe('3.13 主限传统逆向',()=>{
 it('默认开启，仅显式的假值关闭',()=>{
  expect(readOriginalPdSettings(chart,{}).pdTradConverse).toBe(true);
  for(const value of [false,0,'0','false'])
   expect(readOriginalPdSettings({...chart,params:{...params,pdTradConverse:value}},{}).pdTradConverse).toBe(false);
  expect(readOriginalPdSettings({...chart,params:{...params,pdTradConverse:'other'}},{}).pdTradConverse).toBe(true);
 });
 it('扩展徽标统计偏离默认的方向与取点选项',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  fireEvent.click(within(panel).getByRole('checkbox',{name:'传统逆向'}));
  fireEvent.click(within(panel).getByRole('checkbox',{name:'月亮视差'}));
  chooseSelectElementValue(within(panel).getByLabelText('相位侧'),'1');
  chooseSelectElementValue(within(panel).getByLabelText('日期年长'),'1');
  expect(screen.getByRole('button',{name:'扩展·4'})).toBeInTheDocument();
 });
 it('扩展面板按原版分组排列取点与方向及附加促发',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  expect([...panel.querySelectorAll('.modal-body-grid > .modal-col > .col-title')]
   .map(node=>node.textContent?.replace(/全选\|清空/g,'').trim()))
   .toEqual(['应星扩展','迫星扩展','取点与方向','附加促发']);
 });
 it('关闭后同步年表、事件、同盘会话、天球与 AI',async()=>{
  const view=render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  const input=within(panel).getByRole('checkbox',{name:'传统逆向'});
  expect(input).toBeChecked();fireEvent.click(input);
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdTradConverse:0})})));
  expect(readOriginalPdSettings(chart,{}).pdTradConverse).toBe(false);
  expect(primaryEventPdOptions({pdTradConverse:0})).toEqual({pdTradConverse:0});
  await waitFor(()=>expect(mock.snapshot).toHaveBeenCalledWith(expect.objectContaining({params:expect.objectContaining({pdTradConverse:0})})));
  fireEvent.click(screen.getByRole('button',{name:'查看第1条主限事件法盘'}));
  await waitFor(()=>expect(JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null').pdOptions).toMatchObject({pdTradConverse:0}));
  expect(buildPrimaryDirectSnapshotText({params:{pdTradConverse:0},predictives:{primaryDirection:rows.pd}})).toContain('传统逆向：关');
  view.unmount();render(<PrimaryDirSpherePanel chart={chart}/>);
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'pd_sky_geometry',params:expect.objectContaining({pdTradConverse:0})})));
 });
 it('不支持的方向使用默认值但保留选择，切回后恢复',async()=>{
  render(<AstroPrimaryDirectionTable chart={{...chart,params:{...params,pdTradConverse:0}}}/>);
  await screen.findByRole('button',{name:'已同步'});
  const selector=screen.getByRole('combobox',{name:'主限方向'});
  chooseSelectElementValue(selector,'2');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  const input=within(panel).getByRole('checkbox',{name:'传统逆向'});
  expect(input).toHaveAttribute('aria-disabled','true');expect(input).toBeChecked();
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdtype:2,pdTradConverse:1})})));
  expect(readOriginalPdSettings(chart,{}).pdTradConverse).toBe(false);
  chooseSelectElementValue(selector,'0');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  expect(within(screen.getByRole('dialog',{name:'主限应星与迫星扩展'})).getByRole('checkbox',{name:'传统逆向'})).not.toBeChecked();
 });
 it('日期法盘取首条事件和重算时发送有效值并保留原选择',async()=>{
  const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
  const dateChart={...chart,result:{chart:{objects:[{id:'Sun',lon:15}],houses}}};
  mock.rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?rows:
   {arc:8.5,date:'1998-07-01 12:00:00',chart:{objects:[{id:'Sun',lon:20}],houses}});
  writePdSession(params,{pdTradConverse:0});
  render(<PrimaryDateChartPanel chart={dateChart}/>);
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdTradConverse:0})})));
  chooseSelectElementValue(screen.getByRole('combobox',{name:'主限盘弧算法'}),'horosa_legacy');
  fireEvent.click(screen.getByRole('button',{name:'计算'}));
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdProjection:'horosa_legacy',pdTradConverse:0})})));
  await waitFor(()=>expect(screen.getByRole('button',{name:'已同步'})).toBeDisabled());
  expect(readOriginalPdSettings(dateChart,{}).pdTradConverse).toBe(false);
  chooseSelectElementValue(screen.getByRole('combobox',{name:'主限盘弧算法'}),'ptolemy');
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdProjection:'ptolemy',pdTradConverse:0})})));
 });
});
