import React from 'react';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {beforeEach,expect,it,vi} from 'vitest';
import {AstroGivenYearOriginalPanel} from '../src/direction/AstroGivenYearOriginalPanel';
import {chooseSelectValue} from './helpers/select';

const rpc=vi.hoisted(()=>vi.fn());
const invalidate=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/techniqueSnapshots',()=>({saveTechniqueSnapshot:vi.fn(),invalidateTechniqueSnapshot:invalidate}));
vi.mock('../src/renderers/AstroWheel',()=>({AstroWheel:()=> <div>单盘</div>}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=> <div>对比轮盘</div>}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));

const chart={kind:'astrology',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{objects:[{id:'Sun',lon:280},{id:'Moon',lon:320}],houses:[]}}};
const result=(delta=0.125)=>({date:'2026-01-01 12:00:00',pos:{lat:30,lon:120},
 chart:{objects:[{id:'Sun',lon:281}],aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:90,delta}]}]},
 dirParams:{zone:'+08:00'},dirChart:{chart:{objects:[{id:'Sun',lon:281}],houses:[]},lots:[]}});
beforeEach(()=>{localStorage.clear();rpc.mockReset().mockResolvedValue(result());invalidate.mockClear();});

it('流年盘下独立呈现时间，右栏保留盘式和真实返回的相位',async()=>{
 render(<AstroGivenYearOriginalPanel chart={chart}/>);
 const side=screen.getByRole('region',{name:'流年设置与相位'});
 expect(within(side).getByRole('heading',{name:'流年法'})).toBeInTheDocument();
 expect(screen.queryByLabelText('流年纪元年份')).toBeNull();
 const table=await within(side).findByRole('table',{name:'流年本命相位'});
 const timebar=screen.getByRole('region',{name:'流年时间条'});
 expect(screen.getByText('对比轮盘').compareDocumentPosition(timebar)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
 expect(within(timebar).getByRole('button',{name:'流年时间选择'})).toBeVisible();
 expect(within(side).queryByRole('button',{name:'流年时间选择'})).toBeNull();
 expect(table).toHaveTextContent('太阳');expect(table).toHaveTextContent('月亮');expect(table).toHaveTextContent('0.125');
 const view=within(side).getByRole('combobox',{name:'流年显示'});
 const inverse=within(side).getByRole('combobox',{name:'流年双盘内外圈'});
 expect(view).toHaveAttribute('data-value','doublechart');expect(inverse).toBeEnabled();
 chooseSelectValue('流年显示','singlechart');
 expect(inverse).toBeDisabled();expect(screen.getByText('单盘')).toBeInTheDocument();
 chooseSelectValue('流年显示','doublechart');
 expect(inverse).toBeEnabled();expect(screen.getByText('对比轮盘')).toBeInTheDocument();
});

it('时间弹层的年份修改按当前时区立即重新计算',async()=>{
 render(<AstroGivenYearOriginalPanel chart={chart}/>);
 await screen.findByRole('table',{name:'流年本命相位'});
 fireEvent.click(screen.getByRole('button',{name:'流年时间选择'}));
 const editor=screen.getByRole('dialog',{name:'流年时间编辑器'});
 const year=within(editor).getByLabelText('年份');
 fireEvent.change(year,{target:{value:'2030'}});fireEvent.blur(year);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
  method:'transits',params:expect.objectContaining({datetime:expect.stringMatching(/^2030-/),dirZone:'+08:00'})
 })));
});

it('同一命主换计算口径保留并标明旧盘，换命主立即隐藏并忽略迟到响应',async()=>{
 let finish!:(value:ReturnType<typeof result>)=>void;
 rpc.mockResolvedValueOnce(result()).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
 const view=render(<AstroGivenYearOriginalPanel chart={chart}/>);
 await screen.findByRole('table',{name:'流年本命相位'});
 const revised={...chart,params:{...chart.params,hsys:1}};
 view.rerender(<AstroGivenYearOriginalPanel chart={revised}/>);
 expect(screen.getByRole('status')).toHaveTextContent('更新中');
 expect(screen.getByRole('table',{name:'流年本命相位'})).toHaveTextContent('0.125');
 expect(invalidate).toHaveBeenCalled();
 const other={...chart,params:{...chart.params,date:'1991/02/03'}};
 rpc.mockResolvedValueOnce(result(0.75));
 view.rerender(<AstroGivenYearOriginalPanel chart={other}/>);
 expect(screen.queryByRole('table',{name:'流年本命相位'})).toBeNull();
 await waitFor(()=>expect(screen.getByRole('table',{name:'流年本命相位'})).toHaveTextContent('0.750'));
 await act(async()=>finish(result()));
 expect(screen.getByRole('table',{name:'流年本命相位'})).toHaveTextContent('0.750');
});
