import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroExtraReturnsOriginalPanel} from '../src/direction/AstroExtraReturnsOriginalPanel';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import {chooseOpenValue,chooseSelectValue,openSelect} from './helpers/select';

const mock=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:()=>false,invokeUniversalBackendRpc:mock.invoke,calculateChartNative:vi.fn(),
}));
const chart={params:{birth:'1990-01-01 12:00:00',date:'1990/01/01',time:'12:00:00',zone:'+08:00',
 lat:'30n00',lon:'120e00',zodiacal:1,westNodeType:'true'},
 result:{chart:{objects:[{id:'Sun',lon:280},{id:'Moon',lon:90}]}}};
const result=(body:string,count:number)=>({body,natalLon:52.123,returns:[
 {which:1,found:true,date:`${body}-${count}`,time:'08:12:00',jd:2450000,passes:[
  {pass:1,date:`${body}-${count}`,time:'08:12:00',retrograde:false,jd:2450000},
  {pass:2,date:'2020-07-11',time:'19:40:00',retrograde:true,jd:2450120},
 ]},
 {which:2,found:false},
]});
beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();mock.invoke.mockReset();
 mock.invoke.mockImplementation(async(_cmd,args)=>result(args.params.body,args.params.count));});
afterEach(()=>{vi.restoreAllMocks();__resetTechniqueSnapshots()});

