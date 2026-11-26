import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:rpc}));
const chart=(date='1990/01/01')=>({params:{date,time:'12:00:00',zone:'+08:00',lat:'30N00',lon:'120E00'},
 result:{chart:{objects:[{id:'Sun',lon:15}]}}});
const events={pd:[[8.5,'D_Saturn_60','N_Sun_0','Z','1998-07-01 12:00:00']]};
const points={
 D_Saturn_60:{lon:123.5,lat:-1.25,ra:121.75,decl:19.5,raZ:122.25,declZ:20},
 N_Sun_0:{lon:270.25,lat:0,ra:271.5,decl:-23.5,raZ:271.5,declZ:-23.5},
};
function deferred<T>(){let resolve!:(value:T)=>void;const promise=new Promise<T>(r=>{resolve=r;});return {promise,resolve};}
beforeEach(()=>{localStorage.clear();rpc.mockReset();});
afterEach(()=>{cleanup();vi.useRealTimers();});
async function firstCell(){
 const table=screen.getByRole('region',{name:'主限推运数据表格'});
 await waitFor(()=>expect(within(table).getByText('1998-07-01 12:00:00')).toBeTruthy());
 return table.querySelector('.promittor-cell-hoverable') as HTMLElement;
}
describe('主限表格的真实坐标透镜',()=>{
 it('悬停 350 毫秒后按当前本命与主限设置取天球点表，显示两点和投影坐标',async()=>{
  const sky=deferred<unknown>();
  rpc.mockImplementation((_endpoint,payload)=>payload.method==='primary_direction'?Promise.resolve(events):sky.promise);
  render(<AstroPrimaryDirectionTable chart={chart()}/>);
  const cell=await firstCell();
  expect(rpc.mock.calls.filter(([,p])=>p.method==='pd_sky_geometry')).toHaveLength(0);
  fireEvent.mouseEnter(cell);
  expect(screen.queryByRole('tooltip')).toBeNull();
  await waitFor(()=>expect(screen.getByRole('tooltip').textContent).toContain('坐标载入中'),{timeout:1500});
  const call=rpc.mock.calls.find(([,p])=>p.method==='pd_sky_geometry');
  expect(call?.[1].params).toMatchObject({date:'1990/01/01',lat:'30N00',lon:'120E00',pdProjection:'ptolemy'});
  sky.resolve({points});
  await waitFor(()=>expect(screen.getByRole('tooltip').textContent).toContain('λ=123°30′ β=-1°15′ · α=121°45′ δ=19°30′ · 投影α=122°15′ δ=20°00′'));
  expect(screen.getByRole('tooltip').textContent).toContain('λ=270°15′ β=0°00′');
  fireEvent.mouseLeave(cell);
  expect(screen.queryByRole('tooltip')).toBeNull();
  fireEvent.mouseEnter(cell);
  await waitFor(()=>expect(screen.getByRole('tooltip').textContent).toContain('λ=123°30′'));
  expect(rpc.mock.calls.filter(([,p])=>p.method==='pd_sky_geometry')).toHaveLength(1);
 });
 it('切换出生盘后丢弃旧请求的迟到结果，并为新盘重新取数',async()=>{
  const oldSky=deferred<unknown>(),newSky=deferred<unknown>();
  rpc.mockImplementation((_endpoint,payload)=>payload.method==='primary_direction'?Promise.resolve(events):
   payload.params.date==='1990/01/01'?oldSky.promise:newSky.promise);
  const view=render(<AstroPrimaryDirectionTable chart={chart()}/>);
  fireEvent.mouseEnter(await firstCell());
  await waitFor(()=>expect(rpc.mock.calls.some(([,p])=>p.method==='pd_sky_geometry')).toBe(true));
  view.rerender(<AstroPrimaryDirectionTable chart={chart('1991/01/01')}/>);
  fireEvent.mouseEnter(await firstCell());
  await waitFor(()=>expect(rpc.mock.calls.filter(([,p])=>p.method==='pd_sky_geometry')).toHaveLength(2));
  oldSky.resolve({points});
  await waitFor(()=>expect(screen.getByRole('tooltip').textContent).toContain('坐标载入中'));
  newSky.resolve({points:{...points,D_Saturn_60:{...points.D_Saturn_60,lon:42}}});
  await waitFor(()=>expect(screen.getByRole('tooltip').textContent).toContain('λ=42°00′'));
  expect(screen.getByRole('tooltip').textContent).not.toContain('λ=123°30′');
 });
 it('点表缺少某个 id 时明确显示，不伪造坐标',async()=>{
  rpc.mockImplementation((_endpoint,payload)=>payload.method==='primary_direction'?Promise.resolve(events):Promise.resolve({points:{}}));
  render(<AstroPrimaryDirectionTable chart={chart()}/>);
  fireEvent.mouseEnter(await firstCell());
  await waitFor(()=>expect(screen.getByRole('tooltip').textContent).toContain('引擎点表无此 id'));
  expect(screen.getByRole('tooltip').textContent).not.toContain('λ=');
 });
 it('请求失败时显示原因，重新悬停可以重试',async()=>{
  let calls=0;
  rpc.mockImplementation((_endpoint,payload)=>payload.method==='primary_direction'?Promise.resolve(events):
   ++calls===1?Promise.reject(Error('服务暂不可用')):Promise.resolve({points}));
  render(<AstroPrimaryDirectionTable chart={chart()}/>);
  const cell=await firstCell();fireEvent.mouseEnter(cell);
  await waitFor(()=>expect(screen.getByRole('tooltip').textContent).toContain('坐标加载失败：服务暂不可用'));
  fireEvent.mouseLeave(cell);fireEvent.mouseEnter(cell);
  await waitFor(()=>expect(screen.getByRole('tooltip').textContent).toContain('λ=123°30′'));
  expect(calls).toBe(2);
 });
});
