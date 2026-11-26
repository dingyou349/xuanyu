import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrenatalSyzygyOriginalPanel} from '../src/direction/AstroPredictiveOriginalPanels';
import {ChartDisplayOptions} from '../src/renderers/astroSettings/ChartDisplayOptions';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshotForChart,setDirectionSnapshotSource} from '../src/ai/techniqueSnapshots';
import {sourceSignature} from '../src/ai/sourceIdentity';

const backend=vi.hoisted(()=>({invoke:vi.fn(),calculate:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:()=>false,invokeUniversalBackendRpc:backend.invoke,calculateChartNative:backend.calculate,
}));
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const natal={params:{date:'2000/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',hsys:1,zodiacal:0},
 result:{chart:{objects:[{id:'Sun',lon:280,sign:'Capricorn',signlon:10}],houses}}};
const full={type:'full',jd:2460394.7919,datetime:'2024-03-25 07:00:20',date:'2024-03-25',time:'07:00:20',
 sunLon:5.1207,moonLon:185.1207,daysBeforeBirth:2.208,hylegBody:'Moon',hylegDegree:185.1207,
 hylegSign:'Libra',hylegSignlon:5.1207};
const syzygyChart={params:{...natal.params,date:full.date,time:full.time},result:{chart:{houses,objects:[
 {id:'Sun',lon:5.1207,sign:'Aries',signlon:5.1207},
 {id:'Moon',lon:185.1207,sign:'Libra',signlon:5.1207},
]}}};
beforeEach(()=>{
 localStorage.clear();__resetTechniqueSnapshots();backend.invoke.mockReset();backend.calculate.mockReset();
 backend.invoke.mockResolvedValue(full);backend.calculate.mockResolvedValue(syzygyChart);
});
afterEach(()=>{vi.restoreAllMocks();__resetTechniqueSnapshots();});

