import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroDeclinationOriginalPanel} from '../src/direction/AstroDeclinationOriginalPanel';

const api=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:api.invoke}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects:[{id:'Sun',lon:280}]}}};
const response={ageDays:3652.425,natalDeclinations:[{id:'Sun',decl:5},{id:'Moon',decl:10}],
 methods:['secondary','tertiary','minor'].map((method,index)=>({method,label:method,
  progressedDate:{date:`1990-02-0${index+1}`,time:'10:00:00'},
  declinations:[{id:'Sun',decl:index===1?25:5},{id:'Moon',decl:3}],
  parallels:[{a:'Sun',b:'Moon',type:'parallel',orb:.5}]}))};
beforeEach(()=>{
 localStorage.clear();api.invoke.mockReset().mockResolvedValue(response);
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

it('桌面参数、赤纬图与结果分栏，切换方法后结果同步更新',async()=>{
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:false,addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
 const {container}=render(<AstroDeclinationOriginalPanel chart={chart}/>);
 await screen.findByRole('table',{name:'推运赤纬'});
 const layout=container.querySelector<HTMLElement>('.declination-content');
  expect(layout).toHaveAttribute('data-workbench-columns','chart-side');
  const [graph,results]=Array.from(layout!.children) as HTMLElement[];
  expect(layout!.children).toHaveLength(2);
  expect(within(results).getByRole('region',{name:'赤纬推运控制'})).toBeVisible();
 expect(within(graph).getByRole('region',{name:'赤纬图'})).toBeVisible();
 expect(within(results).getByRole('table',{name:'推运赤纬'})).toHaveTextContent('5.00°');
  fireEvent.click(within(results).getByRole('radio',{name:'三次推运'}));
 expect(within(results).getByRole('table',{name:'推运赤纬'})).toHaveTextContent('25.00°');
});

it('手机以赤纬图为首屏，方法切换和越界筛选在抽屉关闭后保留',async()=>{
 render(<AstroDeclinationOriginalPanel chart={chart}/>);
 expect(await screen.findByTestId('declination-ladder')).toBeVisible();
 expect(screen.getByRole('region',{name:'赤纬图'})).toHaveAttribute('tabindex','0');
 expect(screen.queryByRole('tab',{name:'三次推运'})).toBeNull();
 expect(screen.queryByRole('table',{name:'推运赤纬'})).toBeNull();
 const calls=api.invoke.mock.calls.length;
 fireEvent.click(screen.getByRole('button',{name:'赤纬推运参数'}));
 let settings=screen.getByRole('dialog',{name:'赤纬推运参数'});
 fireEvent.click(within(settings).getByRole('radio',{name:'三次推运'}));
 expect(api.invoke).toHaveBeenCalledTimes(calls);
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 expect(within(screen.getByRole('region',{name:'赤纬推运面板'})).getByText(/三次推运/)).toBeVisible();
 fireEvent.click(screen.getByRole('button',{name:'赤纬推运结果'}));
 let details=screen.getByRole('dialog',{name:'赤纬推运结果'});
 let table=within(details).getByRole('table',{name:'推运赤纬'});
 expect(table).toHaveTextContent('25.00°');
 expect(within(details).getByRole('table',{name:'赤纬平行与反平行'})).toBeVisible();
 fireEvent.click(within(details).getByText('其他显示选项'));
 fireEvent.click(within(details).getByRole('checkbox',{name:'仅看越界星'}));
 expect(within(table).getAllByRole('row')).toHaveLength(2);
 fireEvent.click(within(details).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'赤纬推运结果'}));
 details=screen.getByRole('dialog',{name:'赤纬推运结果'});
 table=within(details).getByRole('table',{name:'推运赤纬'});
 expect(within(details).getByRole('checkbox',{name:'仅看越界星'})).toBeChecked();
 expect(within(table).getAllByRole('row')).toHaveLength(2);
 fireEvent.click(within(details).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'赤纬推运参数'}));
 settings=screen.getByRole('dialog',{name:'赤纬推运参数'});
 expect(within(settings).getByRole('radio',{name:'三次推运'})).toHaveAttribute('aria-checked','true');
});

it('手机在请求失败时保留旧图并在首屏显示错误',async()=>{
 render(<AstroDeclinationOriginalPanel chart={chart}/>);
 await screen.findByTestId('declination-ladder');
 api.invoke.mockRejectedValueOnce(new Error('服务暂不可用'));
 fireEvent.click(screen.getByRole('button',{name:'赤纬推运参数'}));
 const settings=screen.getByRole('dialog',{name:'赤纬推运参数'});
 fireEvent.click(within(settings).getByRole('button',{name:'确定'}));
 await waitFor(()=>expect(api.invoke).toHaveBeenCalledTimes(2));
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('服务暂不可用');
 expect(screen.getByTestId('declination-ladder')).toBeVisible();
});
