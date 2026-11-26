import React from 'react';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AstroEphemerisOriginalPanel} from '../src/direction/AstroEphemerisOriginalPanel';
import {sourceSignature} from '../src/ai/sourceIdentity';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshot,resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import {setClassicalChartGlobal} from '../src/renderers/astroClassical/classicalChartGlobals.js';
import {buildEphemerisSnapshotText} from '../src/ai/original/astro/ephemerisSnapshot';
import {natalChatObjFrom} from '../src/ai/original/predictive/panelAdapters';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:rpc}));
const chart:any={kind:'astrology',name:'甲',params:{date:'1990-01-01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects:[{id:'Sun',lon:280}]}}};
const view={start:'2026-03-01',end:'2026-03-05',tab:'事件' as const};
const result=(time:string)=>({ResultCode:0,Result:{params:{limits:{}},ingresses:[],stations:[],lunarPhases:[],eclipses:[{datetime:time,type:'lunar_eclipse',eclipseType:'total',sign:'Virgo',signlon:12,digit:13.8,band:'全'}],transitAspects:[],dailyPositions:[],riseSet:[],phenomena:[],heliacal:[]}});
beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();rpc.mockReset();setClassicalChartGlobal('eclipseTimeMode','max')});
afterEach(()=>__resetTechniqueSnapshots());

it('食时口径变化在取数期间使旧快照失效，成功后只交付当前命盘和新时刻',async()=>{
 let finish!:(value:any)=>void;
 rpc.mockResolvedValueOnce(result('2026-03-03 19:33:41')).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}));
 render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view}/>);
 await screen.findByText('2026-03-03 19:33:41');
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('ephemeris',chart)?.meta?.sourceSignature).toBe(sourceSignature(chart)));
 const old=loadTechniqueSnapshot('ephemeris')?.content;
 expect(old).toContain('2026-03-03 19:33:41');
 expect(resolveTechniqueSnapshotForChart('ephemeris',{...chart,params:{...chart.params,lon:'121e00'}})).toBeNull();
 act(()=>setClassicalChartGlobal('eclipseTimeMode','syzygy'));
 await waitFor(()=>expect(finish).toBeTypeOf('function'));
 expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
 expect(loadTechniqueSnapshot('ephemeris')?.content).toBe(old);
 await act(async()=>finish(result('2026-03-03 19:37:54')));
 await screen.findByText('2026-03-03 19:37:54');
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('ephemeris',chart)?.content).toContain('2026-03-03 19:37:54'));
 expect(resolveTechniqueSnapshot('ephemeris')?.content).not.toContain('2026-03-03 19:33:41');
});

it('切换区间失败、换盘及迟到请求都不能把旧星历交给 AI',async()=>{
 let finishOld!:(value:any)=>void;
 rpc.mockResolvedValueOnce(result('2026-03-03 19:33:41'))
  .mockImplementationOnce(()=>new Promise(resolve=>{finishOld=resolve}))
  .mockRejectedValueOnce(new Error('星历服务不可用'));
 const rendered=render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view}/>);
 await screen.findByText('2026-03-03 19:33:41');
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('ephemeris',chart)).not.toBeNull());
 fireEvent.change(screen.getByLabelText('星历开始日期'),{target:{value:'2026-03-02'}});
 await waitFor(()=>expect(finishOld).toBeTypeOf('function'));
 expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
 const other={...chart,params:{...chart.params,lon:'121e00'}};
 rendered.rerender(<AstroEphemerisOriginalPanel chart={other} chartParams={other.params} savedView={view}/>);
 expect(await screen.findByRole('alert')).toHaveTextContent('星历服务不可用');
 expect(resolveTechniqueSnapshotForChart('ephemeris',other)).toBeNull();
 await act(async()=>finishOld(result('2026-03-03 19:37:54')));
 expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
});

it('同参数手动刷新失败时不重新启用旧快照',async()=>{
 rpc.mockResolvedValueOnce(result('2026-03-03 19:33:41')).mockRejectedValueOnce(new Error('刷新失败'));
 render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view}/>);
 await screen.findByText('2026-03-03 19:33:41');
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('ephemeris',chart)).not.toBeNull());
 fireEvent.click(screen.getByRole('button',{name:'刷新星历'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('刷新失败');
 expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
});

it('AI 刷新重新请求当前设置，返回原始正文并以新结果替换快照',async()=>{
 let finish!:(value:any)=>void;
 const refreshed=result('2026-03-03 19:37:54');
 rpc.mockResolvedValueOnce(result('2026-03-03 19:33:41'))
  .mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}));
 render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view}/>);
 await screen.findByText('2026-03-03 19:33:41');
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('ephemeris',chart)).not.toBeNull());
 const detail={module:'ephemeris',snapshotText:''};
 act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
 await waitFor(()=>expect(finish).toBeTypeOf('function'));
 expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
 expect(rpc).toHaveBeenLastCalledWith('astroextra/ephemeris',expect.objectContaining({startDate:view.start,endDate:view.end,includeTransits:true}));
 await act(async()=>finish(refreshed));
 const expected=buildEphemerisSnapshotText(natalChatObjFrom(chart),{startDate:view.start,endDate:view.end,includeTransits:true},refreshed.Result);
 expect(detail.snapshotText).toBe(expected);
 expect(resolveTechniqueSnapshotForChart('ephemeris',chart)?.content).toBe(expected.trim());
 fireEvent.click(screen.getByRole('button',{name:'每日位置'}));
 expect(resolveTechniqueSnapshot('ephemeris')?.content).toBe(expected.trim());
});

