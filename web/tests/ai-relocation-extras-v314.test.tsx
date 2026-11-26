import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { buildSingleTechniqueContext, pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { detailSettings, notifyChartDetailSettingsChanged } from '../src/renderers/deck/astroChartDetailSettings';
import { __resetClassicalGlobalsCacheForTest } from '../src/renderers/astroClassical/classicalChartGlobals';
import { buildAuxiliaryExportDocument } from '../src/platform/aiExport';
import { __resetTechniqueSnapshots, saveTechniqueSnapshot } from '../src/ai/techniqueSnapshots';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { withNatalPlanetSign } from '../src/ai/relocationMountComputation';
import { relocationExtrasFingerprint } from '../src/ai/relocationSettings';
import { v315DerivedSnapshotExpected } from './support/westernSnapshotReference';

const { predictive, universal } = vi.hoisted(() => ({ predictive: vi.fn(), universal: vi.fn() }));
vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: predictive }));
vi.mock('../src/platform/tauriBridge', () => ({ invokeUniversalBackendRpc: universal, calculateChartNative: vi.fn(), isTauri: () => false }));
const oracle = JSON.parse(gunzipSync(readFileSync('tests/fixtures/ai-relocation-mount-v314-oracle.json.gz')).toString('utf8'));
const item = oracle.cases[0];
function setup() {
  const source = { id: 'relocation-synthetic', kind: 'astrology', params: { ...item.params }, settings: { relocation: { ...item.target } } };
  const calculate = vi.fn(async (_kind: string, params: any) => ({ kind: 'astrology', params, result: structuredClone(item.natal) }));
  predictive.mockImplementation(async (_endpoint, request) => {
    if (request.method === 'relocation') return structuredClone(item.result);
    if (request.method === 'chartdetails') return request.params.detailTable === 'perfections'
      ? { birth: item.details.birth, variant: item.details.variant, perfections: structuredClone(item.details.perfections) }
      : structuredClone(item.details);
    throw Error(`unexpected method ${request.method}`);
  });
  universal.mockImplementation(async endpoint => {
    if (endpoint !== 'astroextra/analysis') throw Error(`unexpected endpoint ${endpoint}`);
    return { ResultCode: 0, Result: structuredClone(item.classical) };
  });
  return { source, calculate, cache: createTechniqueComputationCache() };
}
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); __resetTechniqueSnapshots(); __resetClassicalGlobalsCacheForTest(); vi.clearAllMocks(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); __resetClassicalGlobalsCacheForTest(); });

