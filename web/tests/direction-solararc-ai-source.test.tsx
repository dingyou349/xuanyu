import {setTimedYear} from './helpers/timedPredictive';
import React from 'react';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AstroSolarArcOriginalPanel} from '../src/direction/AstroSolarArcOriginalPanel';
import {AstroTrueSolarArcTransitPanel} from '../src/direction/AstroTrueSolarArcTransitPanel';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import {sourceSignature} from '../src/ai/sourceIdentity';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=>null}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));
const chart:any={kind:'astrology',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{objects:[{id:'Sun',lon:280},{id:'Moon',lon:320},{id:'Asc',lon:15}],houses:[]}}};
const payload=(date:string)=>({date,chart:{objects:[{id:'Sun',lon:305}],aspects:[]},
 natalChart:{chart:chart.result.chart},lots:[]});
beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();rpc.mockReset()});
afterEach(()=>__resetTechniqueSnapshots());

it('太阳弧页面快照沿用参考端的时分秒、经纬度文本与初始时间轴类型',async()=>{
 const source={...chart,params:{...chart.params,lat:30,lon:120},result:{...chart.result,params:{...chart.params}}};
 rpc.mockResolvedValue(payload('2026-10-31 12:00'));
 render(<AstroSolarArcOriginalPanel chart={source}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('solararc',source)).not.toBeNull());
 const text=resolveTechniqueSnapshotForChart('solararc',source)!.content;
 expect(text).toMatch(/推运时间：\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/);
 expect(text).toContain('推运经纬度：120e00 30n00');
 expect(text).toContain('时间步进：y');
});

it('太阳弧换目标和换盘期间不交付旧快照，迟到响应不能覆盖新盘',async()=>{
 let finishOld!:(value:any)=>void;
 rpc.mockResolvedValueOnce(payload('2026-10-31 12:00'))
  .mockImplementationOnce(()=>new Promise(resolve=>{finishOld=resolve}))
  .mockResolvedValueOnce(payload('2027-01-01 12:00'));
 const view=render(<AstroSolarArcOriginalPanel chart={chart}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('solararc',chart)?.meta?.sourceSignature).toBe(sourceSignature(chart)));
 const previous=loadTechniqueSnapshot('solararc')?.content;
 setTimedYear('太阳弧',2027);
 await waitFor(()=>expect(finishOld).toBeTypeOf('function'));
 expect(resolveTechniqueSnapshotForChart('solararc',chart)).toBeNull();
 expect(loadTechniqueSnapshot('solararc')?.content).toBe(previous);
 const other={...chart,params:{...chart.params,lon:'121e00'}};
 view.rerender(<AstroSolarArcOriginalPanel chart={other}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('solararc',other)?.meta?.sourceSignature).toBe(sourceSignature(other)));
 const fresh=loadTechniqueSnapshot('solararc')?.content;
 await act(async()=>finishOld(payload('2027-01-01 12:00')));
 expect(loadTechniqueSnapshot('solararc')?.content).toBe(fresh);
 expect(resolveTechniqueSnapshotForChart('solararc',chart)).toBeNull();
});

it('备用太阳弧面板重算期间不可把旧结果标为新设置，并绑定本命',async()=>{
 let finish!:(value:any)=>void;
 rpc.mockResolvedValueOnce(payload('2026-10-31 12:00'))
  .mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}));
 render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={chart.params} method="solar_arc"/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('solararc',chart)?.meta?.sourceSignature).toBe(sourceSignature(chart)));
 const previous=loadTechniqueSnapshot('solararc')?.content;
 fireEvent.change(screen.getByLabelText('太阳弧目标年龄'),{target:{value:'45'}});
 await waitFor(()=>expect(finish).toBeTypeOf('function'));
 expect(resolveTechniqueSnapshotForChart('solararc',chart)).toBeNull();
 expect(loadTechniqueSnapshot('solararc')?.content).toBe(previous);
 await act(async()=>finish(payload('2035-01-01 12:00')));
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('solararc',chart)).not.toBeNull());
});

it('备用太阳弧请求中输入无效容许度会停止等待，迟到结果不恢复',async()=>{
 let finish!:(value:any)=>void;
 rpc.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}));
 render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={chart.params} method="solar_arc"/>);
 await waitFor(()=>expect(finish).toBeTypeOf('function'));
 expect(screen.getByTestId('technique-skeleton')).toHaveAttribute('aria-busy','true');
 fireEvent.change(screen.getByLabelText('太阳弧行运相位容许度'),{target:{value:'11'}});
 expect(screen.getByRole('alert')).toHaveTextContent('相位容许度须在0–10°之间');
 expect(screen.queryByTestId('technique-skeleton')).toBeNull();
 await act(async()=>finish(payload('2026-10-31 12:00')));
 expect(resolveTechniqueSnapshotForChart('solararc',chart)).toBeNull();
 expect(screen.queryByTestId('technique-skeleton')).toBeNull();
});
