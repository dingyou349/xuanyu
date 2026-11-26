import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { AIPanel } from '../src/AIPanel';
import { preparePairTechniqueResults } from '../src/ai/pairComputation';
import { buildPairTechniqueContext } from '../src/ai/pairContext';
import { __resetTechniqueSnapshots, saveTechniqueSnapshot } from '../src/ai/techniqueSnapshots';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { directedFigureSettingsFingerprint } from '../src/direction/directedFigureSettings';
import { streamChatCompletion } from '../src/aiModelService';
import { TestDirectionBoard } from './support/directionRadixFixture';
import { setTimedQuick } from './helpers/timedPredictive';
import fixture from '../../rust/horosa-western/test-data/directed-figures-v3132.json';
import wheels from '../../rust/horosa-western/test-data/directed-figures-chart-v3132.json';

const api = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: api.invoke }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal: vi.fn(async () => []), getLocal: vi.fn() } }));
vi.mock('../src/aiModelService', async original => ({...await original<typeof import('../src/aiModelService')>(),streamChatCompletion:vi.fn(async()=> '已回答')}));
const natalFixture=JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(), 'tests/fixtures/ai-directed-figures-live-v3132-oracle.json.gz'))).toString('utf8'));
const self = { id:'self', calculationId:'self', name:'甲', kind:'astrology',
  params:{date:'1990-01-01',time:'02:11:00',zone:'-05:00',lat:'40n43',lon:'73w45',hsys:1,zodiacal:0},
  result:natalFixture.localNatal };
const partner = {...self, id:'other', calculationId:'other', name:'乙', params:{...self.params,date:'2000-01-01'},result:natalFixture.partnerNatal};
const ref = (method:string) => fixture.cases.find(c => c.name === ({neroman:'neroman_default',bezzafigure:'bezza_default',jayprofection:'jay_default',michon:'michon_default'} as Record<string,string>)[method])!.expected;
const openAndSelect = (name:string) => {
  fireEvent.click(screen.getByRole('button', {name:'打开技法与命盘设置'}));
  fireEvent.click(screen.getByRole('button', {name:'选择技法详情与扩展选项'}));
  fireEvent.click(screen.getByRole('checkbox', {name}));
  fireEvent.click(screen.getByRole('button', {name:'完成'}));
};
const preview = () => document.querySelector('.ai-context-preview-pre')?.textContent || '';

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); __resetTechniqueSnapshots(); api.invoke.mockReset();
  vi.mocked(streamChatCompletion).mockClear();
  api.invoke.mockImplementation((_endpoint, request) => Promise.resolve(ref(request.method)));
  vi.stubGlobal('fetch', vi.fn(async () => Response.json([])));
});
afterEach(() => { __resetTechniqueSnapshots(); vi.unstubAllGlobals(); });

it('不用打开技法页，双盘各自按本盘设置计算四法', async () => {
  const a = {...self,settings:{neroman:{nerK:180,nerKeepDec:1}}};
  const b = {...partner,settings:{neroman:{nerK:280,nerKeepDec:0}}};
  const keys = ['neroman','bezzafigure','jayprofection','michon'];
  const computed = await preparePairTechniqueResults(a,b,keys);
  const context = buildPairTechniqueContext(a,b,keys,{computed});
  expect(context.layers.filter(layer => layer.key.startsWith('technique:')).map(layer=>layer.status)).toEqual(Array(8).fill('ready'));
  const requests = api.invoke.mock.calls.map(([,request])=>request);
  expect(requests.filter(r=>r.method==='neroman').map(r=>[r.params.date,r.params.nerK,r.params.nerKeepDec]))
    .toEqual([['1990/01/01',180,1],['2000/01/01',280,0]]);
  expect(requests.every(r=>r.params.withChart===0)).toBe(true);
  expect(context.fullText).toContain('[演进位置]');
  expect(context.fullText).toContain('[叠合]');
});

