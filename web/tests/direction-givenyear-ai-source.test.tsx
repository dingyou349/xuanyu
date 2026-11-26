import {chooseSelectValue} from './helpers/select';
import React from 'react';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AstroGivenYearOriginalPanel} from '../src/direction/AstroGivenYearOriginalPanel';
import {sourceSignature} from '../src/ai/sourceIdentity';
import {extractChartTechniqueContext} from '../src/aiTechniqueContext';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshot,resolveTechniqueSnapshotForChart,saveTechniqueSnapshot} from '../src/ai/techniqueSnapshots';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/renderers/AstroWheel',()=>({AstroWheel:()=> <div>single wheel</div>}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=> <div>comparison wheel</div>}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));
const chart:any={kind:'astrology',name:'甲',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{objects:[{id:'Sun',lon:280,sign:'Capricorn',signlon:10},{id:'Moon',lon:320,sign:'Aquarius',signlon:20}],houses:[]}}};
const result=(date:string,lat=30,lon=120)=>({date,pos:{lat,lon},
 chart:{objects:[{id:'Sun',lon:281,sign:'Capricorn',signlon:11}],aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:60,delta:0.125}]}]},
 dirParams:{date:date.split(' ')[0],time:date.split(' ')[1],zone:'+08:00'},
 dirChart:{chart:{objects:[{id:'Sun',lon:281,sign:'Capricorn',signlon:11}],houses:[]},lots:[]}});
beforeEach(()=>{localStorage.clear();sessionStorage.clear();__resetTechniqueSnapshots();rpc.mockReset();});
afterEach(()=>__resetTechniqueSnapshots());

it('流年 AI 快照包含本命实算的虚点与关系，并采用排盘坐标格式',async()=>{
 const natal={...chart,params:{...chart.params,lat:'30',lon:'120'},result:{
  ...chart.result,params:{birth:'1990-01-01 12:00:00',lat:'30n00',lon:'120e00',zone:'+08:00'},
  lots:[{id:'Pars Spirit',sign:'Aquarius',signlon:26,house:'House11'}],
  receptions:{normal:[{beneficiary:'Sun',supplier:'Moon',supplierRulerShip:['ruler']}],abnormal:[]},
  declParallel:{parallel:[['Sun','Moon']],contraParallel:{Vesta:['Moon'],Mercury:['Moon'],Sun:['Moon']}},
 }};
 rpc.mockResolvedValueOnce(result('2026-01-01 12:00:00'));
 render(<AstroGivenYearOriginalPanel chart={natal} chartParams={natal.params}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('givenyear',natal)?.content).toContain('推运时间：2026-01-01 12:00:00'));
 const text=resolveTechniqueSnapshotForChart('givenyear',natal)!.content;
 expect(text).toContain('经纬度：120e00 30n00');
 expect(text).toContain('推运经纬度：120e00 30n00');
 expect(text).toContain('灵点 (11th; -)');
 expect(text).toContain('正接纳：');
 expect(text).toContain('平行星体1：日 , 月');
 expect(text.indexOf('相对 日 星体')).toBeLessThan(text.indexOf('相对 水 星体'));
 expect(text.indexOf('相对 水 星体')).toBeLessThan(text.indexOf('相对 灶神星 星体'));
});

