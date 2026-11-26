import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroExtraReturnsOriginalPanel} from '../src/direction/AstroExtraReturnsOriginalPanel';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot} from '../src/ai/techniqueSnapshots';
import {chooseOpenValue,chooseSelectValue,openSelect} from './helpers/select';

const mock=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:()=>false,invokeUniversalBackendRpc:mock.invoke,calculateChartNative:vi.fn(),
}));
const chart={params:{birth:'1990-01-01 12:00:00',date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{objects:[{id:'Sun',lon:280},{id:'Moon',lon:90}]}}};
const makeResult=(body:string)=>({body,natalLon:52.123,returns:[
 {which:1,date:'2020-03-04',time:'08:12:00',jd:2450000,passes:[
  {pass:1,date:'2020-03-04',time:'08:12:00',retrograde:false,jd:2450000},
  {pass:2,date:'2020-07-11',time:'19:40:00',retrograde:true,jd:2450120},
  {pass:3,date:'2020-11-28',time:'02:05:00',retrograde:false,jd:2450240},
 ]},
 {which:2,date:'2049-06-10',time:'10:22:00',jd:2460000,passes:[{pass:1,date:'2049-06-10',time:'10:22:00',retrograde:false,jd:2460000}]},
]});
beforeEach(()=>{
 localStorage.clear();__resetTechniqueSnapshots();mock.invoke.mockReset();
 mock.invoke.mockImplementation(async(_cmd,args)=>makeResult(args.params.body));
});
afterEach(()=>{vi.restoreAllMocks();__resetTechniqueSnapshots()});
describe('多重回归参考页面',()=>{
 it('默认土返和五回，显示返照时刻和逆行三过',async()=>{
  render(<AstroExtraReturnsOriginalPanel chart={chart}/>);
  expect(screen.getByRole('combobox',{name:'多重回归星体'})).toHaveAttribute('data-value','Saturn');
  expect(screen.getByRole('combobox',{name:'多重回归返回次数'})).toHaveAttribute('data-value','5');
  openSelect('多重回归星体');
  expect(screen.getAllByRole('option').map(o=>o.getAttribute('data-value'))).toEqual(['Saturn','Jupiter','Node','Sun','Moon','Mercury','Venus','Mars','Uranus','Neptune','Pluto']);
  chooseOpenValue('Saturn');
  expect(await screen.findByText(/本命黄经 52\.12°/)).toBeTruthy();
  const rows=screen.getByLabelText('多重回归结果');
  expect(within(rows).getByText('（共 3 过 · 首过）')).toBeTruthy();
  expect(within(rows).getByText('第 2 过（逆）')).toBeTruthy();
  expect(within(rows).getAllByText('2020-03-04')).toHaveLength(2);
  expect(within(rows).getByText('2049-06-10')).toBeTruthy();
  await waitFor(()=>expect(mock.invoke).toHaveBeenCalledTimes(3));
  expect(mock.invoke.mock.calls.every(([,p])=>p.method==='planetreturn'&&p.params.count===5)).toBe(true);
 });
 it('快照采用实算盘的度分坐标，刷新事件保留原始正文的末尾换行',async()=>{
  const withComputedParams={...chart,
   params:{...chart.params,lat:30.25,lon:120.16666666666667},
   result:{...chart.result,params:{...chart.params,lat:'30n15',lon:'120e10'}}};
  render(<AstroExtraReturnsOriginalPanel chart={withComputedParams}/>);
  await waitFor(()=>expect(loadTechniqueSnapshot('extrareturns')?.content).toContain('月交返照'));
  expect(loadTechniqueSnapshot('extrareturns')?.content).toContain('经纬度：120e10 30n15');
  const detail:{module:string;snapshotText?:string}={module:'extrareturns'};
  act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
  await waitFor(()=>expect(detail.snapshotText).toContain('月交返照'));
  expect(detail.snapshotText).toBe(`${loadTechniqueSnapshot('extrareturns')?.content}\n`);
 });
 it('切换星体后显示对应真实结果，并即时刷新五回的三体 AI 快照',async()=>{
  mock.invoke.mockImplementation(async(_cmd,args)=>({...makeResult(args.params.body),natalLon:args.params.body==='Node'?25.456:52.123}));
  render(<AstroExtraReturnsOriginalPanel chart={chart}/>);
  await waitFor(()=>expect(loadTechniqueSnapshot('extrareturns')?.content).toContain('月交返照'));
  chooseSelectValue('多重回归星体','Node');
  expect(await screen.findByText(/本命黄经 25\.46°/)).toBeTruthy();
  const detail:{module:string;snapshotText?:string}={module:'extrareturns'};
  act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
  await waitFor(()=>expect(detail.snapshotText?.trim()).toBe(loadTechniqueSnapshot('extrareturns')?.content));
  expect(detail.snapshotText).toContain('第1回 2020-03-04/2020-07-11(逆)/2020-11-28');
 });
 it('刷新 AI 快照重新计算三体，失败的星体不沿用旧值',async()=>{
  let refresh=false;
  mock.invoke.mockImplementation(async(_cmd,args)=>{
   if(refresh&&args.params.body==='Jupiter') throw new Error('temporary failure');
   const result=makeResult(args.params.body);
   if(refresh) result.returns[0].passes[0].date='2033-01-02';
   return result;
  });
  render(<AstroExtraReturnsOriginalPanel chart={chart}/>);
  await waitFor(()=>expect(loadTechniqueSnapshot('extrareturns')?.content).toContain('月交返照'));
  refresh=true;
  const detail:{module:string;snapshotText?:string}={module:'extrareturns'};
  act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
  await waitFor(()=>expect(detail.snapshotText).toContain('2033-01-02'));
  expect(detail.snapshotText).toContain('土星返照');
  expect(detail.snapshotText).toContain('月交返照');
  expect(detail.snapshotText).not.toContain('木星返照');
  expect(detail.snapshotText?.trim()).toBe(loadTechniqueSnapshot('extrareturns')?.content);
 });
 it('换盘时丢弃旧盘仍在刷新的 AI 快照',async()=>{
  let refresh=false;
  let resolveOld!:(value:any)=>void;
  mock.invoke.mockImplementation((_cmd,args)=>{
   if(refresh&&args.params.date==='1990/01/01'&&args.params.body==='Saturn')
    return new Promise(resolve=>{resolveOld=resolve});
   return Promise.resolve({...makeResult(args.params.body),natalLon:args.params.date==='2000/01/01'?99.5:52.123});
  });
  const {rerender}=render(<AstroExtraReturnsOriginalPanel chart={chart}/>);
  await waitFor(()=>expect(loadTechniqueSnapshot('extrareturns')?.content).toContain('月交返照'));
  refresh=true;
  const detail:{module:string;snapshotText?:string}={module:'extrareturns'};
  act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
  await waitFor(()=>expect(mock.invoke).toHaveBeenCalledTimes(4));
  const next={...chart,params:{...chart.params,birth:'2000-01-01 12:00:00',date:'2000/01/01'}};
  rerender(<AstroExtraReturnsOriginalPanel chart={next}/>);
  await waitFor(()=>expect(loadTechniqueSnapshot('extrareturns')?.content).toContain('本命黄经 99.5°'));
  await act(async()=>{resolveOld(makeResult('Saturn'));await Promise.resolve()});
  expect(detail.snapshotText).toBeUndefined();
  expect(loadTechniqueSnapshot('extrareturns')?.content).toContain('本命黄经 99.5°');
 });
 it('切换星体时重新请求该星体并显示最新结果',async()=>{
  let refreshed=false;
  mock.invoke.mockImplementation(async(_cmd,args)=>{
   const result=makeResult(args.params.body);
   if(refreshed&&args.params.body==='Jupiter') result.returns[0].date='2032-05-06';
   return result;
  });
  render(<AstroExtraReturnsOriginalPanel chart={chart}/>);
  await waitFor(()=>expect(loadTechniqueSnapshot('extrareturns')?.content).toContain('月交返照'));
  refreshed=true;
  chooseSelectValue('多重回归星体','Jupiter');
  expect(await screen.findByText(/2032-05-06/)).toBeTruthy();
  await waitFor(()=>expect(mock.invoke).toHaveBeenCalledTimes(4));
  expect(mock.invoke.mock.calls[3][1].params.body).toBe('Jupiter');
 });
 it('当前星体请求失败后可以重试',async()=>{
  let failSaturn=true;
  mock.invoke.mockImplementation(async(_cmd,args)=>{
   if(failSaturn&&args.params.body==='Saturn') throw new Error('network unavailable');
   return makeResult(args.params.body);
  });
  render(<AstroExtraReturnsOriginalPanel chart={chart}/>);
  const retry=await screen.findByRole('button',{name:'重试'});
  expect(screen.queryByLabelText('多重回归结果')).toBeNull();
  failSaturn=false;
  fireEvent.click(retry);
  expect(await screen.findByText(/本命黄经 52\.12°/)).toBeTruthy();
 });
 it('切换星体后旧请求迟到不能覆盖新结果或快照',async()=>{
  let resolveSaturn!:(value:any)=>void;
  let first=true;
  mock.invoke.mockImplementation((_cmd,args)=>{
   if(first&&args.params.body==='Saturn'){
    first=false;
    return new Promise(resolve=>{resolveSaturn=resolve});
   }
   return Promise.resolve({...makeResult(args.params.body),natalLon:99.5});
  });
  render(<AstroExtraReturnsOriginalPanel chart={chart}/>);
  await waitFor(()=>expect(mock.invoke).toHaveBeenCalledTimes(1));
  chooseSelectValue('多重回归星体','Jupiter');
  expect(await screen.findByText(/本命黄经 99\.50°/)).toBeTruthy();
  await act(async()=>{resolveSaturn(makeResult('Saturn'));await Promise.resolve()});
  expect(screen.queryByText(/本命黄经 52\.12°/)).toBeNull();
  await waitFor(()=>expect(loadTechniqueSnapshot('extrareturns')?.content).toContain('本命黄经 99.5°'));
 });
 it('换盘时不展示旧结果，旧请求迟到也不能覆盖新盘',async()=>{
  let resolveOld!:(x:any)=>void;
  mock.invoke.mockImplementation((_cmd,args)=>args.params.date==='1990/01/01'?
   new Promise(resolve=>{resolveOld=resolve}):Promise.resolve({...makeResult(args.params.body),natalLon:99.5}));
  const {rerender}=render(<AstroExtraReturnsOriginalPanel chart={chart}/>);
  await waitFor(()=>expect(mock.invoke).toHaveBeenCalled());
  const next={...chart,params:{...chart.params,birth:'2000-01-01 12:00:00',date:'2000/01/01'}};
  rerender(<AstroExtraReturnsOriginalPanel chart={next}/>);
  expect(await screen.findByText(/本命黄经 99\.50°/)).toBeTruthy();
  await act(async()=>{resolveOld(makeResult('Saturn'));await Promise.resolve()});
  expect(screen.queryByText(/本命黄经 52\.12°/)).toBeNull();
 });
});
