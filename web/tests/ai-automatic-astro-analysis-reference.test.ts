import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import * as bridge from '../src/platform/tauriBridge';
import pcFixture from '../../pc-contract/fixtures/complete-natal.json';
import { act, renderHook } from '@testing-library/react';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { GLOBAL_SETTINGS_EVENT } from '../src/shell/globalSettings';
import { CLASSICAL_GLOBALS_EVENT } from '../src/renderers/astroClassical/classicalChartGlobals.js';
import detailsReference from '../../rust/horosa-western/test-data/chart-details-v314.json';
import perfectionsReference from '../../rust/horosa-western/test-data/perfections-v314.json';

const source = {
  id: 'astro-analysis-counterexample',
  params: { date: '2000-01-01', time: '12:34:56', zone: '+08:00', latitude: 26 + 4 / 60, longitude: 119 + 19 / 60 },
};
const astro = pcFixture.result.primary.response.Result;
const classical = { almutem: { winner: 'Mars', totals: { Mars: 3 } } };
const detailResponse = (body: any) => body.params.detailTable === 'perfections'
  ? { perfections: perfectionsReference.cases[0]!.expected } : detailsReference.cases[0]!.expected;

afterEach(() => vi.restoreAllMocks());

describe('自动挂载星盘的古典格局', () => {
  it('按本盘请求分析并在本命正文末尾附加实际返回的古典格局', async () => {
    const rpc = vi.spyOn(bridge, 'invokeUniversalBackendRpc').mockImplementation(async (endpoint, body) => ({
      ResultCode: 0, Result: endpoint === 'astroextra/analysis' ? classical : detailResponse(body),
    }));
    const actual = await prepareSingleTechniqueResults(source, ['astrochart'], {
      calculate: async (_kind, params) => ({ params, result: astro }),
    });
    expect(actual.self.astrochart?.status, actual.self.astrochart?.content).toBe('ready');
    expect(rpc).toHaveBeenCalledWith('astroextra/analysis', expect.objectContaining({
      date: '2000-01-01', time: '12:34:56', zone: '+08:00', lat: 26 + 4 / 60, lon: 119 + 19 / 60,
    }));
    expect(actual.self.astrochart?.content).toContain('[古典格局]');
    expect(actual.self.astrochart?.content).toContain('Almuten 总主：火');
  });

  it('同盘多个星盘层共享分析；失败时保留本命正文并在下次挂载重试', async () => {
    let firstAnalysis = true;
    const rpc = vi.spyOn(bridge, 'invokeUniversalBackendRpc').mockImplementation(async (endpoint, body) => {
      if (endpoint === 'astroextra/analysis' && firstAnalysis) { firstAnalysis = false; throw Error('分析暂不可用'); }
      return { ResultCode: 0, Result: endpoint === 'astroextra/analysis' ? classical : detailResponse(body) };
    });
    const analysisCalls = () => rpc.mock.calls.filter(([endpoint]) => endpoint === 'astroextra/analysis');
    const cache = createTechniqueComputationCache();
    const calculate = async (_kind: string, params: any) => ({ params, result: astro });
    const first = await prepareSingleTechniqueResults(source, ['astrochart', 'aspects'], { cache, calculate });
    expect(first.self.astrochart?.status).toBe('ready');
    expect(first.self.astrochart?.partial).toBe(true);
    expect(first.self.astrochart?.content).toContain('古典格局未提供');
    expect(analysisCalls()).toHaveLength(1);
    const second = await prepareSingleTechniqueResults(source, ['astrochart', 'aspects'], { cache, calculate });
    expect(analysisCalls()).toHaveLength(2);
    expect(second.self.astrochart?.partial).not.toBe(true);
    expect(second.self.astrochart?.content).toContain('Almuten 总主：火');
    expect(second.self.aspects?.content).toContain('Almuten 总主：火');
    await prepareSingleTechniqueResults(source, ['astrochart', 'aspects'], { cache, calculate });
    expect(analysisCalls()).toHaveLength(2);
  });

  it('古典与埃及设置变更唤醒已挂载星盘', () => {
    const { result, unmount } = renderHook(() => useProgressionDateRevision(source, null, ['astrochart']));
    act(() => window.dispatchEvent(new Event(CLASSICAL_GLOBALS_EVENT)));
    expect(result.current).toBe(1);
    act(() => window.dispatchEvent(new Event(GLOBAL_SETTINGS_EVENT)));
    expect(result.current).toBe(2);
    act(() => window.dispatchEvent(new Event('horosa:egypt-school-changed')));
    expect(result.current).toBe(3);
    unmount();
  });
});