describe('3.13 多重回归',()=>{
 it('提供全部星体和次数；页面与固定五回的三体快照互不混淆',async()=>{
  render(<AstroExtraReturnsOriginalPanel chart={chart}/>);
  expect(screen.getByRole('combobox',{name:'多重回归星体'})).toHaveAttribute('data-value','Saturn');
  expect(screen.getByRole('combobox',{name:'多重回归返回次数'})).toHaveAttribute('data-value','5');
  openSelect('多重回归星体');
  expect(screen.getAllByRole('option').map(o=>o.getAttribute('data-value'))).toEqual(['Saturn','Jupiter','Node','Sun','Moon','Mercury','Venus','Mars','Uranus','Neptune','Pluto']);
  chooseOpenValue('Saturn');
  openSelect('多重回归返回次数');
  expect(screen.getAllByRole('option').map(o=>Number(o.getAttribute('data-value')))).toEqual([1,2,3,4,5,6,8,10,12]);
  chooseOpenValue('5');
  expect(await screen.findByText('（共 2 过 · 首过）')).toBeTruthy();
  expect(within(screen.getByLabelText('多重回归结果')).getByText('范围内未找到（星历范围外）')).toBeTruthy();
  expect(screen.getByText(/恒星黄道/)).toBeTruthy();
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('extrareturns',chart)?.content).toContain('月交返照（真交点）'));
  chooseSelectValue('多重回归星体','Sun');
  chooseSelectValue('多重回归返回次数','12');
  expect((await screen.findAllByText('Sun-12')).length).toBeGreaterThan(0);
  const snapshot=loadTechniqueSnapshot('extrareturns')?.content || '';
  expect(snapshot).toContain('范围内未找到');
  expect(snapshot).toContain('Saturn-5');
  expect(snapshot).not.toContain('Sun-12');
  expect(mock.invoke.mock.calls.some(([,p])=>p.params.body==='Sun'&&p.params.count===12)).toBe(true);
  expect(mock.invoke.mock.calls.filter(([,p])=>['Saturn','Jupiter','Node'].includes(p.params.body)).every(([,p])=>p.params.count===5)).toBe(true);
 });
 it('换盘后旧快照不可挂载，等待新盘三体完成',async()=>{
  let resolveNew!:(value:any)=>void;
  mock.invoke.mockImplementation((_cmd,args)=>args.params.date==='2000/01/01' && args.params.body==='Saturn'
   ?new Promise(resolve=>{resolveNew=resolve}):Promise.resolve(result(args.params.body,args.params.count)));
  const {rerender}=render(<AstroExtraReturnsOriginalPanel chart={chart}/>);
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('extrareturns',chart)).toBeTruthy());
  const next={...chart,params:{...chart.params,birth:'2000-01-01 12:00:00',date:'2000/01/01'}};
  rerender(<AstroExtraReturnsOriginalPanel chart={next}/>);
  expect(resolveTechniqueSnapshotForChart('extrareturns',next)).toBeNull();
  await waitFor(()=>expect(resolveNew).toBeTypeOf('function'));
  await act(async()=>{resolveNew(result('Saturn',5));});
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('extrareturns',next)).toBeTruthy());
  expect(resolveTechniqueSnapshotForChart('extrareturns',chart)).toBeNull();
 });
 it('嵌套的真交点设置贯穿原生计算、页脚和同一来源的快照',async()=>{
  const nested={...chart,params:{...chart.params,westNodeType:undefined,options:{westNodeType:'true'}},
   result:{...chart.result,params:{westNodeType:'mean'}}};
  render(<AstroExtraReturnsOriginalPanel chart={nested}/>);
  await waitFor(()=>expect(mock.invoke).toHaveBeenCalledWith('astro_predictive_native',
   expect.objectContaining({params:expect.objectContaining({westNodeType:'true'})})));
  chooseSelectValue('多重回归星体','Node');
  expect(await screen.findByText(/恒星黄道，真交点/)).toBeTruthy();
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('extrareturns',nested)?.content).toContain('月交返照（真交点）'));
 });
 it('附加参数改变本命交点或黄道时停止计算并使旧快照失效',async()=>{
  const base={...chart,params:{...chart.params,westNodeType:undefined,zodiacal:undefined}};
  const {rerender}=render(<AstroExtraReturnsOriginalPanel chart={base}/>);
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('extrareturns',base)).toBeTruthy());
  mock.invoke.mockClear();
  rerender(<AstroExtraReturnsOriginalPanel chart={base} chartParams={{westNodeType:'true'}}/>);
  expect(screen.getByRole('status').textContent).toContain('与已排星盘不一致');
  expect(resolveTechniqueSnapshotForChart('extrareturns',base)).toBeNull();
  expect(mock.invoke).not.toHaveBeenCalled();
  rerender(<AstroExtraReturnsOriginalPanel chart={base} chartParams={{zodiacal:1}}/>);
  expect(screen.getByRole('status').textContent).toContain('与已排星盘不一致');
  expect(mock.invoke).not.toHaveBeenCalled();
  rerender(<AstroExtraReturnsOriginalPanel chart={base} chartParams={{options:{guolaoNodeType:'true'}}}/>);
  expect(screen.getByRole('status').textContent).toContain('与已排星盘不一致');
  expect(mock.invoke).not.toHaveBeenCalled();
 });
 it('等价恒星岁差别名不会阻止多重回归',async()=>{
  render(<AstroExtraReturnsOriginalPanel chart={chart} chartParams={{siderealAyanamsa:'chitrapaksha'}}/>);
  expect(await screen.findByText('（共 2 过 · 首过）')).toBeTruthy();
  expect(mock.invoke).toHaveBeenCalled();
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('extrareturns',chart)).toBeTruthy());
 });
 it('顶层空交点设置覆盖嵌套真交点，页面、请求和快照均使用平交点',async()=>{
  const source={...chart,params:{...chart.params,zodiacal:0,westNodeType:null,options:{westNodeType:'true'}}};
  render(<AstroExtraReturnsOriginalPanel chart={source}/>);
  await screen.findByText('（共 2 过 · 首过）');
  chooseSelectValue('多重回归星体','Node');
  expect(await screen.findByText(/回归黄道，平交点/)).toBeTruthy();
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('extrareturns',source)?.content).toContain('月交返照（平交点）'));
  const calls=mock.invoke.mock.calls.filter(([,p])=>p.params.body==='Node');
  expect(calls.length).toBeGreaterThan(0);
  expect(calls.every(([,p])=>p.params.westNodeType===null)).toBe(true);
 });
 it('顶层空岁差遮盖嵌套字段时沿用原生的 Lahiri 缺省值',async()=>{
  const source={...chart,params:{...chart.params,siderealAyanamsa:null,ayanamsa:'raman',options:{siderealAyanamsa:'raman'}}};
  render(<AstroExtraReturnsOriginalPanel chart={source}/>);
  await waitFor(()=>expect(mock.invoke).toHaveBeenCalled());
  expect(mock.invoke.mock.calls[0][1].params.siderealAyanamsa).toBe('lahiri');
  expect(await screen.findByText('（共 2 过 · 首过）')).toBeTruthy();
 });
 it.each([{ayanamsa:'lahiri'},{options:{ayanamsa:'lahiri'}}])('旧字段覆盖改变本命岁差时拒绝计算：%j',override=>{
  const source={...chart,params:{...chart.params,siderealAyanamsa:'raman'}};
  render(<AstroExtraReturnsOriginalPanel chart={source} chartParams={override}/>);
  expect(screen.getByRole('status').textContent).toContain('与已排星盘不一致');
  expect(mock.invoke).not.toHaveBeenCalled();
 });
 it('只在 result.params 中保存输入的命盘也按来源隔离快照',async()=>{
  const first={result:{chart:chart.result.chart,params:chart.params}};
  const second={result:{chart:chart.result.chart,params:{...chart.params,birth:'2000-01-01 12:00:00',date:'2000/01/01'}}};
  render(<AstroExtraReturnsOriginalPanel chart={first}/>);
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('extrareturns',first)).toBeTruthy());
  expect(resolveTechniqueSnapshotForChart('extrareturns',second)).toBeNull();
 });
 it('刷新期间父组件传入等值新命盘对象，刷新仍能完成并恢复快照',async()=>{
  let refreshing=false;
  let resolveRefresh!:(value:any)=>void;
  mock.invoke.mockImplementation((_cmd,args)=>refreshing&&args.params.body==='Saturn'
   ?new Promise(resolve=>{resolveRefresh=resolve})
   :Promise.resolve(result(args.params.body,args.params.count)));
  const {rerender}=render(<AstroExtraReturnsOriginalPanel chart={chart}/>);
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('extrareturns',chart)).toBeTruthy());
  refreshing=true;
  const detail:{module:string;snapshotText?:string}={module:'extrareturns'};
  act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
  await waitFor(()=>expect(resolveRefresh).toBeTypeOf('function'));
  const equalChart=structuredClone(chart);
  rerender(<AstroExtraReturnsOriginalPanel chart={equalChart}/>);
  await act(async()=>{resolveRefresh(result('Saturn',5));});
  await waitFor(()=>expect(detail.snapshotText).toContain('月交返照'));
  expect(resolveTechniqueSnapshotForChart('extrareturns',equalChart)?.content).toBe(detail.snapshotText?.trim());
 });
});
