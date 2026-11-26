import {chooseOpenValue,chooseSelectElementValue} from './helpers/select';
import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';
import {PrimaryDirSpherePanel} from '../src/direction/AstroPrimarySkyOriginalPanels';
import {PrimaryDateChartPanel} from '../src/direction/AstroPrimaryDateChartPanel';

const mock=vi.hoisted(()=>({rpc:vi.fn(),snapshot:vi.fn()}));
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:mock.rpc}));
vi.mock('../src/ai/original/astro/primaryDirectPersist',()=>({savePrimaryDirectSnapshotFor:mock.snapshot}));
vi.mock('../src/direction/AstroOriginalPrimaryEvent3DSphere',()=>({AstroOriginalPrimaryEvent3DSphere:()=>null}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=>null}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));
const params={date:'1990/01/01',time:'02:15:00',zone:'+08:00',lat:'30n00',lon:'120e00'};
const chart={params,result:{chart:{objects:[{id:'Sun',lon:15}]}}};
const rows={pd:[[8.5,'D_Saturn_90','N_Sun_0','Z','1998-07-01 12:00:00']]};
const options={pdProjection:'in_zodiaco_abs',pdGeometry:'classic',pdAspectSide:2,
 pdIgnoreSigLat:1,pdIgnorePromLat:0,pdLunarParallax:1,pdTruePosition:1};
beforeEach(()=>{cleanup();localStorage.clear();sessionStorage.clear();vi.clearAllMocks();
 mock.rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?rows:
  {frame:{},points:{},circles:{},rows:[]});});

describe('3.13 Edmund Jones',()=>{
 it('显示改进与经典选项，并将经典、相位侧和取点传递到年表、事件、天球和 AI',async()=>{
  const view=render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  const selector=screen.getByRole('combobox',{name:'主限弧算法'});
  fireEvent.click(selector);
  expect(screen.getByRole('option',{name:'Edmund Jones（改进）'})).toBeInTheDocument();
  chooseOpenValue('in_zodiaco_abs|classic');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  expect(within(panel).getByRole('checkbox',{name:'传统逆向'})).toHaveAttribute('aria-disabled','true');
  expect(within(panel).getByRole('checkbox',{name:'忽略迫星黄纬'})).toHaveAttribute('aria-disabled','true');
  chooseSelectElementValue(within(panel).getByRole('combobox',{name:'相位侧'}),'2');
  for(const label of ['忽略应星黄纬','月亮视差','真位置']) {
   const checkbox=within(panel).getByRole('checkbox',{name:label});
   expect(checkbox).not.toHaveAttribute('aria-disabled','true');fireEvent.click(checkbox);
  }
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining(options)})));
  await waitFor(()=>expect(mock.snapshot).toHaveBeenCalledWith(expect.objectContaining({params:expect.objectContaining(options)})));
  fireEvent.click(screen.getByRole('button',{name:'查看第1条主限事件法盘'}));
  await waitFor(()=>{
   const event=JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null');
   expect(event.projection).toBe('in_zodiaco_abs');
   const {pdProjection,...eventOptions}=options;
   expect(event.pdOptions).toMatchObject(eventOptions);
  });
  view.unmount();render(<PrimaryDirSpherePanel chart={chart}/>);
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'pd_sky_geometry',params:expect.objectContaining(options)})));
 });
 it('从其他投影带入的非传统逆向可恢复默认，恢复后锁定',async()=>{
  render(<AstroPrimaryDirectionTable chart={{...chart,params:{...params,pdTradConverse:0}}}/>);
  await screen.findByRole('button',{name:'已同步'});
  const selector=screen.getByRole('combobox',{name:'主限弧算法'});
  chooseSelectElementValue(selector,'in_zodiaco_abs');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const input=within(screen.getByRole('dialog',{name:'主限应星与迫星扩展'})).getByRole('checkbox',{name:'传统逆向'});
  expect(input).not.toBeChecked();expect(input).not.toHaveAttribute('aria-disabled','true');fireEvent.click(input);
  expect(input).toBeChecked();expect(input).toHaveAttribute('aria-disabled','true');
 });
 it('日期法盘重算年表时继续传入经典及所选设置',async()=>{
  const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
  const dateChart={...chart,params:{...params,...options},result:{chart:{objects:[{id:'Sun',lon:15}],houses}}};
  mock.rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?rows:
   {arc:8.5,date:'1998-07-01 12:00:00',chart:{objects:[{id:'Sun',lon:20}],houses}});
  render(<PrimaryDateChartPanel chart={dateChart}/>);
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining(options)})));
 });
});