it('不完整的刷新响应不能作为完整星历快照发布',async()=>{
 rpc.mockResolvedValueOnce(result('2026-03-03 19:33:41'))
  .mockResolvedValueOnce({ResultCode:0,Result:{ingresses:[{datetime:'partial',body:'Sun'}]}});
 render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view}/>);
 await screen.findByText('2026-03-03 19:33:41');
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('ephemeris',chart)).not.toBeNull());
 const detail={module:'ephemeris',snapshotText:''};
 await act(async()=>{window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));});
 expect(detail.snapshotText).toBe('');
 expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
});

it.each(['before','after'] as const)('手动刷新开始后，%s 返回的旧 AI 请求不能覆盖新结果',async(order)=>{
 let finishAI!:(value:any)=>void,finishManual!:(value:any)=>void;
 rpc.mockResolvedValueOnce(result('2026-03-03 19:33:41'))
  .mockImplementationOnce(()=>new Promise(resolve=>{finishAI=resolve}))
  .mockImplementationOnce(()=>new Promise(resolve=>{finishManual=resolve}));
 render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view}/>);
 await screen.findByText('2026-03-03 19:33:41');
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('ephemeris',chart)).not.toBeNull());
 const detail={module:'ephemeris',snapshotText:''};
 act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
 await waitFor(()=>expect(finishAI).toBeTypeOf('function'));
 fireEvent.click(screen.getByRole('button',{name:'刷新星历'}));
 await waitFor(()=>expect(finishManual).toBeTypeOf('function'));
 if(order==='before'){
  await act(async()=>finishAI(result('2026-03-03 19:37:54')));
  expect(detail.snapshotText).toBe('');
  expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
 }
 await act(async()=>finishManual(result('2026-03-04 10:00:00')));
 await screen.findByText('2026-03-04 10:00:00');
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('ephemeris',chart)?.content).toContain('2026-03-04 10:00:00'));
 if(order==='after')await act(async()=>finishAI(result('2026-03-03 19:37:54')));
 expect(detail.snapshotText).toBe('');
 expect(resolveTechniqueSnapshotForChart('ephemeris',chart)?.content).toContain('2026-03-04 10:00:00');
});

it('手动刷新失败后，迟到的旧 AI 请求不能恢复快照',async()=>{
 let finishAI!:(value:any)=>void,rejectManual!:(reason:Error)=>void;
 rpc.mockResolvedValueOnce(result('2026-03-03 19:33:41'))
  .mockImplementationOnce(()=>new Promise(resolve=>{finishAI=resolve}))
  .mockImplementationOnce(()=>new Promise((_,reject)=>{rejectManual=reject}));
 render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view}/>);
 await screen.findByText('2026-03-03 19:33:41');
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('ephemeris',chart)).not.toBeNull());
 const detail={module:'ephemeris',snapshotText:''};
 act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
 await waitFor(()=>expect(finishAI).toBeTypeOf('function'));
 fireEvent.click(screen.getByRole('button',{name:'刷新星历'}));
 await waitFor(()=>expect(rejectManual).toBeTypeOf('function'));
 await act(async()=>rejectManual(new Error('刷新失败')));
 expect(await screen.findByRole('alert')).toHaveTextContent('刷新失败');
 await act(async()=>finishAI(result('2026-03-03 19:37:54')));
 expect(detail.snapshotText).toBe('');
 expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
});

it('刷新失败或刷新后换盘时，不发布旧结果或恢复失效快照',async()=>{
 let finish!:(value:any)=>void;
 rpc.mockResolvedValueOnce(result('2026-03-03 19:33:41'))
  .mockRejectedValueOnce(new Error('刷新失败'))
  .mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}))
  .mockResolvedValueOnce(result('2026-03-04 10:00:00'));
 const rendered=render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view}/>);
 await screen.findByText('2026-03-03 19:33:41');
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('ephemeris',chart)).not.toBeNull());
 const failed={module:'ephemeris',snapshotText:''};
 act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:failed})));
 await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(2));
 await act(async()=>{});
 expect(failed.snapshotText).toBe('');
 expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'每日位置'}));
 expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
 const late={module:'ephemeris',snapshotText:''};
 act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:late})));
 await waitFor(()=>expect(finish).toBeTypeOf('function'));
 const other={...chart,params:{...chart.params,lon:'121e00'}};
 rendered.rerender(<AstroEphemerisOriginalPanel chart={other} chartParams={other.params} savedView={view}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('ephemeris',other)?.content).toContain('2026-03-04 10:00:00'));
 await act(async()=>finish(result('2026-03-03 19:37:54')));
 expect(late.snapshotText).toBe('');
 expect(resolveTechniqueSnapshotForChart('ephemeris',other)?.content).toContain('2026-03-04 10:00:00');
});
