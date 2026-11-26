import {chooseSelectValue} from './helpers/select';
import {setTimedYear,selectProfectionGrain} from './helpers/timedPredictive';
import React from 'react';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AstroProfectionOriginalPanel} from '../src/direction/AstroProfectionOriginalPanel';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshot} from '../src/ai/techniqueSnapshots';
import {sourceSignature} from '../src/ai/sourceIdentity';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
const chart:any={kind:'astrology',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',hsys:1,zodiacal:0},
 result:{chart:{isDiurnal:true,objects:[{id:'Sun',lon:280},{id:'Moon',lon:320},{id:'Asc',lon:15},{id:'MC',lon:290},{id:'Pars Fortuna',lon:80}],houses:[]}}};
const result=(lon:number)=>({date:'2026-10-30 12:00',chart:{objects:[{id:'Sun',lon}],aspects:[]},lots:[]});
beforeEach(()=>{localStorage.clear();sessionStorage.clear();__resetTechniqueSnapshots();rpc.mockReset()});
afterEach(()=>__resetTechniqueSnapshots());

it('实际小限快照覆盖全部粒度和起点，并绑定本命来源',async()=>{
 rpc.mockResolvedValue(result(305));
 render(<AstroProfectionOriginalPanel chart={chart}/>);
 await screen.findByRole('img',{name:/小限双盘/});
 const grains=[['y','年'],['m','月'],['d','日']];
 const starts=[['asc','上升'],['sect','区分光'],['fortune','福点'],['moon','月亮'],['mc','天顶']];
 for(const [grain,grainLabel] of grains)for(const [start,startLabel] of starts){
  selectProfectionGrain(grain);
  chooseSelectValue('小限起算点',start);
  await waitFor(()=>{
   const snapshot=resolveTechniqueSnapshot('profection');
   expect(snapshot?.meta).toMatchObject({grain,start,sourceSignature:sourceSignature(chart)});
   expect(snapshot?.content).toContain(`${grainLabel}小限（自${startLabel}）`);
  });
 }
 expect(rpc).toHaveBeenCalledTimes(1);
});

it('目标变动时阻止旧快照挂载；失败保留原记录，重试成功才恢复',async()=>{
 let fail!:(error:Error)=>void;
 rpc.mockResolvedValueOnce(result(305)).mockImplementationOnce(()=>new Promise((_resolve,reject)=>{fail=reject})).mockResolvedValueOnce(result(306));
 render(<AstroProfectionOriginalPanel chart={chart}/>);
 await screen.findByRole('img',{name:/小限双盘/});
 await waitFor(()=>expect(resolveTechniqueSnapshot('profection')).not.toBeNull());
 const previous=loadTechniqueSnapshot('profection')?.content;
 setTimedYear('小限',2027);
 await waitFor(()=>expect(fail).toBeTypeOf('function'));
 expect(resolveTechniqueSnapshot('profection')).toBeNull();
 expect(loadTechniqueSnapshot('profection')?.content).toBe(previous);
 await act(async()=>fail(new Error('小限服务失败')));
 expect(await screen.findByText(/小限服务失败/)).toBeTruthy();
 expect(resolveTechniqueSnapshot('profection')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'确定'}));
 await waitFor(()=>expect(resolveTechniqueSnapshot('profection')?.meta).toMatchObject({target:expect.stringMatching(/^2027-/),sourceSignature:sourceSignature(chart)}));
});

it('换命盘时旧请求迟到不能覆盖新结果；未重排的出生资料也不能使用快照',async()=>{
 let finishOld!:(value:any)=>void;
 rpc.mockImplementationOnce(()=>new Promise(resolve=>{finishOld=resolve})).mockResolvedValueOnce(result(306));
 const view=render(<AstroProfectionOriginalPanel chart={chart}/>);
 await waitFor(()=>expect(finishOld).toBeTypeOf('function'));
 const other={...chart,params:{...chart.params,lon:'121e00'}};
 view.rerender(<AstroProfectionOriginalPanel chart={other}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshot('profection')?.meta?.sourceSignature).toBe(sourceSignature(other)));
 const fresh=resolveTechniqueSnapshot('profection')?.content;
 await act(async()=>finishOld(result(305)));
 expect(resolveTechniqueSnapshot('profection')?.content).toBe(fresh);
 view.rerender(<AstroProfectionOriginalPanel chart={other} chartParams={{...other.params,date:'1991/01/01'}}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshot('profection')).toBeNull());
 expect(screen.queryByRole('img',{name:/小限双盘/})).toBeNull();
});
