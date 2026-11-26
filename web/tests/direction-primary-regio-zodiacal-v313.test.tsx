import {chooseOpenValue,chooseSelectElementValue} from './helpers/select';
import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';
import {PrimaryDirSpherePanel} from '../src/direction/AstroPrimarySkyOriginalPanels';
import {readOriginalPdSettings} from '../src/direction/pdOriginalSettings';
import {pdPresetOf} from '../src/direction/directionConstants';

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

describe('3.13 黄道 Regiomontanus / Campanus',()=>{
 it('经典口径与方向、相位侧和取点选项同步至年表、事件和天球',async()=>{
  const view=render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  const projection=screen.getByRole('combobox',{name:'主限弧算法'});
  fireEvent.click(projection);
  expect(screen.getByRole('option',{name:'Regiomontanus（改进）'})).toBeInTheDocument();
  expect(screen.getByRole('option',{name:'Campanus（经典）'})).toBeInTheDocument();
  chooseOpenValue('regiomontanus|classic');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  const selector=within(panel).getByLabelText('相位点黄纬');
  const ignore=within(panel).getByRole('checkbox',{name:'忽略迫星黄纬'});
  expect(ignore).toHaveAttribute('aria-disabled','true');chooseSelectElementValue(selector,'4');expect(ignore).not.toHaveAttribute('aria-disabled','true');
  fireEvent.click(ignore);
  fireEvent.click(within(panel).getByRole('checkbox',{name:'真位置'}));
  fireEvent.click(within(panel).getByRole('checkbox',{name:'传统逆向'}));
  chooseSelectElementValue(within(panel).getByLabelText('相位侧'),'2');
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  const options={pdProjection:'regiomontanus',pdGeometry:'classic',pdPromAspectLat:4,
   pdIgnorePromLat:1,pdTruePosition:1,pdTradConverse:0,pdAspectSide:2};
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining(options)})));
  await waitFor(()=>expect(mock.snapshot).toHaveBeenCalledWith(expect.objectContaining({params:expect.objectContaining(options)})));
  fireEvent.click(screen.getByRole('button',{name:'查看第1条主限事件法盘'}));
  await waitFor(()=>{
   const event=JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null');
   expect(event.projection).toBe('regiomontanus');
   const {pdProjection:_,...eventOptions}=options;
   expect(event.pdOptions).toMatchObject(eventOptions);
  });
  view.unmount();render(<PrimaryDirSpherePanel chart={chart}/>);
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'pd_sky_geometry',params:expect.objectContaining(options)})));
 });
 it('Gouchon 预设写入并识别完整的原版组合',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  const preset=screen.getByRole('combobox',{name:'主限流派'});
  fireEvent.click(preset);
  expect(screen.getByRole('option',{name:'Gouchon'})).toBeInTheDocument();
  chooseOpenValue('gouchon');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  expect(within(panel).getByLabelText('相位点黄纬')).toHaveAttribute('data-value','1');
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  const options={pdProjection:'regiomontanus',pdFrame:'regiomontanus',pdtype:0,pdDirect:1,pdConverse:1,
   pdTimeKey:'TrueSolarArc',pdFramework:'aspect',pdParallel:0,pdPromAspectLat:1};
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining(options)})));
  expect(pdPresetOf(options)).toBe('gouchon');
  expect(readOriginalPdSettings(chart,{}).pdPreset).toBe('gouchon');
 });
});
