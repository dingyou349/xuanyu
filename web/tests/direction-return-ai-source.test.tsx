import React from 'react';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AstroSolarLunarReturnOriginalPanel} from '../src/direction/AstroSolarLunarReturnOriginalPanel';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshot} from '../src/ai/techniqueSnapshots';
import {sourceSignature} from '../src/ai/sourceIdentity';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
const chart:any={kind:'astrology',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{objects:[{id:'Sun',lon:280,sign:'Capricorn',signlon:10},{id:'Moon',lon:320,sign:'Aquarius',signlon:20}],houses:[]}}};
const result=(year:number)=>({date:`${year}-01-01 12:00:00`,pos:{lat:30,lon:120},
 chart:{objects:[{id:'Sun',lon:280,sign:'Capricorn',signlon:10}],aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:60,delta:0.125}]}]},
 dirParams:{date:`${year}-01-01`,time:'12:00:00',zone:'+08:00'},
 dirChart:{chart:{objects:[{id:'Sun',lon:280,sign:'Capricorn',signlon:10}],houses:[]},lots:[]}});
beforeEach(()=>{localStorage.clear();sessionStorage.clear();__resetTechniqueSnapshots();rpc.mockReset()});
afterEach(()=>__resetTechniqueSnapshots());

it.each(['solar','lunar'] as const)('%s 返照保存真实盘、相位和来源，目标变化与失败期间旧盘可看但不能交给 AI',async type=>{
 let fail!:(error:Error)=>void;
 rpc.mockResolvedValueOnce(result(2026)).mockImplementationOnce(()=>new Promise((_resolve,reject)=>{fail=reject})).mockResolvedValueOnce(result(2027));
 render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
 await screen.findAllByText(/2026-01-01 12:00:00/);
 const key=`${type}return`;
 await waitFor(()=>expect(resolveTechniqueSnapshot(key)?.meta?.sourceSignature).toBe(sourceSignature(chart)));
 const previous=loadTechniqueSnapshot(key)?.content;
 expect(previous).toContain('推运时间：2026-01-01 12:00:00');
 expect(previous).toContain('误差0.125');
 expect(previous).toContain('相位容许度：1');
 fireEvent.change(screen.getByLabelText('返照目标日期'),{target:{value:'2027-01-01'}});
 await waitFor(()=>expect(fail).toBeTypeOf('function'));
 expect(screen.getAllByText(/2026-01-01 12:00:00/).length).toBeGreaterThan(0);
 expect(resolveTechniqueSnapshot(key)).toBeNull();
 expect(loadTechniqueSnapshot(key)?.content).toBe(previous);
 await act(async()=>fail(new Error('返照服务失败')));
 expect(await screen.findByText(/返照服务失败/)).toBeTruthy();
 expect(resolveTechniqueSnapshot(key)).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'提交返照设置'}));
 await waitFor(()=>expect(resolveTechniqueSnapshot(key)?.content).toContain('推运时间：2027-01-01 12:00:00'));
});

it.each(['solar','lunar'] as const)('%s 返照旧命盘迟到结果不会覆盖新来源',async type=>{
 let finishOld!:(value:any)=>void;
 rpc.mockImplementationOnce(()=>new Promise(resolve=>{finishOld=resolve})).mockResolvedValueOnce(result(2027));
 const view=render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
 await waitFor(()=>expect(finishOld).toBeTypeOf('function'));
 const other={...chart,params:{...chart.params,lon:'121e00'}};
 view.rerender(<AstroSolarLunarReturnOriginalPanel type={type} chart={other}/>);
 const key=`${type}return`;
 await waitFor(()=>expect(resolveTechniqueSnapshot(key)?.meta?.sourceSignature).toBe(sourceSignature(other)));
 await act(async()=>finishOld(result(2026)));
 expect(resolveTechniqueSnapshot(key)?.content).toContain('推运时间：2027-01-01 12:00:00');
 view.rerender(<AstroSolarLunarReturnOriginalPanel type={type} chart={other} chartParams={{...other.params,date:'1991/01/01'}}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshot(key)).toBeNull());
});
