import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrenatalSyzygyOriginalPanel} from '../src/direction/AstroPredictiveOriginalPanels';

const backend=vi.hoisted(()=>({invoke:vi.fn(),calculate:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:()=>false,invokeUniversalBackendRpc:backend.invoke,calculateChartNative:backend.calculate,
}));
vi.mock('../src/renderers/AstroWheel',()=>({AstroWheel:()=> <div>朔望盘轮</div>}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>
 <details aria-label="手机星体位置"><summary>查看星体位置</summary><p>显示盘面星体</p></details>}));

const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const natal={params:{date:'2000/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{houses,objects:[{id:'Sun',lon:280}]}}};
const syzygy={type:'new',jd:2451535,datetime:'1999-12-07 12:00:00',date:'1999-12-07',time:'12:00:00',
 sunLon:255,moonLon:255,daysBeforeBirth:25,hylegBody:'Sun',hylegSign:'Sagittarius',hylegSignlon:15};
const derived={result:{chart:{houses,objects:[{id:'Sun',lon:255,sign:'Sagittarius',signlon:15,house:'House1'}]}}};

beforeEach(()=>{
 localStorage.clear();backend.invoke.mockReset();backend.calculate.mockReset();
 backend.invoke.mockResolvedValue(syzygy);backend.calculate.mockResolvedValue(derived);
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

it('手机盘面优先，资料入口保留摘要、位置表和星体列表状态',async()=>{
 render(<AstroPrenatalSyzygyOriginalPanel chart={natal}/>);
 const wheel=await screen.findByLabelText('产前朔望完整星盘');
 expect(wheel).toHaveTextContent('朔望盘轮');
 expect(screen.getByTestId('prenatal-mobile-summary')).toHaveTextContent('1999-12-07 12:00:00');
 expect(screen.queryByRole('table',{name:'朔望盘位置'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'产前朔望资料'}));
 let details=screen.getByRole('dialog',{name:'产前朔望资料'});
 expect(within(details).getByLabelText('产前朔望摘要')).toHaveTextContent('1999-12-07 12:00:00');
 expect(within(details).getByRole('table',{name:'朔望盘位置'})).toHaveTextContent('射手 15.00°');
 fireEvent.click(within(details).getByText('查看星体位置'));
 expect(within(details).getByLabelText('手机星体位置')).toHaveAttribute('open');
 fireEvent.click(within(details).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'产前朔望资料'}));
 details=screen.getByRole('dialog',{name:'产前朔望资料'});
 expect(within(details).getByLabelText('手机星体位置')).toHaveAttribute('open');
});

it('手机排盘失败可重试，并在成功后提供对应资料',async()=>{
 backend.invoke.mockRejectedValueOnce(new Error('星历不可用'));
 render(<AstroPrenatalSyzygyOriginalPanel chart={natal}/>);
 expect(await screen.findByRole('alert')).toHaveTextContent('星历不可用');
 expect(screen.queryByRole('button',{name:'产前朔望资料'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'重试产前朔望'}));
 await waitFor(()=>expect(screen.getByRole('button',{name:'产前朔望资料'})).toBeEnabled());
 fireEvent.click(screen.getByRole('button',{name:'产前朔望资料'}));
 expect(within(screen.getByRole('dialog',{name:'产前朔望资料'})).getByLabelText('产前朔望取度')).toHaveTextContent('射手 15.00°');
});

it('朔望计算后仍等待完整盘，直到排盘完成才移除骨架',async()=>{
 let finish!: (value:unknown)=>void;
 backend.calculate.mockReturnValueOnce(new Promise(resolve=>{finish=resolve;}));
 render(<AstroPrenatalSyzygyOriginalPanel chart={natal}/>);
 await waitFor(()=>expect(backend.calculate).toHaveBeenCalled());
 expect(screen.getByTestId('technique-skeleton')).toHaveTextContent('正在计算产前朔望');
 expect(screen.queryByLabelText('产前朔望完整星盘')).toBeNull();
 await act(async()=>finish(derived));
 expect(await screen.findByLabelText('产前朔望完整星盘')).toBeVisible();
 expect(screen.queryByTestId('technique-skeleton')).toBeNull();
});
