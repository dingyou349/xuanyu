import {chooseSelectElementValue} from './helpers/select';
import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';
import {PrimaryDirSpherePanel} from '../src/direction/AstroPrimarySkyOriginalPanels';
import {PrimaryDateChartPanel} from '../src/direction/AstroPrimaryDateChartPanel';
import {readOriginalPdSettings} from '../src/direction/pdOriginalSettings';

const mock=vi.hoisted(()=>({rpc:vi.fn(),snapshot:vi.fn()}));
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:mock.rpc}));
vi.mock('../src/ai/original/astro/primaryDirectPersist',()=>({savePrimaryDirectSnapshotFor:mock.snapshot}));
vi.mock('../src/direction/AstroOriginalPrimaryEvent3DSphere',()=>({AstroOriginalPrimaryEvent3DSphere:()=>null}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=>null}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));
const params={date:'1990/01/01',time:'02:15:00',zone:'+08:00',lat:'30n00',lon:'120e00'};
const chart={params,result:{chart:{objects:[{id:'Sun',lon:15}]}}};
const rows={pd:[[-8.5,'D_Saturn_90','N_Sun_0','Z','1998-07-01 12:00:00']]};
const options={pdProjection:'in_zodiaco_lon',pdTradConverse:0,pdAspectSide:1,
 pdIgnoreSigLat:0,pdIgnorePromLat:0,pdLunarParallax:1,pdTruePosition:1};
beforeEach(()=>{cleanup();localStorage.clear();sessionStorage.clear();vi.clearAllMocks();
 mock.rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?rows:
  {frame:{},points:{},circles:{},rows:[]});});

describe('3.13 Along Ecliptic',()=>{
 it('允许选择逆向、相位侧和取点，并同步年表、事件、会话、天球与 AI',async()=>{
  const view=render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  const selector=screen.getByRole('combobox',{name:'主限弧算法'});
  chooseSelectElementValue(selector,'in_zodiaco_lon');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  const tradition=within(panel).getByRole('checkbox',{name:'传统逆向'});
  expect(tradition).not.toHaveAttribute('aria-disabled','true');fireEvent.click(tradition);
  const side=within(panel).getByRole('combobox',{name:'相位侧'});
  expect(side).toBeEnabled();chooseSelectElementValue(side,'1');
  for(const label of ['忽略应星黄纬','忽略迫星黄纬'])
   expect(within(panel).getByRole('checkbox',{name:label})).toHaveAttribute('aria-disabled','true');
  for(const label of ['月亮视差','真位置']) {
   const checkbox=within(panel).getByRole('checkbox',{name:label});
   expect(checkbox).not.toHaveAttribute('aria-disabled','true');fireEvent.click(checkbox);
  }
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining(options)})));
  await waitFor(()=>expect(mock.snapshot).toHaveBeenCalledWith(expect.objectContaining({params:expect.objectContaining(options)})));
  expect(readOriginalPdSettings(chart,{})).toMatchObject({pdProjection:'in_zodiaco_lon',pdTradConverse:false,pdAspectSide:1,
   pdPointOptions:{pdIgnoreSigLat:false,pdIgnorePromLat:false,pdLunarParallax:true,pdTruePosition:true}});
  fireEvent.click(screen.getByRole('button',{name:'查看第1条主限事件法盘'}));
  await waitFor(()=>{
   const event=JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null');
   expect(event.projection).toBe('in_zodiaco_lon');
   expect(event.pdOptions).toMatchObject({pdTradConverse:0,pdAspectSide:1,
    pdIgnoreSigLat:0,pdIgnorePromLat:0,pdLunarParallax:1,pdTruePosition:1});
  });
  view.unmount();render(<PrimaryDirSpherePanel chart={chart}/>);
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'pd_sky_geometry',params:expect.objectContaining(options)})));
 });
 it('切换投影后已开启的忽略黄纬可关闭，关闭后不可再开启',async()=>{
  render(<AstroPrimaryDirectionTable chart={{...chart,params:{...params,pdIgnoreSigLat:1,pdIgnorePromLat:1}}}/>);
  await screen.findByRole('button',{name:'已同步'});
  const selector=screen.getByRole('combobox',{name:'主限弧算法'});
  chooseSelectElementValue(selector,'in_zodiaco_lon');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  for(const label of ['忽略应星黄纬','忽略迫星黄纬']) {
   const input=within(panel).getByRole('checkbox',{name:label});
   expect(input).toBeChecked();expect(input).not.toHaveAttribute('aria-disabled','true');fireEvent.click(input);
   expect(input).not.toBeChecked();expect(input).toHaveAttribute('aria-disabled','true');
  }
 });
 it('日期法盘切到 Along Ecliptic 后重算年表时继续传入所选设置',async()=>{
  const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
  const dateChart={...chart,params:{...params,...options},result:{chart:{objects:[{id:'Sun',lon:15}],houses}}};
  mock.rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?rows:
   {arc:8.5,date:'1998-07-01 12:00:00',chart:{objects:[{id:'Sun',lon:20}],houses}});
  render(<PrimaryDateChartPanel chart={dateChart}/>);
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining(options)})));
 });
});