describe('产前朔望参考页面和真实数据',()=>{
 it('显示独立盘、摘要和取度，太阳与月亮按各自黄经显示星座',async()=>{
  render(<AstroPrenatalSyzygyOriginalPanel chart={natal}/>);
  const summary=await screen.findByLabelText('产前朔望摘要');
  const rows=within(summary).getAllByRole('row');
  expect(rows.map(r=>r.textContent)).toEqual(['项值','类型望（日月冲）','时刻2024-03-25 07:00:20','出生前2.21 天']);
  expect(summary.textContent).toContain('太阳 牡羊 5.12°');
  expect(summary.textContent).toContain('月亮 天秤 5.12°');
  const hyleg=screen.getByLabelText('产前朔望取度');
  expect(hyleg.textContent).toContain('望→地平之上发光体度');
  expect(hyleg.textContent).toContain('天秤 5.12°');
  expect(screen.getByLabelText('产前朔望完整星盘').querySelector('svg')).toBeTruthy();
  expect(screen.queryByText(/以出生前最近一次真实日月合相/)).toBeNull();
  expect(backend.calculate).toHaveBeenCalledWith(expect.objectContaining({
   kind:'astrology',fullAstrology:true,chartDefaults:'derived',params:expect.objectContaining({date:full.date,time:full.time,zone:'+08:00',lat:'30n00',lon:'120e00'})
  }));
  expect(backend.calculate.mock.calls[0][0].params).not.toHaveProperty('guolaoLifeMode');
 });
 it('快照刷新重新求朔望及完整盘，返回新结果并使旧快照失效',async()=>{
  render(<AstroPrenatalSyzygyOriginalPanel chart={natal}/>);
  await waitFor(()=>expect(loadTechniqueSnapshot('prenatalsyzygy')?.content).toContain('| 日 | 牡羊 | 5.12° |'));
  expect(loadTechniqueSnapshot('prenatalsyzygy')?.meta?.sourceSignature).toBe(sourceSignature(natal));
  expect(resolveTechniqueSnapshotForChart('prenatalsyzygy',natal)).not.toBeNull();
  expect(resolveTechniqueSnapshotForChart('prenatalsyzygy',{...natal,params:{...natal.params,lon:'121e16'}})).toBeNull();
  let resolveRefresh!:(value:any)=>void;
  backend.invoke.mockImplementationOnce(()=>new Promise(resolve=>{resolveRefresh=resolve}));
  const updated={...full,datetime:'2024-03-24 01:02:03',date:'2024-03-24',time:'01:02:03'};
  backend.calculate.mockResolvedValueOnce({...syzygyChart,result:{chart:{houses,objects:[{id:'Moon',lon:190,sign:'Libra',signlon:10}]}}});
  const detail:{module:string;snapshotText?:string}={module:'prenatalsyzygy'};
  act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
  expect(detail.snapshotText).toBeUndefined();
  expect(resolveTechniqueSnapshotForChart('prenatalsyzygy',natal)).toBeNull();
  await act(async()=>{resolveRefresh(updated);await Promise.resolve()});
  await waitFor(()=>expect(detail.snapshotText).toContain('| 月 | 天秤 | 10.00° |'));
  expect(detail.snapshotText).toContain('2024-03-24 01:02:03');
  expect(backend.invoke).toHaveBeenCalledTimes(2);
  expect(backend.calculate).toHaveBeenCalledTimes(2);
  expect(loadTechniqueSnapshot('prenatalsyzygy')?.content).toBe(detail.snapshotText?.trim());
 });
 it('来源门禁改变后，完成的产前朔望刷新不返回旧快照',async()=>{
  const old={...natal,calculationId:'old'},next={...natal,calculationId:'next'};
  setDirectionSnapshotSource(old);
  render(<AstroPrenatalSyzygyOriginalPanel chart={old}/>);
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('prenatalsyzygy',old)).not.toBeNull());
  const accepted:{module:string;snapshotText?:string}={module:'prenatalsyzygy'};
  act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:accepted})));
  await waitFor(()=>expect(accepted.snapshotText).toContain(full.datetime));
  expect(accepted.snapshotText?.trim()).toBe(resolveTechniqueSnapshotForChart('prenatalsyzygy',old)?.content);
  act(()=>setDirectionSnapshotSource(next));
  let finish!:(value:any)=>void;
  backend.invoke.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}));
  const rejected:{module:string;snapshotText?:string}={module:'prenatalsyzygy'};
  act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:rejected})));
  await waitFor(()=>expect(finish).toBeTypeOf('function'));
  await act(async()=>{finish(full);await Promise.resolve();});
  expect(backend.calculate).toHaveBeenCalledTimes(3);
  expect(rejected.snapshotText||'').toBe('');
 });
 it('衍生盘继承古典选项但不携带本命命度模式',async()=>{
  const configured={...natal,params:{...natal.params,guolaoLifeMode:'gumao',
   options:{guolaoLifeMode:'asc',triplicity:'Ptolemy'},westNodeType:'true',sectBuffer:'ptolemy5'}};
  render(<AstroPrenatalSyzygyOriginalPanel chart={configured}/>);
  await waitFor(()=>expect(backend.calculate).toHaveBeenCalled());
  const payload=backend.calculate.mock.calls[0][0];
  expect(payload.chartDefaults).toBe('derived');
  expect(payload.params).not.toHaveProperty('guolaoLifeMode');
  expect(payload.params).toMatchObject({westNodeType:'true',sectBuffer:'ptolemy5',triplicity:'Ptolemy'});
 });
 it('刷新时换盘，迟到的旧快照不能覆盖新命盘',async()=>{
  const view=render(<AstroPrenatalSyzygyOriginalPanel chart={natal}/>);
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('prenatalsyzygy',natal)).not.toBeNull());
  let finish!:(value:any)=>void;
  backend.invoke.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}));
  const detail:{module:string;snapshotText?:string}={module:'prenatalsyzygy'};
  act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
  const next={...natal,params:{...natal.params,date:'2001/01/01'}};
  backend.invoke.mockResolvedValueOnce({...full,datetime:'2000-12-25 01:02:03',date:'2000-12-25',time:'01:02:03'});
  view.rerender(<AstroPrenatalSyzygyOriginalPanel chart={next}/>);
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('prenatalsyzygy',next)?.content).toContain('2000-12-25 01:02:03'));
  await act(async()=>{finish(full);await Promise.resolve()});
  expect(detail.snapshotText).toBeUndefined();
  expect(loadTechniqueSnapshot('prenatalsyzygy')?.content).toContain('2000-12-25 01:02:03');
 });
 it('刷新失败后旧快照失效，再次刷新可以恢复',async()=>{
  render(<AstroPrenatalSyzygyOriginalPanel chart={natal}/>);
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('prenatalsyzygy',natal)).not.toBeNull());
  backend.invoke.mockRejectedValueOnce(new Error('计算失败'));
  const failed:{module:string;snapshotText?:string}={module:'prenatalsyzygy'};
  act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:failed})));
  await waitFor(()=>expect(failed.snapshotText).toBe(''));
  expect(resolveTechniqueSnapshotForChart('prenatalsyzygy',natal)).toBeNull();
  const retry:{module:string;snapshotText?:string}={module:'prenatalsyzygy'};
  act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:retry})));
  await waitFor(()=>expect(retry.snapshotText).toContain('2024-03-25 07:00:20'));
  expect(resolveTechniqueSnapshotForChart('prenatalsyzygy',natal)).not.toBeNull();
 });
 it('刷新时重排失败按参考端返回缺盘说明',async()=>{
  render(<AstroPrenatalSyzygyOriginalPanel chart={natal}/>);
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('prenatalsyzygy',natal)).not.toBeNull());
  backend.calculate.mockRejectedValueOnce(new Error('排盘失败'));
  const detail:{module:string;snapshotText?:string}={module:'prenatalsyzygy'};
  act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
  await waitFor(()=>expect(detail.snapshotText).toContain('产前朔望盘暂缺'));
  expect(resolveTechniqueSnapshotForChart('prenatalsyzygy',natal)?.content).toContain('产前朔望盘暂缺');
 });
 it.each([
  {birth:'0001/01/05',ad:1,date:'-0001-12-29',time:'14:38:52'},
  {birth:'-0001/01/05',ad:-1,date:'-0002-12-26',time:'16:01:28'},
 ])('重排时保留跨纪元或公元前朔望日期 $birth',async({birth,ad,date,time})=>{
  const historic={...natal,params:{...natal.params,date:birth,ad}};
  backend.invoke.mockResolvedValue({...full,date,time,datetime:`${date} ${time}`});
  render(<AstroPrenatalSyzygyOriginalPanel chart={historic}/>);
  await waitFor(()=>expect(backend.calculate).toHaveBeenCalledWith(expect.objectContaining({
   kind:'astrology',fullAstrology:true,params:expect.objectContaining({date,time,ad})
  })));
 });
 it('共享星体释义与盘面度数开关同时生效',async()=>{
  render(<><ChartDisplayOptions/><AstroPrenatalSyzygyOriginalPanel chart={natal}/></>);
  const wheel=await screen.findByLabelText('产前朔望完整星盘');
  await waitFor(()=>expect(wheel.querySelector('[data-natal-planet-degree="Sun"]')).toBeTruthy());
  fireEvent.click(screen.getByRole('checkbox',{name:'行星度数'}));
  expect(wheel.querySelector('[data-natal-planet-degree="Sun"]')).toBeNull();
  fireEvent.click(screen.getByRole('checkbox',{name:'是否显示星 / 宫 / 座 / 相释义'}));
  const summary=screen.getByLabelText('产前朔望摘要');
  fireEvent.focus(within(summary).getByRole('button',{name:'太阳释义'}));
  expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
 });
 it('换盘时立即隐藏旧结果并忽略迟到请求',async()=>{
  let resolveFirst!:(value:any)=>void;
  backend.invoke.mockImplementationOnce(()=>new Promise(resolve=>{resolveFirst=resolve}));
  const view=render(<AstroPrenatalSyzygyOriginalPanel chart={natal}/>);
  expect(screen.getByText(/正在计算/)).toBeTruthy();
  const next={...natal,params:{...natal.params,date:'2001/01/01'}};
  backend.invoke.mockResolvedValueOnce({...full,datetime:'2000-12-25 01:02:03',date:'2000-12-25',time:'01:02:03'});
  view.rerender(<AstroPrenatalSyzygyOriginalPanel chart={next}/>);
  expect(await screen.findByText('2000-12-25 01:02:03')).toBeTruthy();
  await act(async()=>{resolveFirst(full);await Promise.resolve()});
  expect(screen.queryByText('2024-03-25 07:00:20')).toBeNull();
  expect(loadTechniqueSnapshot('prenatalsyzygy')?.content).toContain('2000-12-25 01:02:03');
 });
 it('排盘失败保留真实摘要并允许重试',async()=>{
  backend.calculate.mockRejectedValueOnce(new Error('排盘服务不可用'));
  render(<AstroPrenatalSyzygyOriginalPanel chart={natal}/>);
  expect(await screen.findByText('2024-03-25 07:00:20')).toBeTruthy();
  expect((await screen.findByRole('alert')).textContent).toContain('排盘服务不可用');
  fireEvent.click(screen.getByRole('button',{name:'重试产前朔望'}));
  await waitFor(()=>expect(screen.getByLabelText('产前朔望完整星盘').querySelector('svg')).toBeTruthy());
 });
});
