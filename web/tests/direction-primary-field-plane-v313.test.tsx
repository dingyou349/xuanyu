import {chooseOpenValue,chooseSelectElementValue} from './helpers/select';
import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';
import {PrimaryDirSpherePanel} from '../src/direction/AstroPrimarySkyOriginalPanels';

const mock=vi.hoisted(()=>({rpc:vi.fn(),snapshot:vi.fn()}));
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:mock.rpc}));
vi.mock('../src/ai/original/astro/primaryDirectPersist',()=>({savePrimaryDirectSnapshotFor:mock.snapshot}));
vi.mock('../src/direction/AstroOriginalPrimaryEvent3DSphere',()=>({AstroOriginalPrimaryEvent3DSphere:()=>null}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=>null}));
const params={date:'1990/01/01',time:'02:15:00',zone:'+08:00',lat:'30n00',lon:'120e00'};
const chart={params,result:{chart:{objects:[{id:'Sun',lon:15}]}}};
const rows={pd:[[8.5,'D_Saturn_90','N_Sun_0','Z','1998-07-01 12:00:00']]};
beforeEach(()=>{cleanup();localStorage.clear();sessionStorage.clear();vi.clearAllMocks();
 mock.rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?rows:
  {frame:{},points:{},circles:{},rows:[]});});

describe('3.13 场平面 Field Plane',()=>{
 it('场平面与选项同步至年表、事件和天球',async()=>{
  const projection='ptolemy',label='Ptolemy（半弧）（经典）';
  const view=render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  const selector=screen.getByRole('combobox',{name:'主限弧算法'});
  const direction=screen.getByRole('combobox',{name:'主限方向'});
  chooseSelectElementValue(direction,'4');
  fireEvent.click(selector);
  expect(screen.getByRole('option',{name:label})).toBeInTheDocument();
  chooseOpenValue(projection+'|classic');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  const latitude=within(panel).getByLabelText('相位点黄纬');
  const ignore=within(panel).getByRole('checkbox',{name:'忽略迫星黄纬'});
  expect(latitude).toBeDisabled();
  expect(ignore).toHaveAttribute('aria-disabled','true');
  fireEvent.click(within(panel).getByRole('checkbox',{name:'真位置'}));
  expect(within(panel).getByRole('checkbox',{name:'传统逆向'})).toHaveAttribute('aria-disabled','true');
  chooseSelectElementValue(within(panel).getByLabelText('相位侧'),'2');
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  const options={pdProjection:projection,pdtype:4,pdGeometry:'classic',pdPromAspectLat:0,
   pdIgnorePromLat:0,pdTruePosition:1,pdTradConverse:1,pdAspectSide:2};
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining(options)})));
  await waitFor(()=>expect(mock.snapshot).toHaveBeenCalledWith(expect.objectContaining({params:expect.objectContaining(options)})));
  fireEvent.click(screen.getByRole('button',{name:'查看第1条主限事件法盘'}));
  await waitFor(()=>{
   const event=JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null');
   expect(event.projection).toBe(projection);
   const {pdProjection:_,pdtype:__,...eventOptions}=options;
   expect(event.pdOptions.pdtype).toBe(4);
   expect(event.pdOptions).toMatchObject(eventOptions);
  });
  view.unmount();render(<PrimaryDirSpherePanel chart={chart}/>);
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'pd_sky_geometry',params:expect.objectContaining(options)})));
 });
});
