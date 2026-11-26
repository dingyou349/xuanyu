import {chooseSelectValue} from './helpers/select';
import React from 'react';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {beforeEach,expect,it,vi} from 'vitest';
import {AstroProfectionOriginalPanel} from '../src/direction/AstroProfectionOriginalPanel';
import {AstroSolarArcOriginalPanel} from '../src/direction/AstroSolarArcOriginalPanel';

const rpc=vi.hoisted(()=>vi.fn());
const invalidate=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/techniqueSnapshots',()=>({saveTechniqueSnapshot:vi.fn(),invalidateTechniqueSnapshot:invalidate}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=> <div>双盘</div>}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));

const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{objects:[{id:'Sun',lon:280},{id:'Moon',lon:320},{id:'Asc',lon:15}],houses:[]},lots:[]}};
const result={date:'2026-01-01 12:00:00',chart:{objects:[{id:'Sun',lon:305}],
 aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:90,delta:0.125}]}]},lots:[]};
const panels=[
 {name:'太阳弧',method:'solar_arc',label:'太阳弧对本命相位',Component:AstroSolarArcOriginalPanel},
 {name:'小限',method:'profection',label:'小限对本命相位',Component:AstroProfectionOriginalPanel},
] as const;
beforeEach(()=>{localStorage.clear();rpc.mockReset().mockResolvedValue(result);invalidate.mockClear();});

it.each(panels)('$name 使用紧凑时间选择与真实相位表',async ({name,method,label,Component})=>{
 render(<Component chart={chart}/>);
 const side=screen.getByRole('region',{name:`${name}设置`});
 expect(within(side).getByRole('heading',{name:name==='小限'?'小限法':name})).toBeInTheDocument();
 expect(within(side).getByText('口径说明')).toBeInTheDocument();
 expect(screen.queryByLabelText(`${name}目标年份`)).toBeNull();
 const table=await screen.findByRole('table',{name:label});
 const layout=side.closest('.timed-workbench');
  expect(layout).toHaveAttribute('data-workbench-columns','chart-side-stacked');
 const [settings,wheel,results]=Array.from(layout!.children) as HTMLElement[];
 expect(settings).toContainElement(side);
 expect(within(wheel).getByText('双盘')).toBeInTheDocument();
 expect(results).toContainElement(table);
  expect(settings).toHaveClass('xy-chart-side-settings');
  expect(wheel).toHaveClass('xy-chart-side-stage');
  expect(results).toHaveClass('xy-chart-side-results');
 expect(table).toHaveTextContent('太阳');
 expect(table).toHaveTextContent('月亮');
 expect(table).toHaveTextContent('0.125');
 fireEvent.click(within(side).getByRole('button',{name:`${name}时间选择`}));
 const editor=screen.getByRole('dialog',{name:`${name}时间编辑器`});
 const year=within(editor).getByLabelText('年份');
 fireEvent.change(year,{target:{value:'2030'}});fireEvent.blur(year);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
  method,params:expect.objectContaining({datetime:expect.stringMatching(/^2030-/)})
 })));
});

it.each(panels)('$name 同一本命重算保留并标明旧结果，换本命立即清除旧表',async ({name,label,Component})=>{
 let finish!:(value:typeof result)=>void;
 rpc.mockResolvedValueOnce(result).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
 const view=render(<Component chart={chart}/>);
 await screen.findByRole('table',{name:label});
 chooseSelectValue(`${name}相位容许度`,'2');
 expect(screen.getByRole('status')).toHaveTextContent('更新中');
 expect(screen.getByRole('table',{name:label})).toHaveTextContent('0.125');
 expect(invalidate).toHaveBeenCalled();
 const next={...chart,params:{...chart.params,date:'1991/01/01'}};
 rpc.mockResolvedValueOnce({...result,chart:{...result.chart,aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:90,delta:0.75}]}]}});
 view.rerender(<Component chart={next}/>);
 expect(screen.queryByRole('table',{name:label})).toBeNull();
 await waitFor(()=>expect(screen.getByRole('table',{name:label})).toHaveTextContent('0.750'));
 await act(async()=>finish(result));
 expect(screen.getByRole('table',{name:label})).toHaveTextContent('0.750');
});

