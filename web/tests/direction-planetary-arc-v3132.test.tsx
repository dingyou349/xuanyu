import {chooseSelectValue} from './helpers/select';
import React from 'react';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {beforeEach,expect,it,vi} from 'vitest';
import {AstroPlanetaryArcNativePanel} from '../src/direction/AstroPlanetaryArcNativePanel';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=> <div>双盘</div>}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));

const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{objects:[{id:'Sun',lon:10},{id:'Moon',lon:70}],houses},lots:[]}};
const result={date:'2026-01-01 12:00:00',arcSource:'Moon',
 chart:{objects:[{id:'Sun',lon:20},{id:'Moon',lon:80}],aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:90,delta:0.125}]}]},
 natalChart:{chart:chart.result.chart},lots:[]};

beforeEach(()=>{localStorage.clear();rpc.mockReset().mockResolvedValue(result);});

it('桌面显示时间、设置和真实相位表，分项日期在时间弹层内即时生效',async()=>{
 render(<AstroPlanetaryArcNativePanel chart={chart}/>);
 const side=screen.getByLabelText('行星弧向运');
 expect(within(side).getByRole('heading',{name:'行星弧'})).toBeInTheDocument();
 expect(screen.queryByLabelText('行星弧目标年份')).toBeNull();
 const table=await within(side).findByRole('table',{name:'行星弧向运对本命相位'});
 expect(table).toHaveTextContent('太阳');
 expect(table).toHaveTextContent('月亮');
 expect(table).toHaveTextContent('0.125');
 fireEvent.click(within(side).getByRole('button',{name:'行星弧时间选择'}));
 const editor=screen.getByRole('dialog',{name:'行星弧时间编辑器'});
 const year=within(editor).getByLabelText('年份');
 fireEvent.change(year,{target:{value:'2030'}});fireEvent.blur(year);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
  method:'planetary_arc',params:expect.objectContaining({targetDate:expect.stringMatching(/^2030-/)})
 })));
});


it('同一本命重算或失败时标明旧结果，重试成功后显示新相位',async()=>{
 let reject!:(reason:Error)=>void;
 rpc.mockResolvedValueOnce(result).mockImplementationOnce(()=>new Promise((_,fail)=>{reject=fail;}));
 render(<AstroPlanetaryArcNativePanel chart={chart}/>);
 await screen.findByRole('table',{name:'行星弧向运对本命相位'});
 chooseSelectValue('弧源天体','Mars');
 expect(screen.getByRole('status')).toHaveTextContent('更新中');
 expect(screen.getByRole('table',{name:'行星弧向运对本命相位'})).toHaveTextContent('0.125');
 await act(async()=>reject(new Error('请求失败')));
 expect(screen.getByRole('alert')).toHaveTextContent('请求失败');
 expect(screen.getByRole('alert')).toHaveTextContent('上次结果');
 rpc.mockResolvedValueOnce({...result,arcSource:'Mars',chart:{...result.chart,aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:90,delta:0.5}]}]}});
 fireEvent.click(screen.getByRole('button',{name:'确定'}));
 expect(screen.queryByRole('alert')).toBeNull();
 await waitFor(()=>expect(screen.getByRole('table',{name:'行星弧向运对本命相位'})).toHaveTextContent('0.500'));
});

it('切换本命立即隐藏旧盘与旧相位，迟到请求不能覆盖新结果',async()=>{
 let finishOld!:(value:typeof result)=>void;
 rpc.mockResolvedValueOnce(result).mockImplementationOnce(()=>new Promise(resolve=>{finishOld=resolve;}));
 const view=render(<AstroPlanetaryArcNativePanel chart={chart}/>);
 await screen.findByRole('table',{name:'行星弧向运对本命相位'});
 chooseSelectValue('弧源天体','Mars');
 await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(2));
 const next={...chart,params:{...chart.params,date:'1991/01/01'}};
 rpc.mockResolvedValueOnce({...result,chart:{...result.chart,aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:90,delta:0.75}]}]}});
 view.rerender(<AstroPlanetaryArcNativePanel chart={next}/>);
 expect(screen.queryByRole('table',{name:'行星弧向运对本命相位'})).toBeNull();
 await waitFor(()=>expect(screen.getByRole('table',{name:'行星弧向运对本命相位'})).toHaveTextContent('0.750'));
 await act(async()=>finishOld(result));
 expect(screen.getByRole('table',{name:'行星弧向运对本命相位'})).toHaveTextContent('0.750');
});


it('触发按钮保留焦点时可用 Escape 关闭时间弹层',()=>{
 render(<AstroPlanetaryArcNativePanel chart={chart}/>);
 const trigger=screen.getByRole('button',{name:'行星弧时间选择'});
 trigger.focus();fireEvent.click(trigger);
 expect(screen.getByRole('dialog',{name:'行星弧时间编辑器'})).toBeInTheDocument();
 fireEvent.keyDown(trigger,{key:'Escape'});
 expect(screen.queryByRole('dialog',{name:'行星弧时间编辑器'})).toBeNull();
 expect(trigger).toHaveFocus();
});
