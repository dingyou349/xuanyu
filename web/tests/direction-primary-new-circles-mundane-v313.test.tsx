import {chooseOpenValue,chooseSelectElementValue} from './helpers/select';
import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';
import {PrimaryDirSpherePanel} from '../src/direction/AstroPrimarySkyOriginalPanels';
import {projectionChoices} from '../src/direction/pdProjectionChoices';
import {writePdSession} from '../src/direction/pdSettingsSession';

const mock=vi.hoisted(()=>({rpc:vi.fn(),snapshot:vi.fn()}));
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:mock.rpc}));
vi.mock('../src/ai/original/astro/primaryDirectPersist',()=>({savePrimaryDirectSnapshotFor:mock.snapshot}));
vi.mock('../src/direction/AstroOriginalPrimaryEvent3DSphere',()=>({AstroOriginalPrimaryEvent3DSphere:()=>null}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=>null}));
const params={date:'1990/01/01',time:'02:15:00',zone:'+08:00',lat:'30n00',lon:'120e00'};
const chart={params,result:{chart:{objects:[{id:'Sun',lon:15}]}}};
const rows={pd:[[8.5,'D_Saturn_90','N_Sun_0','M','1998-07-01 12:00:00']]};
beforeEach(()=>{cleanup();localStorage.clear();sessionStorage.clear();vi.clearAllMocks();
 mock.rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?rows:
  {frame:{},points:{},circles:{},rows:[]});});

describe('3.13 世俗制新位置圈',()=>{
 it('选择的经典／改进口径随参考端支持矩阵和世俗平行变化',()=>{
  const values=(parallel:boolean)=>projectionChoices({pdtype:1,pdFrame:'alcabitius',pdParallel:parallel})
   .filter(c=>['morinus','horizontal','koch'].some(p=>c.value.startsWith(p))).map(c=>[c.value,c.disabled]);
  expect(values(false)).toEqual([['morinus',false],['horizontal',false],['horizontal|classic',false],['koch',false]]);
  expect(values(true)).toEqual([['morinus',false],['morinus|classic',false],['horizontal',false],['horizontal|classic',false],['koch',false]]);
 });
 it('世俗制无效选项置灰，但已经选中的值仍可撤销',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  const type=screen.getByRole('combobox',{name:'主限方向'});
  const selector=screen.getByRole('combobox',{name:'主限弧算法'});
  chooseSelectElementValue(type,'1');
  chooseSelectElementValue(selector,'topocentric');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  let panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  const sig=within(panel).getByRole('checkbox',{name:'忽略应星黄纬'});
  expect(sig).not.toHaveAttribute('aria-disabled','true');fireEvent.click(sig);
  for(const label of ['下降 DSC','天底 IC']) fireEvent.click(within(panel).getByRole('checkbox',{name:label}));
  fireEvent.click(within(panel).getByRole('button',{name:'关闭'}));
  chooseSelectElementValue(selector,'horizontal');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  for(const label of ['下降 DSC','天底 IC']) {
   const input=within(panel).getByRole('checkbox',{name:label});
   expect(input).toBeChecked();expect(input).not.toHaveAttribute('aria-disabled','true');fireEvent.click(input);expect(input).toHaveAttribute('aria-disabled','true');
  }
  fireEvent.click(within(panel).getAllByText('全选')[0]);
  for(const label of ['下降 DSC','天底 IC']) expect(within(panel).getByRole('checkbox',{name:label})).not.toBeChecked();
  fireEvent.click(within(panel).getByRole('button',{name:'关闭'}));
  chooseSelectElementValue(selector,'morinus');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  const retained=within(panel).getByRole('checkbox',{name:'忽略应星黄纬'});
  expect(retained).toBeChecked();expect(retained).not.toHaveAttribute('aria-disabled','true');fireEvent.click(retained);
  expect(retained).not.toBeChecked();expect(retained).toHaveAttribute('aria-disabled','true');
  for(const label of ['下降 DSC','天底 IC']) expect(within(panel).getByRole('checkbox',{name:label})).toHaveAttribute('aria-disabled','true');
 });
 it('主限天球同样保留可撤销的旧值，并在全选时跳过无效应星',async()=>{
  writePdSession(chart.params,{pdtype:1,pdProjection:'morinus',pdSignificators:['Desc']});
  render(<PrimaryDirSpherePanel chart={chart}/>);
  fireEvent.click(await screen.findByRole('button',{name:/天球扩展/}));
  const desc=screen.getByRole('checkbox',{name:'下降 DSC'}),ic=screen.getByRole('checkbox',{name:'天底 IC'});
  expect(desc).toBeChecked();expect(desc).not.toHaveAttribute('aria-disabled','true');expect(ic).toHaveAttribute('aria-disabled','true');
  fireEvent.click(desc);expect(desc).toHaveAttribute('aria-disabled','true');
  fireEvent.click(screen.getByRole('button',{name:'应星扩展全选'}));
  expect(desc).not.toBeChecked();expect(ic).not.toBeChecked();
  expect(screen.getByRole('checkbox',{name:'精神点'})).toBeChecked();
 });
 it.each([
  ['morinus','Morinus（黄极圈）','improved'],
  ['horizontal','Horizontal（地平经圈）（经典）','classic'],
  ['koch','Koch（出生地）','improved'],
 ])('%s 的选项同步到年表、事件、天球与 AI',async(projection,label,geometry)=>{
  const view=render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  const type=screen.getByRole('combobox',{name:'主限方向'});
  chooseSelectElementValue(type,'1');
  const selector=screen.getByRole('combobox',{name:'主限弧算法'});
  fireEvent.click(selector);
  expect(screen.getByRole('option',{name:label})).not.toHaveAttribute('aria-disabled','true');
  chooseOpenValue(geometry==='classic'?projection+'|classic':projection);
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  for(const label of ['忽略应星黄纬','忽略迫星黄纬','真位置','传统逆向','急动']) {
   const input=within(panel).getByRole('checkbox',{name:label});
   if(projection==='morinus'&&label==='忽略应星黄纬'){expect(input).toHaveAttribute('aria-disabled','true');continue;}
   expect(input).not.toHaveAttribute('aria-disabled','true');fireEvent.click(input);
  }
  chooseSelectElementValue(within(panel).getByLabelText('相位侧'),'2');
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  const options={pdProjection:projection,pdtype:1,pdGeometry:geometry,pdIgnoreSigLat:projection==='morinus'?0:1,pdIgnorePromLat:1,
   pdTruePosition:1,pdTradConverse:0,pdAspectSide:2,pdRaptParallel:1};
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining(options)})));
  await waitFor(()=>expect(mock.snapshot).toHaveBeenCalledWith(expect.objectContaining({params:expect.objectContaining(options)})));
  fireEvent.click(screen.getByRole('button',{name:'查看第1条主限事件法盘'}));
  await waitFor(()=>{
   const event=JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null');
   expect(event.projection).toBe(projection);
   const {pdProjection:_,...eventOptions}=options;
   expect(event.pdOptions).toMatchObject(eventOptions);
  });
  view.unmount();render(<PrimaryDirSpherePanel chart={chart}/>);
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'pd_sky_geometry',params:expect.objectContaining(options)})));
 });
});
