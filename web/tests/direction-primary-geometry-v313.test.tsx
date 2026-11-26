import {chooseOpenValue,chooseSelectElementValue} from './helpers/select';
import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';
import {readOriginalPdSettings} from '../src/direction/pdOriginalSettings';
import {primaryEventPdOptions} from '../src/direction/primaryEventSelection';
import {buildPrimaryDirectSnapshotText} from '../src/ai/original/astro/primaryDirectSnapshot';
import {primarySourceText,primaryStarFilterOptions} from '../src/direction/pdOriginalTable';
import type {PdEventRow} from '../src/direction/primaryDirectionEngine';

const mock=vi.hoisted(()=>({rpc:vi.fn(),snapshot:vi.fn()}));
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:mock.rpc}));
vi.mock('../src/ai/original/astro/primaryDirectPersist',()=>({savePrimaryDirectSnapshotFor:mock.snapshot}));

const params={date:'1990/01/01',time:'02:15:00',zone:'+08:00',lat:'30n00',lon:'120e00',pdtype:1};
const chart={params,result:{chart:{objects:[{id:'Sun',lon:15}]}}};
const rows={pd:[[8.5,'N_Saturn_0','N_Sun_0','M','1998-07-01 12:00:00']]};
beforeEach(()=>{cleanup();localStorage.clear();sessionStorage.clear();vi.clearAllMocks();mock.rpc.mockResolvedValue(rows);});

describe('3.13 世俗投影几何口径',()=>{
 it('世界平行的反宿命点使用参考端名称',()=>{
  expect(primarySourceText('N_Antivertex_0')).toBe('反宿命点');
 });
 it('主限表及筛选菜单使用参考端的宿命点名称',()=>{
  expect(primarySourceText('N_Vertex_0')).toBe('宿命点');
  expect(primarySourceText('D_Vertex_90')).toBe('宿命点 的 □90 度右相位处');
  const items=primaryStarFilterOptions([{promittorId:'N_Vertex_0',significatorId:'N_Sun_0'} as PdEventRow]);
  expect(items).toContainEqual({value:'Vertex',label:'宿命点'});
 });
 it('字符串形式的平行开关也能在 AI 快照中标明经典口径',()=>{
  const text=buildPrimaryDirectSnapshotText({params:{pdtype:1,pdProjection:'ptolemy',pdFrame:'meridian',pdGeometry:'classic',pdParallel:'true'},
   predictives:{primaryDirection:rows.pd}});
  expect(text).toContain('弧算法（投影）：Ptolemy（半弧）（经典）');
 });
 it('桌面选择经典口径后，实际请求、同盘设置、事件和 AI 快照一致',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  const group=[...document.querySelectorAll('.pd-tool-group')].find(e=>e.querySelector('label')?.textContent?.trim()==='弧算法')!;
  const selector=screen.getByRole('combobox',{name:'主限弧算法'});
  fireEvent.click(selector);
  expect(screen.getByRole('option',{name:'Ptolemy（半弧）（经典）'})).toBeInTheDocument();
  chooseOpenValue('ptolemy|classic');
  expect(screen.getByRole('button',{name:'重新计算'})).toBeEnabled();
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdtype:1,pdProjection:'ptolemy',pdGeometry:'classic'})})));
  await waitFor(()=>expect(readOriginalPdSettings(chart,{})).toMatchObject({pdGeometry:'classic'}));
  await waitFor(()=>expect(mock.snapshot).toHaveBeenCalledWith(expect.objectContaining({params:expect.objectContaining({pdGeometry:'classic'})})));
  expect(primaryEventPdOptions({pdGeometry:'classic'})).toEqual({pdGeometry:'classic'});
  const text=buildPrimaryDirectSnapshotText({params:{pdtype:1,pdProjection:'ptolemy',pdFrame:'alcabitius',pdGeometry:'classic'},
   predictives:{primaryDirection:rows.pd}});
  expect(text).toContain('弧算法（投影）：Ptolemy（半弧）（经典）');
 });
 it('手机抽屉可以选择并应用经典口径',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  fireEvent.click(within(document.querySelector('.mobile-pd-compact-ribbon') as HTMLElement).getByRole('button',{name:/参数/}));
  const drawer=within(screen.getByRole('dialog',{name:'主限法运算参数配置'}));
  const group=[...document.querySelectorAll('.drawer-item')].find(e=>e.querySelector('label')?.textContent?.trim()==='弧算法')!;
  chooseSelectElementValue(drawer.getByRole('combobox',{name:'手机主限弧算法'}),'ptolemy|classic');
  expect(within(document.querySelector('.mobile-pd-compact-ribbon') as HTMLElement)
   .getByText(/Ptolemy（半弧）（经典）/)).toBeInTheDocument();
  fireEvent.click(drawer.getByRole('button',{name:'确定并计算'}));
  await waitFor(()=>expect(mock.rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdtype:1,pdGeometry:'classic'})})));
 });
});
