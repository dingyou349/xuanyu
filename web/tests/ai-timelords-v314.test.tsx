import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {resolve} from 'node:path';
import {AIPanel} from '../src/AIPanel';
import {AstroTimeLordsPanel} from '../src/direction/AstroTimeLordsPanel';
import {__resetTechniqueSnapshots, resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import {sourceSignature} from '../src/ai/sourceIdentity';
import {preparePairTechniqueResults} from '../src/ai/pairComputation';
import {buildPairTechniqueContext} from '../src/ai/pairContext';
import {buildAiExportDocument} from '../src/platform/aiExport';
import {buildTimeLordSnapshot, validTimeLordResult} from '../src/ai/timeLordSnapshot';
import {chooseSelectOption} from './helpers/select';
import fixture from '../../rust/horosa-western/test-data/timelords-v314.json';

const api=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:api.invoke}));
vi.mock('../src/renderers/AstroWheel',()=>({AstroWheel:()=>null}));
vi.mock('../src/archive/repository',()=>({archiveRepository:{listLocal:vi.fn(async()=>[]),getLocal:vi.fn()}}));
const natal=JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(),'tests/fixtures/ai-directed-figures-live-v3132-oracle.json.gz'))).toString('utf8'));
const chart={id:'self',calculationId:'self',name:'甲',kind:'astrology',params:{date:'1990-01-01',time:'02:11:00',zone:'-05:00',lat:'40n43',lon:'73w45',hsys:1,zodiacal:0},result:natal.localNatal};
const other={...chart,id:'other',calculationId:'other',name:'乙',params:{...chart.params,date:'2000-01-01'},result:natal.partnerNatal};
const sample=(method:string)=>fixture.cases.find(c=>c.name===`${method}-north`)!.expected;

beforeEach(()=>{
 localStorage.clear();sessionStorage.clear();__resetTechniqueSnapshots();api.invoke.mockReset();
 api.invoke.mockImplementation((_endpoint,request)=>Promise.resolve(sample(request.params.method)));
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json([])));
});
afterEach(()=>{__resetTechniqueSnapshots();vi.unstubAllGlobals();});

it('时主页面仅保存当前命盘和方法的真实结果，切换期间旧快照失效',async()=>{
 let complete!:(value:unknown)=>void;
 api.invoke.mockImplementation((_endpoint,request)=>request.params.method==='moving'
  ?new Promise(resolve=>{complete=resolve;}):Promise.resolve(sample('turn')));
 render(<AstroTimeLordsPanel chart={chart}/>);
 await screen.findByRole('table',{name:'时主轮转期表'});
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('timelords',chart)?.content).toContain('方法：轮主'));
 expect(resolveTechniqueSnapshotForChart('timelords',other)).toBeNull();
 chooseSelectOption('时主轮转方法','匀速点');
 await waitFor(()=>expect(api.invoke).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({method:'moving'})})));
 expect(resolveTechniqueSnapshotForChart('timelords',chart)).toBeNull();
 await act(async()=>complete(sample('moving')));
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('timelords',chart)?.content).toContain('方法：匀速点'));
 expect(resolveTechniqueSnapshotForChart('timelords',chart)?.content).toContain('年长：恒星年');
 const exported=buildAiExportDocument({kind:'timelords',chart:chart as any,requireMatchingChart:true});
 expect(exported.hasSnapshot).toBe(true);expect(exported.text).toContain('方法：匀速点');
 expect(buildAiExportDocument({kind:'timelords',chart:other as any,requireMatchingChart:true}).hasSnapshot).toBe(false);
});

it('迟到的旧方法结果不能覆盖当前快照',async()=>{
 let finishOld!:(value:unknown)=>void;
 api.invoke.mockImplementation((_endpoint,request)=>request.params.method==='turn'
  ?new Promise(resolve=>{finishOld=resolve;}):Promise.resolve(sample('moving')));
 render(<AstroTimeLordsPanel chart={chart}/>);
 await waitFor(()=>expect(api.invoke).toHaveBeenCalled());
 chooseSelectOption('时主轮转方法','匀速点');
 await screen.findByRole('table',{name:'时主轮转事件表'});
 await act(async()=>finishOld(sample('turn')));
 expect(resolveTechniqueSnapshotForChart('timelords',chart)?.content).toContain('方法：匀速点');
 expect(resolveTechniqueSnapshotForChart('timelords',chart)?.content).not.toContain('方法：轮主');
});

it('AI 选择时主轮转时自动计算并在设置变化后更新',async()=>{
 render(<AIPanel session={null} currentChart={chart as any} requiredSourceSignature={sourceSignature(chart)}/>);
 fireEvent.click(screen.getByRole('button',{name:'打开技法与命盘设置'}));
 fireEvent.click(screen.getByRole('button',{name:'选择技法详情与扩展选项'}));
 fireEvent.click(screen.getByRole('checkbox',{name:'星运-时主轮转'}));
 const preview=()=>document.querySelector('.ai-context-preview-pre')?.textContent||'';
 await waitFor(()=>expect(preview()).toContain('方法：轮主'));
 expect(preview()).toContain('方法：轮主(一年一段,沿所选次序循环)');
 expect(preview()).toContain('年长：回归年（365.2422 日）');
 expect(preview()).toContain('出生行星时主(不等时)：金');
 expect(preview()).toContain('日,36.00 至 37.00 岁,2026-01-01 至 2027-01-01');
 expect(preview()).toContain('段起点 = 出生 + 累计年数 × 年长');
 expect(api.invoke).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({method:'timelords',params:expect.objectContaining({method:'turn',yearType:'solar'})}));
 localStorage.setItem('horosa.direction.timeLords.v314',JSON.stringify({method:'moving',movingYear:'sidereal',rateKind:'age72'}));
 act(()=>window.dispatchEvent(new Event('horosa:direction-settings-changed')));
 await waitFor(()=>expect(preview()).toContain('方法：匀速点'));
 expect(api.invoke).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({method:'moving',yearType:'sidereal',rateKind:'age72'})}));
});

it('月亮日正文用回包口径列出出生后的三个时刻', () => {
 const result = sample('moondays');
 if (!validTimeLordResult(result, 'moondays')) throw Error('参考月亮日回包不完整');
 const text = buildTimeLordSnapshot(chart, result, { method: 'moondays', variant: 'classic' });
 expect(text).toContain('算法：改进');
 expect(text).toContain('三个时刻:\n第 3 日:月亮到本命月加 30°,生后 2.20 天,1990-01-03');
 expect(text).not.toContain('目标时刻：');
});

it('双盘自动挂载分别使用各自时主设置和出生数据',async()=>{
 const a={...chart,settings:{timelords:{method:'turn',turnOrder:'chaldean'}}};
 const b={...other,settings:{timelords:{method:'moving',movingYear:'sidereal',rateKind:'age72'}}};
 const computed=await preparePairTechniqueResults(a,b,['timelords']);
 const context=buildPairTechniqueContext(a,b,['timelords'],{computed});
 expect(context.layers.filter(layer=>layer.key.startsWith('technique:')).map(layer=>layer.status)).toEqual(['ready','ready']);
 const requests=api.invoke.mock.calls.map(([,request])=>request);
 expect(requests.find(r=>r.params.date==='1990/01/01')?.params).toMatchObject({method:'turn',turnOrder:'chaldean'});
 expect(requests.find(r=>r.params.date==='2000/01/01')?.params).toMatchObject({method:'moving',rateKind:'age72'});
 expect(context.fullText).toContain('方法：轮主');expect(context.fullText).toContain('方法：匀速点');
});
