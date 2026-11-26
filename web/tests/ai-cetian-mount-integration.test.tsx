import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import oracle from '../../rust/horosa-cnyibu/test-data/ai-cetian-reference-v3132.json';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('../src/platform/tauriBridge', () => ({ invokeUniversalBackendRpc: rpc }));
const item: any = oracle.cases[0];
const source = { id: 'synthetic-cetian', params: { ...item.params } };
const pan = { ...item.expected, gender: item.expected.cetian.gender,
  cetian: { ...item.expected.cetian, completeCetianAvailable: true, coreChartAvailable: true } };
afterEach(() => { localStorage.removeItem('horosa.cetian.settings.v1'); rpc.mockReset(); });

describe('策天命盘自动挂载接线', () => {
  it('使用专属接口返回完整参考正文，并拒绝错误响应', async () => {
    rpc.mockResolvedValueOnce({ ResultCode: 0, Result: pan });
    const result = await prepareSingleTechniqueResults(source, ['cetian']);
    expect(result.self.cetian?.status).toBe('ready');
    expect(result.self.cetian?.content).toBe(item.expected.snapshot);
    expect(rpc).toHaveBeenCalledWith('mingother/cetian/ai-mount', expect.objectContaining({
      date: item.params.date, gender: 'female', method: 'book', liunianYear: 2026,
    }));
    rpc.mockResolvedValueOnce({ ResultCode: 1, Result: pan });
    expect((await prepareSingleTechniqueResults(source, ['cetian'])).self.cetian?.status).toBe('missing');
  });

  it('工作台设置变化通知界面，并使来源签名和缓存失效', async () => {
    const base = { ...source, params: { ...source.params } };
    delete (base.params as any).method;
    delete (base.params as any).liunianYear;
    localStorage.setItem('horosa.cetian.settings.v1', JSON.stringify({ cetianMethod: 'book', cetianLiunianYear: 2026 }));
    const cache = createTechniqueComputationCache();
    const calculate = vi.fn(async () => ({ result: pan }));
    const { result: revision, unmount } = renderHook(() => useProgressionDateRevision(null, null, ['cetian']));
    const first = await prepareSingleTechniqueResults(base, ['cetian'], { calculate, cache });
    expect(first.self.cetian?.status).toBe('ready');
    act(() => {
      localStorage.setItem('horosa.cetian.settings.v1', JSON.stringify({ cetianMethod: 'kentang', cetianLiunianYear: 2026 }));
      window.dispatchEvent(new Event('horosa:cetian-settings-changed'));
    });
    expect(revision.current).toBeGreaterThan(0);
    expect(pairComputationSignature(base, null, ['cetian'])).not.toBe(first.signature);
    const second = await prepareSingleTechniqueResults(base, ['cetian'], { calculate, cache });
    expect(second.self.cetian?.status).toBe('missing');
    expect(calculate).toHaveBeenCalledTimes(2);
    unmount();
  });
});
