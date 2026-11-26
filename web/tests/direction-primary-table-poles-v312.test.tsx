import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:rpc}));
const chart=(date='1990/01/01')=>({params:{date,time:'12:00:00',zone:'+08:00',lat:'30N00',lon:'120E00'},
 result:{chart:{objects:[{id:'Sun',lon:15}]}}});
const events={pd:[[8.5,'N_Saturn_0','N_Sun_0','Z','1998-07-01 12:00:00'],
 [9.5,'N_Sun_0','N_Asc_0','Z','1999-07-01 12:00:00'],
 [10,'N_Sun_0','N_Vertex_0','Z','2000-07-01 12:00:00']]};
function deferred<T>(){let resolve!:(value:T)=>void;const promise=new Promise<T>(r=>{resolve=r;});return {promise,resolve};}
beforeEach(()=>{localStorage.clear();rpc.mockReset();});
afterEach(cleanup);
async function table(){
 const region=screen.getByRole('region',{name:'主限推运数据表格'});
 await waitFor(()=>expect(within(region).getByText('1998-07-01 12:00:00')).toBeTruthy());
 return region;
}
function showPole(){
 fireEvent.click(screen.getByRole('button',{name:'列'}));
 const modal=screen.getByText('显示列').closest('.pd-modal-dialog') as HTMLElement;
 fireEvent.click(within(modal).getByRole('checkbox',{name:'极点 Pole'}));
 fireEvent.click(within(modal).getByRole('button',{name:'✕'}));
}
describe('主限应星极点列',()=>{
 it('仅在开列后请求真实极点，按应星关联并保留原版两位显示',async()=>{
  const answer=deferred<unknown>();
  rpc.mockImplementation((_e,p)=>p.method==='primary_direction'?Promise.resolve(events):answer.promise);
  render(<AstroPrimaryDirectionTable chart={chart()}/>);
  const region=await table();
  expect(rpc.mock.calls.filter(([,p])=>p.method==='pd_poles')).toHaveLength(0);
  showPole();
  await waitFor(()=>expect(rpc.mock.calls.filter(([,p])=>p.method==='pd_poles')).toHaveLength(1));
  const req=rpc.mock.calls.find(([,p])=>p.method==='pd_poles')?.[1].params;
  expect(req).toMatchObject({date:'1990/01/01',lat:'30N00',lon:'120E00',pdProjection:'ptolemy',pdtype:0});
  expect(within(region).getAllByText('—').length).toBeGreaterThan(0);
  answer.resolve({projection:'ptolemy',poles:{Sun:-12.3456,Asc:30}});
  await waitFor(()=>expect(within(region).getByText('-12.35°')).toBeTruthy());
  expect(within(region).getByText('30.00°')).toBeTruthy();
  // Vertex is an actual visible 3.13 significator but is not returned by
  // getPdPoles, so it exercises the missing-metadata fallback honestly.
  const vertex=within(region).getByText('2000-07-01 12:00:00').closest('tr')!;
  expect(vertex.lastElementChild?.textContent).toBe('—');
 });
 it('切换出生盘后旧极点迟到不覆盖新盘',async()=>{
  const old=deferred<unknown>(),next=deferred<unknown>();
  rpc.mockImplementation((_e,p)=>p.method==='primary_direction'?Promise.resolve(events):
   p.params.date==='1990/01/01'?old.promise:next.promise);
  const view=render(<AstroPrimaryDirectionTable chart={chart()}/>);
  await table();showPole();
  await waitFor(()=>expect(rpc.mock.calls.filter(([,p])=>p.method==='pd_poles')).toHaveLength(1));
  view.rerender(<AstroPrimaryDirectionTable chart={chart('1991/01/01')}/>);
  const region=await table();
  await waitFor(()=>expect(rpc.mock.calls.filter(([,p])=>p.method==='pd_poles')).toHaveLength(2));
  old.resolve({poles:{Sun:11}});next.resolve({poles:{Sun:22}});
  await waitFor(()=>expect(within(region).getByText('22.00°')).toBeTruthy());
  expect(within(region).queryByText('11.00°')).toBeNull();
 });
});
