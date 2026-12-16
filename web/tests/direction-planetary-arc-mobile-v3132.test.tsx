import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {chooseSelectValue} from './helpers/select';
import {AstroPlanetaryArcNativePanel} from '../src/direction/AstroPlanetaryArcNativePanel';
import {TestDirectionBoard} from './support/directionRadixFixture';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=> <div role="img" aria-label="行星弧双盘"/>}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));

const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{objects:[{id:'Sun',lon:10},{id:'Moon',lon:70}],houses},lots:[]}};
const result={date:'2026-01-01 12:00:00',arcSource:'Moon',
 chart:{objects:[{id:'Sun',lon:20},{id:'Moon',lon:80}],aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:90,delta:0.125}]}]},
 natalChart:{chart:chart.result.chart},lots:[]};

beforeEach(()=>{
 localStorage.clear();
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
 rpc.mockReset().mockResolvedValue(result);
});
afterEach(()=>vi.unstubAllGlobals());

it('手机先显示行星弧双盘，参数与相位抽屉保留选项',async()=>{
 const view=render(<AstroPlanetaryArcNativePanel chart={chart}/>);
 expect(await screen.findByRole('img',{name:'行星弧双盘'})).toBeVisible();
 fireEvent.click(screen.getByRole('button',{name:'行星弧参数'}));
 const settings=screen.getByRole('dialog',{name:'行星弧参数'});
 chooseSelectValue('弧源天体','Mars');
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
  method:'planetary_arc',params:expect.objectContaining({arcSource:'Mars'})})));
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'行星弧相位'}));
 const details=screen.getByRole('dialog',{name:'行星弧相位'});
 expect(within(details).getByRole('table',{name:'行星弧向运对本命相位'})).toHaveTextContent('0.125');
 fireEvent.click(within(details).getByRole('checkbox',{name:'显示行星弧12宫头'}));
 expect(within(details).getByRole('table',{name:'行星弧十二宫头'})).toHaveTextContent('House1');
 fireEvent.click(within(details).getByRole('button',{name:'关闭'}));
 view.rerender(<AstroPlanetaryArcNativePanel chart={chart} visible={false}/>);
 expect(screen.queryByRole('button',{name:'行星弧参数'})).toBeNull();
 view.rerender(<AstroPlanetaryArcNativePanel chart={chart} visible/>);
 fireEvent.click(screen.getByRole('button',{name:'行星弧参数'}));
 expect(screen.getByRole('combobox',{name:'弧源天体'})).toHaveAttribute('data-value','Mars');
});

it('手机参数抽屉中显示计算失败并能重试',async()=>{
 let reject!:(error:Error)=>void;
 rpc.mockResolvedValueOnce(result).mockImplementationOnce(()=>new Promise((_,fail)=>{reject=fail;}));
 render(<AstroPlanetaryArcNativePanel chart={chart}/>);
 await screen.findByRole('img',{name:'行星弧双盘'});
 fireEvent.click(screen.getByRole('button',{name:'行星弧参数'}));
 chooseSelectValue('弧源天体','Mars');
 expect(screen.getAllByRole('status').some(el=>/更新中/.test(el.textContent||''))).toBe(true);
 await act(async()=>reject(new Error('计算失败')));
 expect(screen.getAllByRole('alert').some(el=>/计算失败/.test(el.textContent||''))).toBe(true);
 fireEvent.click(within(screen.getByRole('dialog',{name:'行星弧参数'})).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'行星弧相位'}));
 expect(screen.getAllByRole('alert').some(el=>/当前显示上次结果/.test(el.textContent||''))).toBe(true);
 fireEvent.click(within(screen.getByRole('dialog',{name:'行星弧相位'})).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'行星弧参数'}));
 rpc.mockResolvedValueOnce(result);
 fireEvent.click(screen.getByRole('button',{name:'确定'}));
 await waitFor(()=>expect(screen.queryByRole('alert')).toBeNull());
});

it('切换星运技法时隐藏行星弧入口，返回后恢复',async()=>{
 render(<TestDirectionBoard chart={chart}/>);
 fireEvent.click(screen.getByTitle('各大行星象征度数弧推进'));
 await screen.findByRole('img',{name:'行星弧双盘'});
 expect(screen.getByRole('button',{name:'行星弧参数'})).toBeVisible();
 fireEvent.click(screen.getByTitle('希腊化一年一宫十二命限'));
 expect(screen.queryByRole('button',{name:'行星弧参数'})).toBeNull();
 expect(screen.queryByRole('button',{name:'行星弧相位'})).toBeNull();
 fireEvent.click(screen.getByTitle('各大行星象征度数弧推进'));
 expect(screen.getByRole('button',{name:'行星弧参数'})).toBeVisible();
});