it('小限摘要按年、月、日切换并保留可选起算点',async()=>{
 render(<AstroProfectionOriginalPanel chart={chart}/>);
 await screen.findByRole('table',{name:'小限对本命相位'});
 const tabs=screen.getByRole('tablist',{name:'小限推进粒度'});
 expect(within(tabs).getByRole('tab',{name:'年'})).toHaveAttribute('aria-selected','true');
 const year=within(tabs).getByRole('tab',{name:'年'});year.focus();fireEvent.keyDown(year,{key:'ArrowRight'});
 const month=within(tabs).getByRole('tab',{name:'月'});
 await waitFor(()=>expect(month).toHaveFocus());
 expect(month).toHaveAttribute('aria-selected','true');
 const summary=screen.getByRole('tabpanel',{name:/小限摘要/});
 expect(month.getAttribute('aria-controls')).toBe(summary.id);
 expect(summary.getAttribute('aria-labelledby')?.split(' ')).toContain(month.id);
 expect(screen.getByRole('tabpanel',{name:/小限摘要/})).toHaveTextContent('月小限');
 chooseSelectValue('小限起算点','moon');
 expect(screen.getByRole('tabpanel',{name:/小限摘要/})).toHaveTextContent('自月亮');
});


it.each(panels)('$name 同一命主换计算口径时保留旧结果并提示，失败后可重试',async ({name,label,Component})=>{
 let reject!:(reason:Error)=>void;
 rpc.mockResolvedValueOnce(result).mockImplementationOnce(()=>new Promise((_,fail)=>{reject=fail;}));
 const view=render(<Component chart={chart}/>);
 await screen.findByRole('table',{name:label});
 const revised={...chart,params:{...chart.params,hsys:1}};
 view.rerender(<Component chart={revised}/>);
 expect(screen.getByRole('status')).toHaveTextContent('更新中');
 expect(screen.getByRole('table',{name:label})).toHaveTextContent('0.125');
 await act(async()=>reject(new Error('网络中断')));
 expect(screen.getByRole('alert')).toHaveTextContent('网络中断');
 expect(screen.getByRole('alert')).toHaveTextContent('上次结果');
 rpc.mockResolvedValueOnce({...result,chart:{...result.chart,aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:90,delta:0.5}]}]}});
 fireEvent.click(screen.getByRole('button',{name:'确定'}));
 await waitFor(()=>expect(screen.getByRole('table',{name:label})).toHaveTextContent('0.500'));
});

it.each(panels)('$name 拒绝不完整响应并允许重新计算',async ({name,Component})=>{
 rpc.mockResolvedValueOnce({chart:{}});
 render(<Component chart={chart}/>);
 expect(await screen.findByRole('alert')).toHaveTextContent('缺少星体位置');
 expect(screen.queryByText('双盘')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'确定'}));
 expect(await screen.findByText('双盘')).toBeInTheDocument();
});

it('小限粒度支持方向键切换，且不重复请求本命推算',async()=>{
 render(<AstroProfectionOriginalPanel chart={chart}/>);
 await screen.findByRole('table',{name:'小限对本命相位'});
 const annual=screen.getByRole('tab',{name:'年'});
 annual.focus();fireEvent.keyDown(annual,{key:'ArrowRight'});
 await waitFor(()=>expect(screen.getByRole('tab',{name:'月'})).toHaveFocus());
 expect(screen.getByRole('tab',{name:'月'})).toHaveAttribute('aria-selected','true');
 expect(rpc).toHaveBeenCalledTimes(1);
});


it('无效相位数值不会显示为零',async()=>{
 rpc.mockResolvedValueOnce({...result,chart:{...result.chart,aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:null,delta:null}]}]}});
 render(<AstroSolarArcOriginalPanel chart={chart}/>);
 const table=await screen.findByRole('table',{name:'太阳弧对本命相位'});
 expect(within(table).getAllByText('—')).toHaveLength(2);
 expect(table).not.toHaveTextContent('0.000');
});
