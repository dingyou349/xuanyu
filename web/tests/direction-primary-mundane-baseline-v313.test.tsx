import {chooseOpenValue,chooseSelectElementValue} from './helpers/select';
import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';
import {PrimaryDirSpherePanel} from '../src/direction/AstroPrimarySkyOriginalPanels';
import {supportsPdPointOptions} from '../src/direction/pdPointOptions';
import {supportsPdAspectSide} from '../src/direction/pdAspectSide';
import {supportsPdTradConverse} from '../src/direction/pdTradConverse';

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

describe('3.13 世俗制世界经度基线',()=>{
 it.each(['release','bounds'])('%s 框架仍可按原版编辑并保存取点与方向选项',async framework=>{
  render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  chooseSelectElementValue(screen.getByLabelText('主限计算框架'),framework);
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  const side=within(panel).getByLabelText('相位侧');
  expect(side).toBeEnabled();chooseSelectElementValue(side,'1');
  const latitude=within(panel).getByLabelText('相位点黄纬');
  expect(latitude).toBeEnabled();chooseSelectElementValue(latitude,'2');
  for(const name of ['传统逆向','忽略应星黄纬','忽略迫星黄纬','月亮视差','真位置']){
   const input=within(panel).getByRole('checkbox',{name});expect(input).not.toHaveAttribute('aria-disabled','true');fireEvent.click(input);
  }
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  const options={pdFramework:framework,pdAspectSide:1,pdTradConverse:0,pdPromAspectLat:2,
   pdIgnoreSigLat:1,pdIgnorePromLat:1,pdLunarParallax:1,pdTruePosition:1};
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining(options)})));
  await waitFor(()=>expect(mock.snapshot).toHaveBeenCalledWith(expect.objectContaining({params:expect.objectContaining(options)})));
  fireEvent.click(screen.getByRole('button',{name:'查看第1条主限事件法盘'}));
  await waitFor(()=>expect(JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null')?.pdOptions)
   .toMatchObject(options));
  chooseSelectElementValue(screen.getByLabelText('主限计算框架'),'aspect');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  expect(within(screen.getByRole('dialog',{name:'主限应星与迫星扩展'})).getByLabelText('相位侧')).toHaveAttribute('data-value','1');
  expect(within(screen.getByRole('dialog',{name:'主限应星与迫星扩展'})).getByRole('checkbox',{name:'真位置'})).toBeChecked();
 });
 it('Horosa 原方法按已计算的算法显示赤经和原版度分，未应用的切换不改旧表',async()=>{
  mock.rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?
   {pd:[[-0.5411,'D_Saturn_90','N_Sun_0','M','1990-07-17 13:06:30'],
        [12.9999,'S_Moon_60','N_Sun_0','M','2003-01-01 12:00:00']]}:
   {frame:{},points:{},circles:{},rows:[]});
  render(<AstroPrimaryDirectionTable chart={{...chart,params:{...params,pdtype:1,pdProjection:'horosa_legacy'}}}/>);
  await screen.findByRole('button',{name:'已同步'});
  const table=screen.getByRole('region',{name:'主限推运数据表格'});
  expect(within(table).getByText('赤经')).toBeInTheDocument();
  expect(within(table).getByText('0度32分')).toBeInTheDocument();
  expect(within(table).getByText('13度0分')).toBeInTheDocument();
  const selector=screen.getByRole('combobox',{name:'主限弧算法'});
  chooseSelectElementValue(selector,'ra_direct');
  expect(within(table).getByText('赤经')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  await screen.findByRole('button',{name:'已同步'});
  expect(within(table).getByText('Arc')).toBeInTheDocument();
  expect(within(table).getByText('-0度32分')).toBeInTheDocument();
 });
 it.each(['placidus','regiomontanus','campanus','topocentric','morinus','koch','wholesign'])
  ('Ptolemy + %s 定局支持已验证的方向及取点选项',frame=>{
   for(const supports of [supportsPdPointOptions,supportsPdAspectSide,supportsPdTradConverse])
    expect(supports(1,'aspect','ptolemy',frame)).toBe(true);
  });
 it.each(['zodiacal','ra_direct'])('%s 黄道向运保留原版禁用状态和先前设置',async projection=>{
  mock.rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?
   {pd:[[8.5,'D_Saturn_90','N_Sun_0','Z','1998-07-01 12:00:00']]}:
   {frame:{},points:{},circles:{},rows:[]});
  const view=render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  const selector=screen.getByRole('combobox',{name:'主限弧算法'});
  chooseSelectElementValue(selector,projection);
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  let panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  for(const name of ['忽略应星黄纬','忽略迫星黄纬'])expect(within(panel).getByRole('checkbox',{name})).toHaveAttribute('aria-disabled','true');
  expect(within(panel).getByLabelText('相位点黄纬')).toBeDisabled();
  for(const name of ['月亮视差','真位置','传统逆向'])expect(within(panel).getByRole('checkbox',{name})).toBeEnabled();
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  chooseSelectElementValue(selector,'ptolemy');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  const latitude=within(panel).getByLabelText('相位点黄纬');chooseSelectElementValue(latitude,'3');
  for(const name of ['忽略应星黄纬','忽略迫星黄纬','月亮视差','真位置','传统逆向']){
   const input=within(panel).getByRole('checkbox',{name});expect(input).not.toHaveAttribute('aria-disabled','true');fireEvent.click(input);
  }
  const side=within(panel).getByLabelText('相位侧');expect(side).toBeEnabled();chooseSelectElementValue(side,'2');
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  chooseSelectElementValue(selector,projection);
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  for(const name of ['忽略应星黄纬','忽略迫星黄纬'])expect(within(panel).getByRole('checkbox',{name})).toBeChecked();
  expect(within(panel).getByLabelText('相位点黄纬')).toHaveAttribute('data-value','3');
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  const options={pdProjection:projection,pdtype:0,pdIgnoreSigLat:1,pdIgnorePromLat:1,pdLunarParallax:1,
   pdTruePosition:1,pdTradConverse:0,pdAspectSide:2,pdPromAspectLat:3};
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining(options)})));
  await waitFor(()=>expect(mock.snapshot).toHaveBeenCalledWith(expect.objectContaining({params:expect.objectContaining(options)})));
  fireEvent.click(screen.getByRole('button',{name:'查看第1条主限事件法盘'}));
  await waitFor(()=>{
   const event=JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null');
   const {pdProjection:_,...eventOptions}=options;
   expect(event.projection).toBe(projection);expect(event.pdOptions).toMatchObject(eventOptions);
  });
  view.unmount();render(<PrimaryDirSpherePanel chart={chart}/>);
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'pd_sky_geometry',params:expect.objectContaining(options)})));
 });
 it('Horosa 原方法允许选择相位侧，并保留之前的取点设置',async()=>{
  mock.rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?
   {pd:[[8.5,'D_Saturn_90','N_Sun_0','Z','1998-07-01 12:00:00']]}:
   {frame:{},points:{},circles:{},rows:[]});
  const view=render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  const selector=screen.getByRole('combobox',{name:'主限弧算法'});
  chooseSelectElementValue(selector,'horosa_legacy');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  let panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  const side=within(panel).getByLabelText('相位侧');expect(side).toBeEnabled();chooseSelectElementValue(side,'1');
  for(const name of ['传统逆向','忽略应星黄纬','忽略迫星黄纬','月亮视差','真位置'])
   expect(within(panel).getByRole('checkbox',{name})).toHaveAttribute('aria-disabled','true');
  expect(within(panel).getByLabelText('相位点黄纬')).toBeDisabled();
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdProjection:'horosa_legacy',pdAspectSide:1})})));
  chooseSelectElementValue(selector,'ptolemy');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  chooseSelectElementValue(within(panel).getByLabelText('相位点黄纬'),'2');
  for(const name of ['传统逆向','忽略应星黄纬','忽略迫星黄纬','月亮视差','真位置'])
   fireEvent.click(within(panel).getByRole('checkbox',{name}));
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  chooseSelectElementValue(selector,'horosa_legacy');
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  expect(within(panel).getByLabelText('相位侧')).toHaveAttribute('data-value','1');
  expect(within(panel).getByRole('checkbox',{name:'传统逆向'})).not.toBeChecked();
  for(const name of ['忽略应星黄纬','忽略迫星黄纬','月亮视差','真位置'])
   expect(within(panel).getByRole('checkbox',{name})).toBeChecked();
  expect(within(panel).getByLabelText('相位点黄纬')).toHaveAttribute('data-value','2');
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  const options={pdProjection:'horosa_legacy',pdtype:0,pdAspectSide:1,pdTradConverse:0,pdPromAspectLat:2,
   pdIgnoreSigLat:1,pdIgnorePromLat:1,pdLunarParallax:1,pdTruePosition:1};
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining(options)})));
  fireEvent.click(screen.getByRole('button',{name:'查看第1条主限事件法盘'}));
  const event=JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null');
  expect(event.projection).toBe('horosa_legacy');
  const {pdProjection:_,...eventOptions}=options;expect(event.pdOptions).toMatchObject(eventOptions);
  view.unmount();render(<PrimaryDirSpherePanel chart={chart}/>);
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'pd_sky_geometry',params:expect.objectContaining(options)})));
 });
 it.each([
  ['zodiacal','纯黄道（斜升差）'],['ra_direct','赤经直推'],['in_zodiaco_lon','Along Ecliptic'],
  ['in_zodiaco_abs','Edmund Jones'],['placidus_under_pole','Placidus under-pole（极下法）'],['horosa_legacy','Horosa原方法'],
 ])('%s 的选项贯通表格、事件、天球与 AI',async(projection,label)=>{
  const view=render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  const type=screen.getByRole('combobox',{name:'主限方向'});
  chooseSelectElementValue(type,'1');
  const selector=screen.getByRole('combobox',{name:'主限弧算法'});
  fireEvent.click(selector);
  expect(screen.getByRole('option',{name:label})).not.toBeDisabled();
  chooseOpenValue(projection);
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  const panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  for(const name of ['忽略应星黄纬','忽略迫星黄纬','月亮视差','真位置','传统逆向']) {
   const input=within(panel).getByRole('checkbox',{name});expect(input).not.toHaveAttribute('aria-disabled','true');fireEvent.click(input);
  }
  const side=within(panel).getByLabelText('相位侧');expect(side).toBeEnabled();
  chooseSelectElementValue(side,'2');
  fireEvent.click(within(panel).getByRole('button',{name:'应用并重新计算'}));
  const options={pdProjection:projection,pdtype:1,pdIgnoreSigLat:1,pdIgnorePromLat:1,
   pdLunarParallax:1,pdTruePosition:1,pdTradConverse:0,pdAspectSide:2};
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining(options)})));
  await waitFor(()=>expect(mock.snapshot).toHaveBeenCalledWith(expect.objectContaining({params:expect.objectContaining(options)})));
  fireEvent.click(screen.getByRole('button',{name:'查看第1条主限事件法盘'}));
  await waitFor(()=>{
   const event=JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null');
   expect(event.projection).toBe(projection);
   const {pdProjection:_,...eventOptions}=options;expect(event.pdOptions).toMatchObject(eventOptions);
  });
  view.unmount();render(<PrimaryDirSpherePanel chart={chart}/>);
  await waitFor(()=>expect(mock.rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'pd_sky_geometry',params:expect.objectContaining(options)})));
 });
});
