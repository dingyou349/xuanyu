import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import oracle from '../../rust/horosa-contract/tests/fixtures/ai-xianqin-reference-v3132.json';
import { createTechniqueComputationCache, prepareSingleTechniqueResults, sourceParams } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { setYanqinSchool } from '../src/platform/yanqin/yanqinStore.js';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('../src/platform/tauriBridge', () => ({ invokeUniversalBackendRpc: rpc }));
const cases: any[] = oracle.cases;
const sourceOf = (item: any) => ({ id: 'synthetic', params: { ...item.params, latitude: 39.9, longitude: 116.4 } });
afterEach(() => { setYanqinSchool('chibenli'); rpc.mockReset(); });

describe('演禽命盘计算接线', () => {
  it.each(cases)('取得真实主盘和出生农历后拼接完整参考正文 %#', async item => {
    setYanqinSchool('chibenli');
    expect(sourceParams(sourceOf(item), 'xianqin').date).toBe(item.params.date);
    const auto = item.params.calendarMode
      ? cases.find(c => !c.params.calendarMode && c.params.date === item.params.date && c.params.gender === item.params.gender)
      : item;
    const calculate = vi.fn(async (_kind: string, params: Record<string, any>) => ({ result: params.calendarMode ? item.expected : auto.expected }));
    const result = await prepareSingleTechniqueResults(sourceOf(item), ['xianqin'], { calculate });
    expect(result.self.xianqin?.status).toBe('ready');
    expect(result.self.xianqin?.content).toBe(`${item.expected.snapshot}\n\n${item.yanfa}`);
    expect(calculate).toHaveBeenCalledTimes(item.params.calendarMode ? 2 : 1);
    if (item.params.calendarMode) {
      const args = calculate.mock.calls.map((call: any[]) => call[1]);
      expect(args.some(p => p.calendarMode === item.params.calendarMode)).toBe(true);
      expect(args.some(p => !p.calendarMode && p.lunarYear == null && p.lunarMonth == null && p.lunarDay == null)).toBe(true);
    }
  });

  it('默认出口调用本机演禽接口并核对返回码', async () => {
    const item = cases[0];
    rpc.mockResolvedValueOnce({ ResultCode: 0, Result: item.expected });
    const result = await prepareSingleTechniqueResults(sourceOf(item), ['xianqin']);
    expect(result.self.xianqin?.status).toBe('ready');
    expect(rpc).toHaveBeenCalledWith('mingother/xianqin/main', item.params);
    rpc.mockResolvedValueOnce({ ResultCode: 1, Result: item.expected });
    const failed = await prepareSingleTechniqueResults(sourceOf(item), ['xianqin']);
    expect(failed.self.xianqin?.status).toBe('missing');
  });

  it('流派变化会使签名和缓存失效，并通知界面重算', async () => {
    const item = cases[0];
    const source = sourceOf(item);
    const cache = createTechniqueComputationCache();
    const calculate = vi.fn(async () => ({ result: item.expected }));
    setYanqinSchool('chibenli');
    const { result: revision, unmount } = renderHook(() => useProgressionDateRevision(null, null, ['xianqin']));
    const first = await prepareSingleTechniqueResults(source, ['xianqin'], { calculate, cache });
    act(() => setYanqinSchool('fenghuang'));
    expect(revision.current).toBeGreaterThan(0);
    expect(pairComputationSignature(source, null, ['xianqin'])).not.toBe(first.signature);
    const second = await prepareSingleTechniqueResults(source, ['xianqin'], { calculate, cache });
    expect(second.self.xianqin?.content).not.toBe(first.self.xianqin?.content);
    expect(calculate).toHaveBeenCalledTimes(2);
    unmount();
  });
});
