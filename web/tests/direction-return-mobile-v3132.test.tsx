import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {chooseSelectValue} from './helpers/select';
import {AstroSolarLunarReturnOriginalPanel,type ReturnPanelSession} from '../src/direction/AstroSolarLunarReturnOriginalPanel';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/techniqueSnapshots',()=>({saveTechniqueSnapshot:vi.fn(),invalidateTechniqueSnapshot:vi.fn()}));
vi.mock('../src/renderers/AstroWheel',()=>({AstroWheel:({chartData}:any)=><div role="img" aria-label="返照星盘">{chartData?.result?.chart?.objects?.[0]?.lon}</div>}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=> <div role="img" aria-label="返照对比盘"/>}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));
const natal={kind:'astrology',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects:[{id:'Sun',lon:280},{id:'Moon',lon:320}],houses:[]}}};
const result=(lon=281)=>({date:'2026-01-01 12:00:00',pos:{lat:30,lon:120},chart:{objects:[{id:'Sun',lon}],aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:90,delta:0.125}]}]},dirParams:{date:'2026-01-01',time:'12:00:00',zone:'+08:00'},dirChart:{chart:{objects:[{id:'Sun',lon}],houses:[]},lots:[]}});
beforeEach(()=>{
 localStorage.clear();sessionStorage.clear();
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
 rpc.mockReset().mockResolvedValue({...result(),secLuneReturn:result(282)});
});
afterEach(()=>vi.unstubAllGlobals());

it.each([['solar','太阳返照'],['lunar','月亮返照']] as const)('%s 手机先显示星盘，参数与相位抽屉保留盘式',async(type,name)=>{
 render(<AstroSolarLunarReturnOriginalPanel type={type} chart={natal}/>);
 expect(await screen.findByRole('img',{name:'返照星盘'})).toHaveTextContent('281');
 expect(screen.queryByRole('combobox',{name:'返照显示'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:`${name}参数`}));
 const settings=screen.getByRole('dialog',{name:`${name}参数`});
 chooseSelectValue('返照显示',type==='lunar'?'secsinglechart':'doublechart');
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 if(type==='lunar')expect(screen.getByRole('img',{name:'返照星盘'})).toHaveTextContent('282');
 else expect(screen.getByRole('img',{name:'返照对比盘'})).toBeVisible();
 fireEvent.click(screen.getByRole('button',{name:`${name}相位`}));
 const details=screen.getByRole('dialog',{name:`${name}相位`});
 expect(within(details).getByRole('table',{name:'真实返照本命相位'})).toHaveTextContent('0.125');
 expect(within(details).getByRole('table',{name:'原生返照星体黄经表'})).toBeVisible();
 fireEvent.click(within(details).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:`${name}参数`}));
 expect(screen.getByRole('combobox',{name:'返照显示'})).toHaveAttribute('data-value',type==='lunar'?'secsinglechart':'doublechart');
});

it('手机重算失败时关闭抽屉仍显示错误和旧盘',async()=>{
 let reject!:(reason:Error)=>void;
 rpc.mockResolvedValueOnce(result()).mockImplementationOnce(()=>new Promise((_,fail)=>{reject=fail;}));
 render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal}/>);
 await screen.findByRole('img',{name:'返照星盘'});
 fireEvent.click(screen.getByRole('button',{name:'太阳返照参数'}));
 chooseSelectValue('返照相位容许度','2');
 await act(async()=>reject(new Error('返照计算失败')));
 fireEvent.click(within(screen.getByRole('dialog',{name:'太阳返照参数'})).getByRole('button',{name:'关闭'}));
 expect(screen.getByRole('alert')).toHaveTextContent('返照计算失败');
 expect(screen.getByRole('alert')).toHaveTextContent('上次结果');
 expect(screen.getByRole('img',{name:'返照星盘'})).toHaveTextContent('281');
});

it('重新进入同一命盘时保留选择的返照年份，不把该年份带给其他命盘',async()=>{
 let saved:ReturnPanelSession|undefined;
 const view=render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal} onSessionChange={value=>{saved=value}}/>);
 await screen.findByRole('img',{name:'返照星盘'});
 fireEvent.click(screen.getByRole('button',{name:'太阳返照参数'}));
 fireEvent.click(screen.getByRole('button',{name:'太阳返照时间选择'}));
 const editor=screen.getByRole('dialog',{name:'太阳返照时间编辑器'});
 const year=within(editor).getByLabelText('年份');fireEvent.change(year,{target:{value:'2030'}});fireEvent.blur(year);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:expect.stringMatching(/^2030\//)})})));
 view.unmount();
 const next=render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal} savedSession={saved}/>);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:expect.stringMatching(/^2030\//)})})));
 next.unmount();
 const other={...natal,params:{...natal.params,date:'1991/02/03'}};
 render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={other} savedSession={saved}/>);
 await waitFor(()=>expect(rpc.mock.lastCall?.[1]?.params.targetDate).not.toMatch(/^2030\//));
});
