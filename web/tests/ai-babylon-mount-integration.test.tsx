import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import oracle from './fixtures/ai-babylon-mount-v313-oracle.json';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { __resetClassicalGlobalsCacheForTest, setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals';
import { invokeUniversalBackendRpc } from '../src/platform/tauriBridge';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {clearBabylonSkyCache} from '../src/platform/babylon/babylonSkyStore';
import {buildBabylonSkySection} from '../src/platform/babylon/babylonSkyText';
const skyFixture=JSON.parse(readFileSync(resolve(process.cwd(),'../rust/horosa-western/test-data/babylon-tables-v314.json'),'utf8')).cases[0].result;

vi.mock('../src/platform/tauriBridge', () => ({
  invokeUniversalBackendRpc: vi.fn(), calculateChartNative: vi.fn(), isTauri: vi.fn(), invokeRustBackend: vi.fn(),
}));

const cases: any[] = oracle.cases;
beforeEach(() => { localStorage.clear(); __resetClassicalGlobalsCacheForTest();clearBabylonSkyCache(); vi.resetAllMocks(); });
afterEach(() => { localStorage.clear(); __resetClassicalGlobalsCacheForTest(); });

function mockEphemeris(item: any) {
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (endpoint: string, input: any) => {
    if(endpoint==='astroextra/babylontables')return {ResultCode:0,Result:structuredClone(skyFixture)} as any;
    expect(endpoint).toBe('astroextra/ephemeris');
    const row = item.requests.slice(1).find((entry: any) => entry.input.date === input.date && entry.input.endDate === input.endDate);
    if (!row) throw Error(`unexpected ephemeris request: ${input.date}`);
    return { ResultCode: 0, Result: structuredClone(row.result) } as any;
  });
}

describe('巴比伦命盘自动挂载接线', () => {
  it.each(cases)('$id 使用恒星黄道独立排盘和完整历象生成参考正文', async item => {
    mockEphemeris(item);
    const source = { id: `synthetic-${item.id}`, params: item.birth, settings: { babylon: item.settings } };
    const calculate = vi.fn(async (kind: string, params: any) => {
      expect(kind).toBe('astrology');
      expect(params).toMatchObject({ hsys: item.birth.hsys ?? 1, zodiacal: 1, siderealAyanamsa: 'aldebaran_15tau' });
      return { result: structuredClone(item.requests[0].result) };
    });
    const result = await prepareSingleTechniqueResults(source, ['babylon'], { calculate });
    expect(result.self.babylon?.status).toBe('ready');
    expect(result.self.babylon?.content).toBe(`${item.expected}\n${buildBabylonSkySection(skyFixture).join('\n')}`);
    expect(calculate).toHaveBeenCalledTimes(1);
  });

  it('古典设置变化通知界面并使来源签名和缓存失效', async () => {
    const item = cases[0];
    mockEphemeris(item);
    const source = { id: 'synthetic-settings', params: item.birth };
    const cache = createTechniqueComputationCache();
    const calculate = vi.fn(async (_kind: string, params: any) => { const result = structuredClone(item.requests[0].result); if (params.topocentricMoon !== undefined) result.params.topocentricMoon = params.topocentricMoon; return { result }; });
    const { result: revision, unmount } = renderHook(() => useProgressionDateRevision(source, null, ['babylon']));
    const first = await prepareSingleTechniqueResults(source, ['babylon'], { calculate, cache });
    expect(first.self.babylon?.status).toBe('ready');
    act(() => setClassicalChartGlobal('topocentricMoon', 1));
    expect(revision.current).toBeGreaterThan(0);
    expect(pairComputationSignature(source, null, ['babylon'])).not.toBe(first.signature);
    await prepareSingleTechniqueResults(source, ['babylon'], { calculate, cache });
    expect(calculate).toHaveBeenCalledTimes(2);
    expect(calculate.mock.calls[1]?.[1]).toMatchObject({ topocentricMoon: 1 });
    unmount();
  });
});
