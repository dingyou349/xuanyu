import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroSiderealProgressionPanel} from '../src/direction/AstroSiderealProgressionPanel';
import {chooseSelectValue} from './helpers/select';

const native=vi.hoisted(()=>({invoke:vi.fn(),chart:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:()=>true,invokeUniversalBackendRpc:native.invoke,calculateChartNative:native.chart,
}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({
 AstroReturnComparisonWheel:()=> <div aria-label="推运双盘" />,
}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));

const chart={calculationId:'sidereal-phone-workbench',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{objects:[{id:'Sun',lon:280}]}}};
const response={ageDays:100,zodiacal:'Sidereal',siderealAyanamsa:'lahiri',ayanamsaValue:23,
 methods:['secondary','tertiary','minor'].map((method,index)=>({method,label:method,
  progressedDate:{date:`1990-02-0${index+1}`,time:'10:00:00'},
  positions:[{id:'Sun',lon:300+index,sign:'Aquarius',signlon:index,speed:1}],
  aspectsToNatal:[{a:'Sun',b:'Moon',aspect:90,orb:.5}]}))};
beforeEach(()=>{
 localStorage.clear(); native.invoke.mockReset().mockResolvedValue(response); native.chart.mockReset().mockResolvedValue(chart);
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

it('手机先展示双盘，方法与岁差设置和结果表在抽屉中保持联动',async()=>{
 render(<AstroSiderealProgressionPanel chart={chart}/>);
 expect(await screen.findByLabelText('推运双盘')).toBeVisible();
 expect(screen.queryByRole('combobox',{name:'岁差制式'})).toBeNull();
 expect(screen.queryByRole('table',{name:'恒星制推运位置'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'恒星推运参数'}));
 let settings=screen.getByRole('dialog',{name:'恒星推运参数'});
 expect(within(settings).getByRole('radiogroup',{name:'推运流派'})).toBeVisible();
 fireEvent.click(within(settings).getByRole('radio',{name:/三次推运/}));
 chooseSelectValue('岁差制式','raman');
 await waitFor(()=>expect(native.invoke.mock.calls.at(-1)?.[1].params.siderealAyanamsa).toBe('raman'));
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 await waitFor(()=>expect(screen.getByRole('region',{name:'恒星制推运盘'})).toHaveTextContent('1990-02-02'));
 fireEvent.click(screen.getByRole('button',{name:'恒星推运结果'}));
 let details=screen.getByRole('dialog',{name:'恒星推运结果'});
 expect(within(details).getByRole('table',{name:'恒星制推运位置'})).toHaveTextContent('301.000000°');
 expect(within(details).getByRole('table',{name:'恒星制推运对本命相位'})).toHaveTextContent('月亮');
 fireEvent.click(within(details).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'恒星推运参数'}));
 settings=screen.getByRole('dialog',{name:'恒星推运参数'});
 expect(within(settings).getByRole('radio',{name:/三次推运/})).toBeChecked();
 expect(within(settings).getByRole('combobox',{name:'岁差制式'})).toHaveAttribute('data-value','raman');
});
