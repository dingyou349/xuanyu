import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';
import {PrimaryDirSpherePanel} from '../src/direction/AstroPrimarySkyOriginalPanels';
import {readOriginalPdSettings} from '../src/direction/pdOriginalSettings';
import {primaryEventPdOptions} from '../src/direction/primaryEventSelection';
import {buildPrimaryDirectSnapshotText} from '../src/ai/original/astro/primaryDirectSnapshot';
import {chooseSelectElementValue} from './helpers/select';

const mock=vi.hoisted(()=>({rpc:vi.fn(),snapshot:vi.fn()}));
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:mock.rpc}));
vi.mock('../src/ai/original/astro/primaryDirectPersist',()=>({savePrimaryDirectSnapshotFor:mock.snapshot}));
vi.mock('../src/direction/AstroOriginalPrimaryEvent3DSphere',()=>({AstroOriginalPrimaryEvent3DSphere:()=>null}));
const params={date:'1990/01/01',time:'02:15:00',zone:'+08:00',lat:'30n00',lon:'120e00'};
const chart={params,result:{chart:{objects:[{id:'Sun',lon:15}]}}};
const rows={pd:[[8.5,'D_Saturn_90','N_Sun_0','Z','1998-07-01 12:00:00']]};
beforeEach(()=>{cleanup();localStorage.clear();sessionStorage.clear();vi.clearAllMocks();
 mock.rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?rows:
  {frame:{},points:{},circles:{},rows:[]});});

describe('3.13 相位侧',()=>{
 it('恢复合法数值和字符串，忽略无效的存档值',()=>{
  expect(readOriginalPdSettings({...chart,params:{...params,pdAspectSide:'2'}},{}).pdAspectSide).toBe(2);
  expect(readOriginalPdSettings({...chart,params:{...params,pdAspectSide:7}},{}).pdAspectSide).toBe(0);
 });
 it('选择右旋后同步计算、会话、事件、天球和 AI',async()=>{
  const view=render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  const side=within(panel).getByRole('combobox',{name:'相位侧'});
  chooseSelectElementValue(side,'1');
  expect(side).toHaveAttribute('data-value','1');
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdAspectSide:1})})));
  await waitFor(()=>expect(readOriginalPdSettings(chart,{}).pdAspectSide).toBe(1));
  await waitFor(()=>expect(mock.snapshot).toHaveBeenCalledWith(expect.objectContaining({params:expect.objectContaining({pdAspectSide:1})})));
  expect(primaryEventPdOptions({pdAspectSide:1})).toEqual({pdAspectSide:1});
  expect(buildPrimaryDirectSnapshotText({params:{pdAspectSide:1},predictives:{primaryDirection:rows.pd}}))
   .toContain('相位侧：只出右旋');
  view.unmount();render(<PrimaryDirSpherePanel chart={chart}/>);
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'pd_sky_geometry',params:expect.objectContaining({pdAspectSide:1})})));
 });
 it('界限向运禁用相位侧，返回相位主限后保留选择',async()=>{
  render(<AstroPrimaryDirectionTable chart={{...chart,params:{...params,pdAspectSide:2}}}/>);
  await screen.findByRole('button',{name:'已同步'});
  const direction=screen.getByRole('combobox',{name:'主限方向'});
  chooseSelectElementValue(direction,'2');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  const side=within(panel).getByRole('combobox',{name:'相位侧'});
  expect(side).toBeDisabled();expect(side).toHaveAttribute('data-value','0');
  expect(within(panel).getByText(/此算法暂不支持相位侧/)).toBeInTheDocument();
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdtype:2,pdAspectSide:0})})));
  chooseSelectElementValue(direction,'0');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  expect(within(screen.getByRole('dialog',{name:'主限应星与迫星扩展'})).getByRole('combobox',{name:'相位侧'})).toHaveAttribute('data-value','2');
 });
});
