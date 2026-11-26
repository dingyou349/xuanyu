import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import fixture from '../../rust/horosa-western/test-data/directed-figures-v3132.json';
import wheels from '../../rust/horosa-western/test-data/directed-figures-chart-v3132.json';
import {chooseSelectValue} from './helpers/select';
import {AstroDirectedFiguresPanel} from '../src/direction/AstroDirectedFiguresPanel';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/techniqueSnapshots',()=>({saveTechniqueSnapshot:vi.fn(),invalidateTechniqueSnapshot:vi.fn()}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=> <div role="img" aria-label="推运对比盘"/>}));
const wheel=wheels.cases[0];
const params={date:'1990/01/01',time:'02:11:00',zone:'-05:00',lat:'40n43',lon:'73w45',hsys:1,zodiacal:0};
const chart={params,result:{chart:{objects:wheel.objects,houses:wheel.houses},params}};
function response(name:string){
 const result=fixture.cases.find(c=>c.name===`${name}_default`)!.expected;
 return {...result,chart:{chart:{objects:wheel.objects,houses:wheel.houses},lots:wheel.lots}};
}
beforeEach(()=>{
 localStorage.clear();rpc.mockReset().mockImplementation(async(_endpoint,request)=>response(request.method==='bezzafigure'?'bezza':request.method==='jayprofection'?'jay':request.method));
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

it.each([
 ['neroman','演进推运','演进相位容许度','2','演进位置','天顶上升事件','orb',2],
 ['bezzafigure','推运图','推运图接触窗','2','推运图位置','推运图接触','orb',2],
 ['jayprofection','周日小限','周日小限起始年龄','24','周日小限当前','周日小限逐年','jayFrom',24],
] as const)('%s 手机盘面优先，参数和完整结果保留在抽屉中',async(method,name,control,value,firstTable,secondTable,param,expected)=>{
 render(<AstroDirectedFiguresPanel method={method} chart={chart}/>);
 expect(await screen.findByRole('img',{name:'推运对比盘'})).toBeVisible();
 expect(screen.queryByRole('combobox',{name:control})).toBeNull();
 expect(screen.queryByRole('table',{name:firstTable})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:`${name}参数`}));
 let settings=screen.getByRole('dialog',{name:`${name}参数`});
 chooseSelectValue(control,value);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method,params:expect.objectContaining({[param]:expected})})));
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:`${name}结果`}));
 const details=screen.getByRole('dialog',{name:`${name}结果`});
 expect(within(details).getByRole('table',{name:firstTable})).toBeVisible();
 expect(within(details).getByRole('table',{name:secondTable})).toBeVisible();
 fireEvent.click(within(details).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:`${name}参数`}));
 settings=screen.getByRole('dialog',{name:`${name}参数`});
 expect(within(settings).getByRole('combobox',{name:control})).toHaveAttribute('data-value',value);
});

it('周日小限的逐年表在手机上仍可跳转目标时间',async()=>{
 render(<AstroDirectedFiguresPanel method="jayprofection" chart={chart}/>);
 await screen.findByRole('img',{name:'推运对比盘'});
 fireEvent.click(screen.getByRole('button',{name:'周日小限结果'}));
 const table=screen.getByRole('table',{name:'周日小限逐年'});
 const row=within(table).getAllByRole('row')[1];
 const date=within(row).getAllByRole('cell')[0].textContent!.replaceAll('-','/');
 fireEvent.click(within(row).getByRole('button'));
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'jayprofection',params:expect.objectContaining({targetDate:date})})));
});

it('打开手机结果时定位下一次演进事件',async()=>{
 const result=response('neroman');
 rpc.mockResolvedValueOnce({...result,age:20,events:[
  {age:19,date:'2009-01-01',mover:'MC',asp:0,target:'Sun'},
  {age:21,date:'2011-01-01',mover:'Asc',asp:90,target:'Moon'},
 ]});
 vi.spyOn(HTMLElement.prototype,'clientHeight','get').mockImplementation(function(this:HTMLElement){
  return this.matches('.directed-figure-table') && !this.closest('[style*="display: none"]') ? 200 : 0;
 });
 vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(function(this:HTMLElement){
  return {top:this.getAttribute('aria-current')==='true'?800:0,left:0,right:300,bottom:200,width:300,height:200,x:0,y:0,toJSON:()=>({})};
 });
 render(<AstroDirectedFiguresPanel method="neroman" chart={chart}/>);
 await screen.findByRole('img',{name:'推运对比盘'});
 fireEvent.click(screen.getByRole('button',{name:'演进推运结果'}));
 const region=screen.getByRole('region',{name:'天顶上升事件滚动区'});
 await waitFor(()=>expect(region.scrollTop).toBeGreaterThan(0));
});

it('缺少本命资料时在手机首屏提示且不提供空结果',()=>{
 render(<AstroDirectedFiguresPanel method="neroman"/>);
 expect(screen.getByText(/需要真实本命盘/)).toBeVisible();
 expect(screen.queryByRole('button',{name:'演进推运结果'})).toBeNull();
 expect(rpc).not.toHaveBeenCalled();
});
