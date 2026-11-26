import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {SwissProgressionPanel} from '../src/direction/AstroSwissOriginalPanels';
import {chooseSelectValue} from './helpers/select';

const native=vi.hoisted(()=>({invoke:vi.fn(),chart:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:()=>true,invokeUniversalBackendRpc:native.invoke,calculateChartNative:native.chart,
}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=> <div aria-label="推运双盘" />}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));
const chart={calculationId:'tropical-phone-workbench',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{objects:[{id:'Sun',lon:280}]}}};
const response={ageDays:100,methods:['secondary','tertiary','minor'].map((method,index)=>({method,
 progressedDate:{date:`1990-02-0${index+1}`,time:'10:00:00'},
 positions:[{id:'Sun',lon:200+index,sign:'Libra',signlon:20+index,speed:1}],
 aspectsToNatal:[{a:'Sun',b:'Moon',aspect:90,orb:.5}]}))};
beforeEach(()=>{
 localStorage.clear(); native.invoke.mockReset().mockResolvedValue(response); native.chart.mockReset().mockResolvedValue(chart);
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

it('手机先展示双盘，参数、结果和导出工具可在抽屉中使用',async()=>{
 render(<SwissProgressionPanel chart={chart} chartParams={chart.params} initialTargetMode="date"/>);
 expect(await screen.findByLabelText('推运双盘')).toBeVisible();
 expect(screen.queryByRole('combobox',{name:'推运方法'})).toBeNull();
 expect(screen.queryByRole('table',{name:'瑞士星历推进行星表'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'推运参数'}));
 let settings=screen.getByRole('dialog',{name:'推运参数'});
 chooseSelectValue('推运方法','tertiary');
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 await waitFor(()=>expect(screen.getByRole('region',{name:'瑞士星历三种次限推运'})).toHaveTextContent('1990-02-02'));
 fireEvent.click(screen.getByRole('button',{name:'推运结果'}));
 const details=screen.getByRole('dialog',{name:'推运结果'});
 expect(within(details).getByRole('table',{name:'瑞士星历推进行星表'})).toHaveTextContent('天秤 21°00′');
 expect(within(details).getByRole('table',{name:'瑞士星历推进行星表'})).toHaveTextContent('月亮 90°');
 expect(within(details).getByRole('button',{name:'导出 TXT'})).toBeEnabled();
 fireEvent.click(within(details).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'推运参数'}));
 settings=screen.getByRole('dialog',{name:'推运参数'});
 expect(within(settings).getByRole('combobox',{name:'推运方法'})).toHaveAttribute('data-value','tertiary');
});
