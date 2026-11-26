import { act, renderHook } from '@testing-library/react';
import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import {readFileSync} from 'node:fs';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import oracle from './fixtures/ai-india-mount-v3132-oracle.json';
import {indiaTableSettingsStore} from '../src/platform/india/indiaTableSettings';
import {clearIndiaTransitCache} from '../src/platform/india/indiaTransitStore';

const {transitRpc}=vi.hoisted(()=>({transitRpc:vi.fn()}));
vi.mock('../src/platform/tauriBridge',async original=>({...await original<any>(),invokeUniversalBackendRpc:transitRpc}));
const transit=JSON.parse(readFileSync('../rust/horosa-india/test-data/india-tables-v314.json','utf8')).transits[0];
beforeEach(()=>{
  localStorage.clear();indiaTableSettingsStore.reset();indiaTableSettingsStore.save({transitPlanet:'Sun'});clearIndiaTransitCache();
  transitRpc.mockReset();transitRpc.mockResolvedValue({Result:transit.result});
});

const source = {
  id: 'synthetic-india', name: '合成命盘',
  params: { date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, chartnum: 1 },
  settings: { india: { indiaChartnum: 9, indiaExtraVargas: [9, 7], indiaDashaSystem: 'chara',
    indiaDashaVariants: { rasiAntarSplit: 'equal' } } },
};
const chartFor = (number: number) => structuredClone(oracle.results[String(number) as '1' | '7' | '9']);
afterEach(() => vi.useRealTimers());