it('双盘一方计算失败只标记该方，设置变化不复用旧结果', async () => {
  api.invoke.mockImplementation((_endpoint,request)=>request.params.date==='1990/01/01'
    ? Promise.reject(new Error('甲盘计算失败')) : Promise.resolve(ref(request.method)));
  const result=await preparePairTechniqueResults(self,partner,['michon']);
  const context=buildPairTechniqueContext(self,partner,['michon'],{computed:result});
  expect(context.layers.find(layer=>layer.key==='technique:michon')?.content).toContain('甲盘计算失败');
  expect(context.layers.find(layer=>layer.key==='technique:michon@partner')?.status).toBe('ready');
  localStorage.setItem('horosa.direction.settings.v1',JSON.stringify({values:{michonOrb:2}}));
  const changed=buildPairTechniqueContext(self,partner,['michon'],{computed:result});
  expect(changed.layers.filter(layer=>layer.key.startsWith('technique:')).map(layer=>layer.status)).toEqual(['missing','missing']);
});

it('各法保存的选项会进入无头计算', async () => {
  const a={...self,settings:{bezzafigure:{orb:5},jayprofection:{from:24},michon:{orb:1.5,swap:true,equal:true}}};
  await preparePairTechniqueResults(a,partner,['bezzafigure','jayprofection','michon']);
  const calls=api.invoke.mock.calls.map(([,request])=>request).filter(request=>request.params.date==='1990/01/01');
  expect(calls.find(r=>r.method==='bezzafigure')?.params).toMatchObject({orb:5});
  expect(calls.find(r=>r.method==='jayprofection')?.params).toMatchObject({jayFrom:24});
  expect(calls.find(r=>r.method==='michon')?.params).toMatchObject({orb:1.5,mzSwap:1,mzEqual:1});
});

it('单盘勾选即自动计算，来源或设置变化时等待新结果并丢弃旧响应', async () => {
  let first!:(value:unknown)=>void, second!:(value:unknown)=>void;
  api.invoke.mockImplementationOnce(()=>new Promise(resolve=>{first=resolve;}))
    .mockImplementationOnce(()=>new Promise(resolve=>{second=resolve;}));
  const view=render(<AIPanel session={null} currentChart={self as any} requiredSourceSignature={sourceSignature(self)} />);
  fireEvent.change(screen.getByRole('textbox',{name:'输入研判问题'}),{target:{value:'看推运'}});
  openAndSelect('星运-演进推运');
  await waitFor(()=>expect(api.invoke).toHaveBeenCalledTimes(1));
  expect(screen.getByRole('button',{name:'发送消息'})).toBeDisabled();
  view.rerender(<AIPanel session={null} currentChart={partner as any} requiredSourceSignature={sourceSignature(partner)} />);
  await waitFor(()=>expect(api.invoke).toHaveBeenCalledTimes(2));
  await act(async()=>{second({...ref('neroman'),arc:222});});
  await waitFor(()=>expect(preview()).toContain('演进弧：222.0000°'));
  await act(async()=>{first({...ref('neroman'),arc:111});});
  expect(preview()).toContain('演进弧：222.0000°'); expect(preview()).not.toContain('演进弧：111.0000°');
  localStorage.setItem('horosa.direction.settings.v1',JSON.stringify({values:{nerK:320}}));
  act(()=>window.dispatchEvent(new Event('horosa:direction-settings-changed')));
  await waitFor(()=>expect(api.invoke).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({nerK:320})})));
});

it('自动计算失败时明确显示缺失，不沿用同盘旧快照', async () => {
  saveTechniqueSnapshot('neroman','过期结果',{sourceSignature:sourceSignature(self)});
  api.invoke.mockRejectedValueOnce(new Error('星历不可用'));
  render(<AIPanel session={null} currentChart={self as any} requiredSourceSignature={sourceSignature(self)} />);
  openAndSelect('星运-演进推运');
  expect(await screen.findByText(/星历不可用/)).toBeInTheDocument();
  expect(preview()).not.toContain('过期结果');
  expect(preview()).not.toContain('[演进位置]');
  fireEvent.click(screen.getByRole('button',{name:'重试星运计算'}));
  await waitFor(()=>expect(preview()).toContain('[演进位置]'));
});