it('流年快照只属于当前命盘，设置提交与失败期间不能挂载旧结果',async()=>{
 let fail!:(error:Error)=>void;
 rpc.mockResolvedValueOnce(result('2026-01-01 12:00:00'))
  .mockImplementationOnce(()=>new Promise((_resolve,reject)=>{fail=reject}))
  .mockResolvedValueOnce(result('2026-01-01 12:00:00',35,139));
 render(<AstroGivenYearOriginalPanel chart={chart} chartParams={chart.params}/>);
 await screen.findByText(/天象时间：2026-01-01 12:00:00/);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('givenyear',chart)?.meta?.sourceSignature).toBe(sourceSignature(chart)));
 const previous=loadTechniqueSnapshot('givenyear')?.content;
 expect(previous).toContain('推运时间：2026-01-01 12:00:00');
 expect(previous).toContain('推运经纬度：120e00 30n00');
 expect(previous).toContain('时间步进：y');
 expect(previous).toContain('误差0.125');
 expect(extractChartTechniqueContext(chart,['givenyear']).fullText).toContain(previous);
 const other={...chart,params:{...chart.params,lon:'121e00'}};
 expect(resolveTechniqueSnapshotForChart('givenyear',other)).toBeNull();
 expect(extractChartTechniqueContext(other,['givenyear']).missingTechniques).toContain('星运-流年法');
 fireEvent.change(screen.getByLabelText('流年纬度度数'),{target:{value:'35'}});
 fireEvent.change(screen.getByLabelText('流年经度度数'),{target:{value:'139'}});
 expect(resolveTechniqueSnapshotForChart('givenyear',chart)?.content).toBe(previous);
 chooseSelectValue('流年相位容许度','3');
 await waitFor(()=>expect(fail).toBeTypeOf('function'));
 expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({asporb:3,dirLat:'35n00',dirLon:'139e00'})}));
 expect(resolveTechniqueSnapshot('givenyear')).toBeNull();
 expect(loadTechniqueSnapshot('givenyear')?.content).toBe(previous);
 await act(async()=>fail(new Error('天象服务失败')));
 expect(await screen.findByText('天象服务失败')).toBeTruthy();
 expect(resolveTechniqueSnapshot('givenyear')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'提交流年设置'}));
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('givenyear',chart)?.content).toContain('相位容许度：3'));
 expect(resolveTechniqueSnapshotForChart('givenyear',chart)?.content).toContain('推运经纬度：139e00 35n00');
});

it('赤道与本初子午线的实算地点不会被本命坐标替代',async()=>{
 rpc.mockResolvedValueOnce(result('2026-01-01 12:00:00'))
  .mockResolvedValueOnce(result('2026-01-01 12:00:00',0,0));
 render(<AstroGivenYearOriginalPanel chart={chart} chartParams={chart.params}/>);
 await screen.findByText(/天象时间：2026-01-01 12:00:00/);
 fireEvent.change(screen.getByLabelText('流年纬度度数'),{target:{value:'0'}});
 fireEvent.change(screen.getByLabelText('流年经度度数'),{target:{value:'0'}});
 fireEvent.click(screen.getByRole('button',{name:'提交流年设置'}));
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('givenyear',chart)?.content).toContain('推运经纬度：0e00 0n00'));
});

it('默认天象地点使用本命排盘的度分坐标，十进制档案不引入不同地点',async()=>{
 const natal={...chart,params:{...chart.params,lat:'-33.87',lon:'151.21'},result:{
  ...chart.result,params:{birth:'1990-01-01 12:00:00',lat:'33s52',lon:'151e13',zone:'+08:00'},
 }};
 rpc.mockResolvedValueOnce(result('2026-01-01 12:00:00',-33.8666666667,151.2166666667));
 render(<AstroGivenYearOriginalPanel chart={natal} chartParams={natal.params}/>);
 await screen.findByText(/天象时间：2026-01-01 12:00:00/);
 expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
  params:expect.objectContaining({dirLat:'33s52',dirLon:'151e13'})}));
 expect(resolveTechniqueSnapshotForChart('givenyear',natal)?.content).toContain('推运经纬度：151e13 33s52');
});

it('旧命盘迟到响应与来源不明的旧快照不能交给 AI',async()=>{
 let finishOld!:(value:any)=>void;
 rpc.mockImplementationOnce(()=>new Promise(resolve=>{finishOld=resolve})).mockResolvedValueOnce(result('2026-02-03 12:00:00'));
 const board=render(<AstroGivenYearOriginalPanel chart={chart} chartParams={chart.params}/>);
 await waitFor(()=>expect(finishOld).toBeTypeOf('function'));
 const other={...chart,params:{...chart.params,date:'1991/02/03'}};
 board.rerender(<AstroGivenYearOriginalPanel chart={other} chartParams={other.params}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('givenyear',other)?.content).toContain('2026-02-03'));
 await act(async()=>finishOld(result('2026-01-01 12:00:00')));
 expect(resolveTechniqueSnapshotForChart('givenyear',other)?.content).toContain('2026-02-03');
 board.unmount();
 saveTechniqueSnapshot('givenyear','无法确认来源的旧流年快照');
 expect(resolveTechniqueSnapshotForChart('givenyear',other)).toBeNull();
 expect(extractChartTechniqueContext(other,['givenyear']).fullText).not.toContain('无法确认来源的旧流年快照');
});