describe('3.14 重置盘完整挂载', () => {
  it('只借本命星座断语，并按目标地点取得完整细节与古典格局', async () => {
    const { source, calculate } = setup();
    const computed = await prepareSingleTechniqueResults(source, ['relocation'], { calculate });
    expect(computed.self.relocation!.content).toBe(v315DerivedSnapshotExpected(item.expected));
    expect(computed.self.relocation?.partial).not.toBe(true);
    const details = predictive.mock.calls.filter(([, request]) => request.method === 'chartdetails');
    expect(details).toHaveLength(2);
    for (const [, request] of details) expect(request.params).toMatchObject({ date: item.params.date, time: item.params.time, zone: '+08:00', lat: '51n30', lon: '0w07' });
    expect(universal).toHaveBeenCalledWith('astroextra/analysis', expect.objectContaining({ date: item.params.date, zone: '+08:00', lat: '51n30', lon: '0w07' }));
    const relocated = { ...structuredClone(item.result.chart), predict: { PlanetHouse: { local: 'target' } } };
    const original = structuredClone(relocated);
    const enriched = withNatalPlanetSign(relocated, { ...item.natal, predict: { ...item.natal.predict, PlanetHouse: { natal: 'forbidden' } } });
    expect(enriched.predict).toEqual({ PlanetHouse: { local: 'target' }, PlanetSign: item.natal.predict.PlanetSign });
    expect(relocated).toEqual(original);
  });

  it.each(['details', 'classical'])('%s 失败保留另一段，标明不完整且下次重试', async failed => {
    const { source, calculate, cache } = setup();
    const normal = predictive.getMockImplementation()!;
    const analysis = universal.getMockImplementation()!;
    let broken = true;
    predictive.mockImplementation((endpoint, request) => broken && failed === 'details' && request.method === 'chartdetails'
      ? Promise.reject(Error('synthetic details unavailable')) : normal(endpoint, request));
    universal.mockImplementation((endpoint, params) => broken && failed === 'classical'
      ? Promise.reject(Error('synthetic analysis unavailable')) : analysis(endpoint, params));
    const first = await prepareSingleTechniqueResults(source, ['relocation'], { calculate, cache });
    expect(first.self.relocation).toMatchObject({ status: 'ready', partial: true });
    expect(buildSingleTechniqueContext(source, ['relocation'], { computed: first }).layers[0]?.partial).toBe(true);
    expect(first.self.relocation?.content).toContain('[重置盘]');
    expect(first.self.relocation?.content).toContain(failed === 'details' ? '[古典格局]' : '[盘面细节]');
    expect(first.self.relocation?.content).toContain(failed === 'details' ? '[盘面细节未提供]' : '[古典格局未提供]');
    broken = false;
    const second = await prepareSingleTechniqueResults(source, ['relocation'], { calculate, cache });
    expect(second.self.relocation!.content).toBe(v315DerivedSnapshotExpected(item.expected));
    expect(second.self.relocation?.partial).not.toBe(true);
    const requests = predictive.mock.calls.length;
    await prepareSingleTechniqueResults(source, ['relocation'], { calculate, cache });
    expect(predictive).toHaveBeenCalledTimes(requests);
    expect(calculate).toHaveBeenCalledTimes(2);
  });

  it('细节计算口径变化使签名失效并触发挂载重算，切换当前表不影响签名', async () => {
    const { source } = setup();
    const original = pairComputationSignature(source, null, ['relocation']);
    const hook = renderHook(() => useProgressionDateRevision(source, null, ['relocation']));
    const before = hook.result.current;
    act(() => { detailSettings.save({ detailVariant: 'classic' }); notifyChartDetailSettingsChanged(); });
    expect(hook.result.current).toBeGreaterThan(before);
    expect(pairComputationSignature(source, null, ['relocation'])).not.toBe(original);
    const changed = pairComputationSignature(source, null, ['relocation']);
    detailSettings.save({ detailTable: 'hyleg' });
    expect(pairComputationSignature(source, null, ['relocation'])).toBe(changed);
    hook.unmount();
  });

  it('直接使用页面的不完整资料时，单盘上下文仍标明缺失', () => {
    const { source } = setup();
    const result = buildSingleTechniqueContext(source, ['relocation'], { snapshots: [{
      module: 'relocation', version: 1, createdAt: '2026-11-15T00:00:00Z',
      content: '[重置盘]\n可用四角\n[古典格局未提供] 请重试。',
      meta: { sourceSignature: sourceSignature(source), relocationParams: item.params,
        relocationExtrasFingerprint: relocationExtrasFingerprint(item.params), partial: true },
    }] });
    expect(result.layers[0]).toMatchObject({ status: 'ready', partial: true });
    expect(result.layers[0]?.content).toContain('可用四角');
    expect(result.missingTechniques).toContain('重置盘');
  });

  it('计算期间换细节算法后丢弃迟到正文', async () => {
    const { source, calculate } = setup();
    const normal = predictive.getMockImplementation()!;
    let finish!: (result: unknown) => void;
    predictive.mockImplementation((endpoint, request) => request.method === 'chartdetails' && request.params.detailTable !== 'perfections'
      ? new Promise(resolve => { finish = resolve; }) : normal(endpoint, request));
    const task = prepareSingleTechniqueResults(source, ['relocation'], { calculate });
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
    detailSettings.save({ detailVariant: 'classic' });
    finish(structuredClone(item.details));
    const computed = await task;
    expect(computed.self.relocation?.status).toBe('missing');
    expect(computed.self.relocation?.content).toMatch(/设置|口径|变化/);
    expect(computed.self.relocation?.content).not.toContain('[盘面细节]');
  });
});

it.each(['hellenastro', 'dwadasamsa', 'harmonic', 'draconic', 'relocation'])('从 %s 辅盘导出时使用该盘正文和来源身份', kind => {
  const chart: any = { kind: 'germany', params: item.params };
  saveTechniqueSnapshot(kind, '当前派生盘正文', { sourceSignature: sourceSignature(chart),
    ...(kind === 'relocation' ? { relocationParams: item.params, relocationExtrasFingerprint: relocationExtrasFingerprint(item.params) } : {}) });
  const document = buildAuxiliaryExportDocument({ subtab: { id: kind, label: '当前辅盘' }, chart });
  expect(document).toMatchObject({ hasSnapshot: true });
  expect(document?.text).toContain(`（${kind}）`);
  expect(document?.text).toContain('当前派生盘正文');
  expect(buildAuxiliaryExportDocument({ subtab: { id: kind, label: '当前辅盘' }, chart: { ...chart, params: { ...item.params, date: '2001/01/01' } } })?.hasSnapshot).toBe(false);
});

it('重置盘导出在正文外解释传统标记并保留参考正文', () => {
  const chart: any = { kind: 'germany', params: item.params };
  saveTechniqueSnapshot('relocation', item.expected, { sourceSignature: sourceSignature(chart),
    relocationParams: item.params, relocationExtrasFingerprint: relocationExtrasFingerprint(item.params) });
  const document = buildAuxiliaryExportDocument({ subtab: { id: 'relocation', label: '重置盘' }, chart })!;
  const [header, body] = document.text.split('\n──────── 判读文本 ────────\n\n');
  expect(header).toContain('不能用于判断受孕或胎儿性别');
  expect(body).toBe(item.expected);
});