it('从星运页进入 AI 时优先保留该页真实目标时间，设置变更后重新计算', async () => {
  saveTechniqueSnapshot('neroman','页面目标日期 2040-01-01 的真实推运',{
    sourceSignature:sourceSignature(self),settingsFingerprint:directedFigureSettingsFingerprint(['neroman']),
  });
  render(<AIPanel session={null} currentChart={self as any} requiredSourceSignature={sourceSignature(self)} />);
  openAndSelect('星运-演进推运');
  await waitFor(()=>expect(preview()).toContain('页面目标日期 2040-01-01'));
  expect(api.invoke).not.toHaveBeenCalled();
  localStorage.setItem('horosa.direction.settings.v1',JSON.stringify({values:{nerK:310}}));
  act(()=>window.dispatchEvent(new Event('horosa:direction-settings-changed')));
  await waitFor(()=>expect(api.invoke).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({nerK:310})})));
  await waitFor(()=>expect(preview()).toContain('[演进位置]'));
  expect(preview()).not.toContain('页面目标日期 2040-01-01');
});

it('自动算出的内容进入实际发送的上下文', async () => {
  render(<AIPanel session={null} currentChart={self as any}/>);
  openAndSelect('星运-周日小限');
  await waitFor(()=>expect(preview()).toContain('[逐年小限]'));
  fireEvent.change(screen.getByRole('textbox',{name:'输入研判问题'}),{target:{value:'分析今年'}});
  await waitFor(()=>expect(screen.getByRole('button',{name:'发送消息'})).toBeEnabled());
  fireEvent.click(screen.getByRole('button',{name:'发送消息'}));
  await waitFor(()=>expect(streamChatCompletion).toHaveBeenCalled());
  expect(JSON.stringify(vi.mocked(streamChatCompletion).mock.calls.at(-1)![0].messages)).toContain('[逐年小限]');
});

it('实时星运页的日期及更新完成后快照优先于无头默认时间', async () => {
  const wheel=wheels.cases[0];
  api.invoke.mockImplementation((_endpoint,request)=>Promise.resolve({
    ...ref('neroman'),k:request.params.nerK,target:`${String(request.params.targetDate).replaceAll('/','-')} 12:00:00`,
    ...(request.params.withChart?{chart:{chart:{objects:wheel.objects,houses:wheel.houses},lots:wheel.lots}}:{}),
  }));
  render(<><TestDirectionBoard chart={self} initialTechnique="neroman"/><AIPanel session={null} currentChart={self as any} requiredSourceSignature={sourceSignature(self)}/></>);
  await screen.findByRole('table',{name:'演进位置'});
  setTimedQuick('演进推运','20400101120000');
  await waitFor(()=>expect(api.invoke).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:'2040/01/01',withChart:1})})));
  await waitFor(()=>expect(screen.getByText(/目标：2040-01-01/)).toBeInTheDocument());
  const before=api.invoke.mock.calls.length;
  openAndSelect('星运-演进推运');
  await waitFor(()=>expect(preview()).toContain('目标时刻：2040-01-01'));
  expect(api.invoke).toHaveBeenCalledTimes(before);
  fireEvent.change(screen.getByLabelText('演进弧常数'),{target:{value:'310'}});
  await waitFor(()=>expect(api.invoke.mock.calls.some(([,request])=>request.params.nerK===310&&request.params.withChart===1)).toBe(true));
  await waitFor(()=>{expect(preview()).toContain('目标时刻：2040-01-01');expect(preview()).toContain('310.00 × ln');});
});
