import React from 'react';
import {act,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {WesternTimeLordsPanel} from '../src/components/result/WesternTimeLordsPanel';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshot,setDirectionSnapshotSource} from '../src/ai/techniqueSnapshots';
import {sourceSignature} from '../src/ai/sourceIdentity';
import {__resetAiSnapshots,collectMountedAiSnapshots} from '../src/ai/snapshotRegistry';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:rpc}));
const rulers=['Sun','Venus','Mercury','Moon','Saturn','Jupiter','Mars','North Node','South Node'];
const periods=(year:number)=>rulers.map(id=>({mainDirect:id,subDirect:[{subDirect:id,date:`${year}-01-01`}]}));
const chart:any={kind:'astrology',name:'甲',params:{date:'1990-01-01',time:'12:00:00',zone:'+08:00',lon:120,lat:30},
 result:{chart:{date:{jd:2447892,utcoffset:'+08:00'},isDiurnal:true,objects:[{id:'Sun',lon:280}]}}};
beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();__resetAiSnapshots();rpc.mockReset()});
afterEach(()=>{__resetTechniqueSnapshots();__resetAiSnapshots()});

it('星运法达挂载快照只属于当前计算，旧来源失效不能清除新记录',async()=>{
 const old={...chart,calculationId:'old'},current={...chart,calculationId:'current'};
 setDirectionSnapshotSource(current);
 rpc.mockResolvedValueOnce({ResultCode:0,completeWesternTimingAvailable:false,Result:periods(2000)});
 render(<WesternTimeLordsPanel chart={current} initialMethod="firdaria" autoCalculate/>);
 await waitFor(()=>expect(resolveTechniqueSnapshot('firdaria')?.meta?.sourceSignature).toBe(sourceSignature(current)));
 expect(collectMountedAiSnapshots(sourceSignature(current)).some(snapshot=>snapshot.id==='western.timelords')).toBe(true);
 rpc.mockReturnValueOnce(new Promise(()=>{}));
 render(<WesternTimeLordsPanel chart={old} initialMethod="firdaria" autoCalculate/>);
 expect(resolveTechniqueSnapshot('firdaria')?.meta?.sourceSignature).toBe(sourceSignature(current));
});

it('法达快照以实际排盘回包中的度分坐标和出生时间为准',async()=>{
 rpc.mockResolvedValueOnce({ResultCode:0,completeWesternTimingAvailable:false,Result:periods(1990)});
 const actual={...chart,result:{...chart.result,params:{birth:'1990-01-01 12:00:00',zone:'+08:00',lon:'120e00',lat:'30n00'}}};
 render(<WesternTimeLordsPanel chart={actual} initialMethod="firdaria" autoCalculate/>);
 await screen.findAllByText('1990-01-01');
 await waitFor(()=>expect(resolveTechniqueSnapshot('firdaria')?.content).toContain('经纬度：120e00 30n00'));
 expect(resolveTechniqueSnapshot('firdaria')?.content).toContain('出生时间：1990-01-01 12:00:00');
});

it('同一时刻换地点也会隐藏旧法达并重算，旧快照不能冒充新命盘',async()=>{
 let finish!:(value:any)=>void;
 rpc.mockResolvedValueOnce({ResultCode:0,completeWesternTimingAvailable:false,Result:periods(1990)})
  .mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}));
 const view=render(<WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate/>);
 await screen.findAllByText('1990-01-01');
 await waitFor(()=>expect(resolveTechniqueSnapshot('firdaria')?.meta?.sourceSignature).toBe(sourceSignature(chart)));
 const previous=loadTechniqueSnapshot('firdaria')?.content;
 const other={...chart,name:'乙',params:{...chart.params,lon:121}};
 view.rerender(<WesternTimeLordsPanel chart={other} initialMethod="firdaria" autoCalculate/>);
 await waitFor(()=>expect(finish).toBeTypeOf('function'));
 expect(screen.queryAllByText('1990-01-01')).toHaveLength(0);
 expect(loadTechniqueSnapshot('firdaria')?.content).toBe(previous);
 expect(resolveTechniqueSnapshot('firdaria')).toBeNull();
 await act(async()=>finish({ResultCode:0,completeWesternTimingAvailable:false,Result:periods(2000)}));
 await screen.findAllByText('2000-01-01');
 await waitFor(()=>expect(resolveTechniqueSnapshot('firdaria')?.meta?.sourceSignature).toBe(sourceSignature(other)));
});

it('换盘失败时保留旧记录但不让 AI 使用',async()=>{
 rpc.mockResolvedValueOnce({ResultCode:0,completeWesternTimingAvailable:false,Result:periods(1990)})
  .mockRejectedValueOnce(new Error('法达服务失败'));
 const view=render(<WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate/>);
 await screen.findAllByText('1990-01-01');
 await waitFor(()=>expect(resolveTechniqueSnapshot('firdaria')).not.toBeNull());
 const previous=loadTechniqueSnapshot('firdaria')?.content;
 const other={...chart,params:{...chart.params,lon:121}};
 view.rerender(<WesternTimeLordsPanel chart={other} initialMethod="firdaria" autoCalculate/>);
 expect(await screen.findByText(/法达服务失败/)).toBeTruthy();
 expect(screen.queryAllByText('1990-01-01')).toHaveLength(0);
 expect(loadTechniqueSnapshot('firdaria')?.content).toBe(previous);
 expect(resolveTechniqueSnapshot('firdaria')).toBeNull();
});

it('旧命盘请求迟到不会覆盖新命盘的法达结果和快照',async()=>{
 let finishOld!:(value:any)=>void;
 rpc.mockImplementationOnce(()=>new Promise(resolve=>{finishOld=resolve}))
  .mockResolvedValueOnce({ResultCode:0,completeWesternTimingAvailable:false,Result:periods(2000)});
 const view=render(<WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate/>);
 await waitFor(()=>expect(finishOld).toBeTypeOf('function'));
 const other={...chart,params:{...chart.params,lon:121}};
 view.rerender(<WesternTimeLordsPanel chart={other} initialMethod="firdaria" autoCalculate/>);
 await screen.findAllByText('2000-01-01');
 await act(async()=>finishOld({ResultCode:0,completeWesternTimingAvailable:false,Result:periods(1990)}));
 expect(screen.queryAllByText('1990-01-01')).toHaveLength(0);
 expect(resolveTechniqueSnapshot('firdaria')?.meta?.sourceSignature).toBe(sourceSignature(other));
});
