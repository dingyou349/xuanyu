import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroReturnTimelineOriginalPanel} from '../src/direction/AstroReturnTimelineOriginalPanel';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'}};
function response(year:number,count:number){
 return {rows:Array.from({length:count},(_,i)=>{
  const y=year+i;
  return {year:y,solarReturn:{datetime:`${y}-01-01 10:00:00`},lunarReturn:{datetime:`${y}-01-15 10:00:00`},
   solarAsc:{id:'Asc',lon:7.23},lunarAsc:{id:'Asc',lon:52.83}};
 })};
}
beforeEach(()=>{rpc.mockReset().mockImplementation(async(_endpoint,args)=>response(args.params.startYear,args.params.count));});

describe('回归轴 3.13.2 交互',()=>{
 it('头卡包含范围、说明与两个字段，修改即重算，不需要生成按钮',async()=>{
  render(<AstroReturnTimelineOriginalPanel chart={chart}/>);
  const heading=screen.getByRole('heading',{name:/回归轴/});
  const header=heading.closest('header')!;
  expect(within(header).getByText(/逐年列出太阳返照/)).toBeTruthy();
  expect(within(header).getByLabelText('回归轴起始年')).toBeTruthy();
  expect(within(header).getByLabelText('回归轴年数')).toBeTruthy();
  expect(screen.queryByRole('button',{name:'生成时间轴'})).toBeNull();
  await screen.findByRole('table',{name:'太阳月亮返照时间轴'});
  fireEvent.change(screen.getByLabelText('回归轴年数'),{target:{value:'2'}});
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({count:2})})));
  await waitFor(()=>expect(screen.getByRole('table',{name:'太阳月亮返照时间轴'}).querySelectorAll('tbody tr')).toHaveLength(2));
 });

 it('同盘更新保留旧表并标明状态，失败后可重试',async()=>{
  render(<AstroReturnTimelineOriginalPanel chart={chart}/>);
  const table=await screen.findByRole('table',{name:'太阳月亮返照时间轴'});
  expect(table.querySelectorAll('tbody tr')).toHaveLength(12);
  let reject!:(error:Error)=>void;
  rpc.mockImplementationOnce(()=>new Promise((_resolve,fail)=>{reject=fail;}));
  fireEvent.change(screen.getByLabelText('回归轴年数'),{target:{value:'2'}});
  await waitFor(()=>expect(reject).toBeTypeOf('function'));
  expect(screen.getByText(/更新中.*上次结果/)).toBeTruthy();
  expect(table.querySelectorAll('tbody tr')).toHaveLength(12);
  await act(async()=>{reject(Error('计算失败'));await Promise.resolve();});
  expect(await screen.findByRole('alert')).toHaveTextContent('计算失败');
  expect(screen.getByText(/更新失败.*上次结果/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'重试计算'}));
  await waitFor(()=>expect(screen.getByRole('table',{name:'太阳月亮返照时间轴'}).querySelectorAll('tbody tr')).toHaveLength(2));
  expect(screen.queryByText(/更新失败.*上次结果/)).toBeNull();
 });

 it('清空与未完成的年份输入不请求零年，恢复有效输入后重新计算',async()=>{
  render(<AstroReturnTimelineOriginalPanel chart={chart}/>);
  await screen.findByRole('table',{name:'太阳月亮返照时间轴'});
  const input=screen.getByLabelText('回归轴起始年') as HTMLInputElement;
  const calls=rpc.mock.calls.length;
  fireEvent.change(input,{target:{value:''}});
  expect(input.value).toBe('');
  expect(screen.getByText(/区间无效.*上次结果/)).toBeTruthy();
  expect(rpc).toHaveBeenCalledTimes(calls);
  fireEvent.change(input,{target:{value:'2024'}});
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({startYear:2024})})));
  expect(await screen.findByText('2024-01-01 10:00:00')).toBeTruthy();
 });
});