describe('印度自动挂载完整入口', () => {
  it('全部印度别名使用源档西盘口径及独立印度设置附注，缓存也保留附注', async () => {
    const cache = createTechniqueComputationCache();
    const calculate = vi.fn(async (_kind: string, params: any) => ({ result: chartFor(params.chartnum) }));
    const keys = ['indiachart', 'vedic', 'nakshatra', 'dasha'];
    const result = await prepareSingleTechniqueResults(source, keys, { calculate, cache });
    for (const key of keys) {
      expect(result.self[key]?.status, key).toBe('ready');
      expect(result.self[key]?.content, key).toContain('回归黄道，Alcabitus');
      expect(result.self[key]?.sourceNote, key).toContain('恒星黄道·Lahiri / Chitrapaksha，整宫制 Whole Sign');
    }
    const cached = await prepareSingleTechniqueResults(source, keys, { calculate, cache });
    for (const key of keys) expect(cached.self[key]?.sourceNote, key).toBe(result.self[key]?.sourceNote);
    const sidereal = { ...source, params: { ...source.params, hsys: 0, zodiacal: 1 } };
    const alternate = await prepareSingleTechniqueResults(sidereal, ['indiachart'], { calculate });
    expect(alternate.self.indiachart?.content).toContain('恒星黄道，整宫制');
    expect(alternate.self.indiachart?.sourceNote).toContain('恒星黄道·Lahiri / Chitrapaksha，整宫制 Whole Sign');
  });

  it('三旗盘用原生 month 字段提供十二月净分，完整性检查仍能通过',async()=>{
    const annual=JSON.parse(readFileSync('../rust/horosa-india/test-data/india-annual-oracle.json','utf8')).cases[0];
    const current={...source,settings:{india:{indiaChartnum:1,indiaTripataki:1}}};
    const calculate=vi.fn(async()=>{const chart:any=chartFor(1);return {result:{...chart,jyotish:{...chart.jyotish,tripataki:annual.tripataki}}};});
    const result=await prepareSingleTechniqueResults(current,['indiachart'],{calculate});
    expect(result.self.indiachart?.status,result.self.indiachart?.content).toBe('ready');
    expect(result.self.indiachart?.content).toContain('[Tripataki 三旗盘逐月净分]');
    expect(result.self.indiachart?.content).toContain('1:'+annual.tripataki.byCenter.moon.months[0].score.net);
    expect(result.self.indiachart?.content).not.toMatch(/\bundefined\b|\bNaN\b/);
  });

  it('主盘 D9 和附加 D7 分别请求，时间、位置、口径及选项一致', async () => {
    const requests: any[] = [];
    const calculate = vi.fn(async (kind: string, params: any) => {
      expect(kind).toBe('india'); requests.push(params);
      return { result: chartFor(params.chartnum) };
    });
    const result = await prepareSingleTechniqueResults(source, ['indiachart'], { calculate });
    expect(result.self.indiachart?.status, result.self.indiachart?.content).toBe('ready');
    expect(result.self.indiachart?.content).toContain('分盘：D9');
    expect(result.self.indiachart?.content).toContain('[附加分盘]');
    expect(result.self.indiachart?.content).toContain('── D7 子嗣 ──');
    expect(result.self.indiachart?.content).not.toContain('── D9 合作 ──');
    expect(requests.map(item => item.chartnum)).toEqual([9, 7]);
    for (const request of requests) expect(request).toMatchObject({ date: '1990-01-01', time: '12:00:00',
      zone: '+08:00', lat: 39.9, lon: 116.4, indiaHsys: 0, indiaAyanamsa: 'lahiri', indiaNodeType: 'mean',
      dashaSystem: 'chara', dashaVariants: '{"rasiAntarSplit":"equal"}' });
  });

  it('主盘或附加盘回包属于错误分盘时整层拒绝', async () => {
    const wrongMain = vi.fn(async () => ({ result: chartFor(1) }));
    const mainResult = await prepareSingleTechniqueResults(source, ['indiachart'], { calculate: wrongMain });
    expect(mainResult.self.indiachart?.status).toBe('missing');
    expect(wrongMain).toHaveBeenCalledTimes(1);
    const wrongExtra = vi.fn(async () => ({ result: chartFor(9) }));
    const extraResult = await prepareSingleTechniqueResults(source, ['indiachart'], { calculate: wrongExtra });
    expect(extraResult.self.indiachart?.status).toBe('missing');
    expect(wrongExtra).toHaveBeenCalledTimes(2);
  });

  it('附加盘计算被取消时不发布或缓存不完整结果', async () => {
    const controller = new AbortController();
    const cache = createTechniqueComputationCache();
    const calculate = vi.fn(async (_kind: string, params: any) => {
      if (params.chartnum === 7) controller.abort();
      return { result: chartFor(params.chartnum) };
    });
    await expect(prepareSingleTechniqueResults(source, ['indiachart'], { calculate, cache, signal: controller.signal })).rejects.toThrow('取消');
    expect(cache.get(source, 'indiachart')).toBeUndefined();
  });

  it('附加盘选项变化使同一命盘缓存失效', async () => {
    const cache = createTechniqueComputationCache();
    const calculate = vi.fn(async (_kind: string, params: any) => ({ result: chartFor(params.chartnum) }));
    const first = await prepareSingleTechniqueResults(source, ['indiachart'], { calculate, cache });
    expect(first.self.indiachart?.status).toBe('ready');
    await prepareSingleTechniqueResults(source, ['indiachart'], { calculate, cache });
    expect(calculate).toHaveBeenCalledTimes(2);
    const changed = { ...source, settings: { india: { ...source.settings.india, indiaExtraVargas: [9] } } };
    const next = await prepareSingleTechniqueResults(changed, ['indiachart'], { calculate, cache });
    expect(next.self.indiachart?.status).toBe('ready');
    expect(next.self.indiachart?.content).not.toContain('[附加分盘]');
    expect(calculate).toHaveBeenCalledTimes(3);
  });

  it('同一命盘的印度技法共享主盘与附加盘计算', async () => {
    const calculate = vi.fn(async (_kind: string, params: any) => ({ result: chartFor(params.chartnum) }));
    const result = await prepareSingleTechniqueResults(source, ['indiachart', 'nakshatra', 'dasha'], { calculate });
    expect(calculate.mock.calls.map(([, params]) => params.chartnum)).toEqual([9, 7]);
    for (const key of ['indiachart', 'nakshatra', 'dasha']) {
      expect(result.self[key]?.status).toBe('ready');
      expect(result.self[key]?.content).toContain('── D7 子嗣 ──');
    }
  });
  it('穿界失败保留真实本命及附加盘并标明部分缺失，不能缓存为完整层',async()=>{
    transitRpc.mockRejectedValueOnce(Error('offline'));
    const cache=createTechniqueComputationCache();
    const calculate=vi.fn(async (_kind:string,params:any)=>({result:chartFor(params.chartnum)}));
    const keys=['indiachart','nakshatra','dasha'];
    const result=await prepareSingleTechniqueResults(source,keys,{calculate,cache});
    for(const key of keys){
      expect(result.self[key],key).toMatchObject({status:'ready',partial:true});
      expect(result.self[key]?.content).toContain('[穿界时刻未提供]');
      expect(result.self[key]?.content).toContain('── D7 子嗣 ──');
      expect(cache.get(source,key),key).toBeUndefined();
    }
  });
});

describe('印度挂载时钟与页面唤醒', () => {
  it('分钟边界和页面恢复可见都会触发重算', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T04:00:10Z'));
    const { result, unmount } = renderHook(() => useProgressionDateRevision(source, null, ['indiachart']));
    const signature = pairComputationSignature(source, null, ['indiachart']);
    const start = result.current;
    act(() => { vi.advanceTimersByTime(50_100); });
    expect(result.current).toBeGreaterThan(start);
    expect(pairComputationSignature(source, null, ['indiachart'])).not.toBe(signature);
    const beforeWake = result.current;
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(result.current).toBeGreaterThan(beforeWake);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
