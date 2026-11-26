import React from 'react';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {beforeEach,expect,it,vi} from 'vitest';
import {AstroDirectedFiguresPanel} from '../src/direction/AstroDirectedFiguresPanel';
import fixture from '../../rust/horosa-western/test-data/directed-figures-v3132.json';
import wheels from '../../rust/horosa-western/test-data/directed-figures-chart-v3132.json';

const rpc=vi.hoisted(()=>vi.fn());
const invalidate=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/techniqueSnapshots',()=>({saveTechniqueSnapshot:vi.fn(),invalidateTechniqueSnapshot:invalidate}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:({natal}:any)=><div data-testid="wheel-natal">{natal.calculationId}</div>}));

const wheel=wheels.cases[0];
const params={date:'1990/01/01',time:'02:11:00',zone:'-05:00',lat:'40n43',lon:'73w45',hsys:1,zodiacal:0};
const chart={calculationId:'first',params,result:{chart:{objects:wheel.objects,houses:wheel.houses},params}};
function response(name:string){
 const r=fixture.cases.find(c=>c.name===`${name}_default`)!.expected;
 return {...r,chart:{chart:{objects:wheel.objects,houses:wheel.houses},lots:wheel.lots}};
}
const methods=[['neroman','演进推运','neroman','演进位置'],['bezzafigure','推运图','bezza','推运图位置'],['jayprofection','周日小限','jay','周日小限当前']] as const;
beforeEach(()=>{localStorage.clear();rpc.mockReset().mockImplementation((_endpoint,request)=>Promise.resolve(response(request.method==='bezzafigure'?'bezza':request.method==='jayprofection'?'jay':request.method)));invalidate.mockClear();});

it.each(methods)('%s 使用本盘时区的紧凑时间控件与两张结果表',async(method,name,_fixture,firstTable)=>{
 render(<AstroDirectedFiguresPanel method={method} chart={chart}/>);
 const workspace=screen.getByLabelText(`${name}面板`);
 expect(workspace).toHaveAttribute('data-workbench-columns','chart-side');
 const side=within(workspace).getByRole('region',{name:`${name}参数区`});
 const results=within(workspace).getByRole('region',{name:`${name}结果区`});
 expect(side.parentElement).toBe(results.parentElement);
 expect(side.parentElement?.parentElement).toBe(workspace);
 expect(workspace.children).toHaveLength(2);
 expect(within(side).getByText('口径说明')).toBeInTheDocument();
 expect(within(side).queryByLabelText(`${name}目标日期`)).toBeNull();
 expect(await within(results).findByRole('table',{name:firstTable})).toBeInTheDocument();
 fireEvent.click(within(side).getByRole('button',{name:`${name}时间选择`}));
 const editor=screen.getByRole('dialog',{name:`${name}时间编辑器`});
 expect(within(editor).queryByLabelText('时区')).toBeNull();
 const year=within(editor).getByLabelText('年份');
 fireEvent.change(year,{target:{value:'2040'}});fireEvent.blur(year);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method,params:expect.objectContaining({targetDate:expect.stringMatching(/^2040\//),zone:'-05:00'})})));
});

it('演进事件突出下一次，而推运图突出距当前最近的接触',async()=>{
 const neroman=response('neroman');
 rpc.mockResolvedValueOnce({...neroman,age:20,events:[
  {age:19,date:'2009-01-01',mover:'MC',asp:0,target:'Sun'},
  {age:21,date:'2011-01-01',mover:'Asc',asp:90,target:'Moon'},
  {age:22,date:'2012-01-01',mover:'MC',asp:180,target:'Mars'},
 ]});
 const view=render(<AstroDirectedFiguresPanel method="neroman" chart={chart}/>);
 const events=await screen.findByRole('table',{name:'天顶上升事件'});
 expect(within(events).getByText('2011-01-01').closest('tr')).toHaveAttribute('aria-current','true');
 expect(within(events).getByText('2009-01-01').closest('tr')).not.toHaveAttribute('aria-current');
 view.unmount();
 const bezza=response('bezza');
 rpc.mockResolvedValueOnce({...bezza,contacts:[
  {kind:'zod',pid:'Sun',prm:'Moon',asp:0,d:-0.8,date:'2009-01-01',age:19},
  {kind:'mun',pid:'Mars',prm:'Venus',asp:6,d:0.15,date:'2010-06-01',age:20},
  {kind:'zod',pid:'Moon',prm:'Sun',asp:90,d:-0.4,date:'2010-02-01',age:20},
 ]});
 render(<AstroDirectedFiguresPanel method="bezzafigure" chart={chart}/>);
 const contacts=await screen.findByRole('table',{name:'推运图接触'});
 expect(within(contacts).getByText('2010-06-01').closest('tr')).toHaveAttribute('aria-current','true');
 expect(within(contacts).getByText('2009-01-01').closest('tr')).not.toHaveAttribute('aria-current');
});

it('同一本命换口径时保留原配对并标记更新，换人后立即隐藏旧结果',async()=>{
 let finish!:(value:unknown)=>void;
 rpc.mockResolvedValueOnce(response('jay')).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;})).mockImplementationOnce(()=>new Promise(()=>{}));
 const view=render(<AstroDirectedFiguresPanel method="jayprofection" chart={chart}/>);
 await screen.findByRole('table',{name:'周日小限当前'});
 const changed={...chart,calculationId:'recomputed',params:{...params,hsys:2}};
 view.rerender(<AstroDirectedFiguresPanel method="jayprofection" chart={changed}/>);
 await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(2));
 expect(screen.getByRole('status')).toHaveTextContent('更新中');
 expect(screen.getByTestId('wheel-natal')).toHaveTextContent('first');
 expect(invalidate).toHaveBeenCalled();
 const other={...changed,calculationId:'other',params:{...params,date:'1991/02/03'}};
 view.rerender(<AstroDirectedFiguresPanel method="jayprofection" chart={other}/>);
 await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(3));
 expect(screen.queryByRole('table',{name:'周日小限当前'})).toBeNull();
 await act(async()=>{finish(response('jay'));await Promise.resolve();});
 expect(screen.queryByRole('table',{name:'周日小限当前'})).toBeNull();
});


it('以小数座度显示演进位置并正确跨越黄道周界',async()=>{
 const neroman=response('neroman');
 rpc.mockResolvedValueOnce({...neroman,evolved:neroman.evolved!.map((item:any,i:number)=>i===0?{...item,natalLon:0.5,lon:-0.5}:item)});
 render(<AstroDirectedFiguresPanel method="neroman" chart={chart}/>);
 const table=await screen.findByRole('table',{name:'演进位置'});
 const row=within(table).getByRole('row',{name:/太阳/});
 expect(within(row).getByText('白羊 0.50°')).toBeInTheDocument();
 expect(within(row).getByText('双鱼 29.50°')).toBeInTheDocument();
});
