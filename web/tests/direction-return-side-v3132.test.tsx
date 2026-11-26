import React from 'react';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {beforeEach,expect,it,vi} from 'vitest';
import {AstroSolarLunarReturnOriginalPanel} from '../src/direction/AstroSolarLunarReturnOriginalPanel';
import {chooseSelectValue} from './helpers/select';

const rpc=vi.hoisted(()=>vi.fn());
const invalidate=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/techniqueSnapshots',()=>({saveTechniqueSnapshot:vi.fn(),invalidateTechniqueSnapshot:invalidate}));
vi.mock('../src/renderers/AstroWheel',()=>({AstroWheel:({chartData}:any)=><div data-testid="return-wheel">{chartData?.result?.chart?.objects?.[0]?.lon}</div>}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=> <div>返照对比盘</div>,returnComparisonSource:()=>({objects:[]})}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));

const natal={kind:'astrology',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{objects:[{id:'Sun',lon:280},{id:'Moon',lon:320}],houses:[]}}};
const result=(lon=281,delta=0.125)=>({date:'2026-01-01 12:00:00',pos:{lat:30,lon:120},
 chart:{objects:[{id:'Sun',lon}],aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:90,delta}]}]},
 dirParams:{date:'2026-01-01',time:'12:00:00',zone:'+08:00'},
 dirChart:{chart:{objects:[{id:'Sun',lon}],houses:[]},lots:[]}});
beforeEach(()=>{localStorage.clear();sessionStorage.clear();rpc.mockReset().mockResolvedValue({...result(),secLuneReturn:result(282,0.25)});invalidate.mockClear();});

it.each([['solar','太阳返照'],['lunar','月亮返照']] as const)('%s 返照右栏显示真实相位和对应盘式',async(type,name)=>{
 render(<AstroSolarLunarReturnOriginalPanel type={type} chart={natal}/>);
 const side=screen.getByRole('region',{name:`${name}设置与相位`});
 expect(within(side).getByRole('heading',{name})).toBeInTheDocument();
 expect(screen.queryByLabelText('返照分项日期')).toBeNull();
 const trigger=within(side).getByRole('button',{name:`${name}时间选择`});
 expect(trigger.textContent).toMatch(type==='solar'?/\d{4} 年/:/\d{4}-\d{2}/);
 const table=await within(side).findByRole('table',{name:'真实返照本命相位'});
 expect(table).toHaveTextContent('太阳');expect(table).toHaveTextContent('月亮');expect(table).toHaveTextContent('0.125');
 const view=within(side).getByRole('combobox',{name:'返照显示'}),inverse=within(side).getByLabelText('双盘内外圈');
 expect(view).toHaveAttribute('data-value','singlechart');expect(inverse).toBeDisabled();
 chooseSelectValue('返照显示','doublechart');
 expect(inverse).toBeEnabled();expect(screen.getByText('返照对比盘')).toBeInTheDocument();
 if(type==='lunar'){
  chooseSelectValue('返照显示','secdoublechart');
  expect(inverse).toBeEnabled();expect(screen.getByText('返照对比盘')).toBeInTheDocument();
  chooseSelectValue('返照显示','secsinglechart');
  expect(inverse).toBeDisabled();expect(screen.getByTestId('return-wheel')).toHaveTextContent('282');
 }
});

it.each([['solar','太阳返照'],['lunar','月亮返照']] as const)('%s 返照时间弹层保留时区与所需日期精度',async(type,name)=>{
 render(<AstroSolarLunarReturnOriginalPanel type={type} chart={natal}/>);
 await screen.findByRole('table',{name:'真实返照本命相位'});
 fireEvent.click(screen.getByRole('button',{name:`${name}时间选择`}));
 const editor=screen.getByRole('dialog',{name:`${name}时间编辑器`});
 expect(within(editor).getByRole('combobox',{name:'时区'})).toBeInTheDocument();
 expect(within(editor).queryByRole('combobox',{name:'日期'})).toBeNull();
 expect(within(editor).queryByRole('combobox',{name:'小时'})).toBeNull();
 if(type==='solar')expect(within(editor).queryByRole('combobox',{name:'月份'})).toBeNull();
 else expect(within(editor).getByRole('combobox',{name:'月份'})).toBeInTheDocument();
 const year=within(editor).getByLabelText('年份');
 fireEvent.change(year,{target:{value:'2030'}});fireEvent.blur(year);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'solar_lunar_return',params:expect.objectContaining({returnType:type,targetDate:expect.stringMatching(/^2030\//),returnZone:'+08:00'})})));
});

it('同一命主设置重算保留并标明旧返照，换命主时隐藏且忽略迟到结果',async()=>{
 let finish!:(value:ReturnType<typeof result>)=>void;
 rpc.mockResolvedValueOnce(result()).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
 const view=render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal}/>);
 await screen.findByRole('table',{name:'真实返照本命相位'});
 const revised={...natal,params:{...natal.params,hsys:1}};
 view.rerender(<AstroSolarLunarReturnOriginalPanel type="solar" chart={revised}/>);
 expect(screen.getByRole('status')).toHaveTextContent('更新中');
 expect(screen.getByRole('table',{name:'真实返照本命相位'})).toHaveTextContent('0.125');
 expect(invalidate).toHaveBeenCalled();
 const other={...natal,params:{...natal.params,date:'1991/02/03'}};
 rpc.mockResolvedValueOnce(result(290,0.75));
 view.rerender(<AstroSolarLunarReturnOriginalPanel type="solar" chart={other}/>);
 expect(screen.queryByRole('table',{name:'真实返照本命相位'})).toBeNull();
 await waitFor(()=>expect(screen.getByRole('table',{name:'真实返照本命相位'})).toHaveTextContent('0.750'));
 await act(async()=>finish(result()));
 expect(screen.getByRole('table',{name:'真实返照本命相位'})).toHaveTextContent('0.750');
});
