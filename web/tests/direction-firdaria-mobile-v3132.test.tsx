import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {WesternTimeLordsPanel} from '../src/components/result/WesternTimeLordsPanel';
import {TechniqueVisibility} from '../src/pages/technique/TechniqueVisibility';
import type {Chart} from '../src/types';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:rpc}));
const rulers=['Sun','Venus','Mercury','Moon','Saturn','Jupiter','Mars','North Node','South Node'];
const periods=rulers.map((id,i)=>({mainDirect:id,subDirect:[
 {subDirect:id,date:`${2000+i*10}-01-01`},
 {subDirect:'Moon',date:`${2001+i*10}-07-01`},
]}));
const chart={kind:'astrology',params:{zone:'+08:00'},result:{chart:{
 date:{jd:2447892,utcoffset:'+08:00'},isDiurnal:true,objects:[]}}} as unknown as Chart;

beforeEach(()=>{
 localStorage.clear();
 vi.useFakeTimers({toFake:['Date']});
 vi.setSystemTime(new Date('2026-11-07T12:00:00Z'));
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
 rpc.mockReset().mockResolvedValue({ResultCode:0,completeWesternTimingAvailable:false,Result:periods});
});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});

it('手机列出主限并定位当前阶段，选中后查看完整子限并保留选择',async()=>{
 const view=render(<TechniqueVisibility.Provider value><WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate/></TechniqueVisibility.Provider>);
 const list=await screen.findByRole('list',{name:'法达主限列表'});
 expect(within(list).getAllByRole('button')).toHaveLength(9);
 expect(within(list).getByRole('button',{name:/水星主限/})).toHaveTextContent('当前');
 expect(screen.getByRole('button',{name:/当前主限.*水星/})).toBeVisible();
 expect(screen.queryByRole('table',{name:'太阳主限周期'})).toBeNull();
 fireEvent.click(within(list).getByRole('button',{name:/金星主限/}));
 let details=screen.getByRole('dialog',{name:'法达星限详情'});
 const table=within(details).getByRole('table',{name:'金星主限周期'});
 expect(within(table).getByText('2010-01-01')).toBeVisible();
 expect(within(table).getByText('2011-07-01')).toBeVisible();
 expect(within(details).getByText(/情感婚恋/)).toBeVisible();
 fireEvent.click(within(details).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'法达星限详情'}));
 details=screen.getByRole('dialog',{name:'法达星限详情'});
 expect(within(details).getByRole('table',{name:'金星主限周期'})).toBeVisible();
 view.rerender(<TechniqueVisibility.Provider value={false}><WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate/></TechniqueVisibility.Provider>);
 expect(screen.queryByRole('button',{name:'法达星限详情'})).toBeNull();
});

it('没有已知结束边界的末段不会被标为当前阶段',async()=>{
 vi.setSystemTime(new Date('2200-01-01T12:00:00Z'));
 render(<WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate/>);
 const list=await screen.findByRole('list',{name:'法达主限列表'});
 expect(within(list).queryByText('当前')).toBeNull();
});


it('日期交界日没有精确时刻时不猜测当前阶段',async()=>{
 vi.setSystemTime(new Date('2019-12-31T16:01:00Z'));
 render(<WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate/>);
 const list=await screen.findByRole('list',{name:'法达主限列表'});
 expect(within(list).queryByText('当前')).toBeNull();
});
