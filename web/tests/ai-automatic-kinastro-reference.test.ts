import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, preparePairTechniqueResults, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { sanitizeCalculateBody } from '../src/platform/calculateContractParams';
import { buildKinAstroSnapshotText } from '../src/ai/original/eastern';
import { act, renderHook } from '@testing-library/react';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { GLOBAL_SETTINGS_EVENT } from '../src/shell/globalSettings';
import oracle from './fixtures/ai-kinastro-mount-v313-oracle.json';

const cases: any[] = oracle.cases;
beforeEach(() => localStorage.clear());

describe('命盘自动挂载的 kinastro 技法', () => {
  it.each(cases)('$kind 与参考端完整正文一致 %#', async item => {
    const source = { id: 'synthetic', params: item.params, settings: { [item.kind]: item.options } };
    const calculate = vi.fn(async (_kind: string, _params: Record<string, any>) => ({ result: { ...item.pan, snapshot: item.snapshot } }));
    const result = await prepareSingleTechniqueResults(source, [item.kind], { calculate });
    expect(result.self[item.kind]?.status).toBe('ready');
    expect(result.self[item.kind]?.content).toBe(item.snapshot);
    const params = calculate.mock.calls[0]?.[1] as any;
    expect(calculate.mock.calls[0]?.[0]).toBe(item.kind);
    expect(params.gender).toBe(item.params.gender === 'female' ? 0 : 1);
    for (const [key, value] of Object.entries(item.options)) {
      expect(params[key]).toEqual(key === 'after23NewDay' || key === 'lateZiHourUseNextDay' || key === 'nanjiAfterLichun' ? value === 1 || value === '1' || value === true : value);
    }
  });

  it.each(cases)('$kind 的正文可由盘面重建 %#', item => {
    expect(buildKinAstroSnapshotText(item.pan).trim()).toBe(item.snapshot.trim());
  });

  it.each(['fendjing', 'beiji', 'nanji', 'chunzi'])('%s 的请求保留性别与日界', kind => {
    const body: any = sanitizeCalculateBody({ kind, params: { date: '1988-05-20', time: '23:30:00', zone: '+08:00', latitude: 31.2, longitude: 121.5,
      gender: 'female', options: { after23NewDay: false, lateZiHourUseNextDay: true } } });
    expect(body.params.options[`${kind}Sex`]).toBe('female');
    if (kind !== 'beiji') expect(body.params.options).toMatchObject({ after23NewDay: false, lateZiHourUseNextDay: true });
  });

  it('拒绝错误时间、性别、日界或不完整结果', async () => {
    const item = cases.find(x => x.kind === 'chunzi');
    const source = { id: 'synthetic', params: item.params, settings: { chunzi: item.options } };
    for (const bad of [
      { ...item.pan, timeStr: '10:00:00' }, { ...item.pan, gender: '男' },
      { ...item.pan, dayBoundary: { ...item.pan.dayBoundary, after23NewDay: 1 } },
      { ...item.pan, dayBoundary: { ...item.pan.dayBoundary, after23NewDay: null } },
      { ...item.pan, sections: [] },
    ]) {
      const result = await prepareSingleTechniqueResults(source, ['chunzi'], { calculate: async () => ({ result: { ...bad, snapshot: item.snapshot } }) });
      expect(result.self.chunzi?.status).toBe('missing');
    }
  });

  it('参考档案中的字符串选项转换为契约类型，空值交给默认值', async () => {
    const item = cases.find(x => x.kind === 'nanji' && x.options.nanjiMode === 'manual' && x.options.nanjiDayZhi === '子');
    const source = { id: 'synthetic', params: item.params, settings: { nanji: { ...item.options,
      nanjiLunarYear: '2000', nanjiSolarMonth: '4', nanjiAfterLichun: '0', nanjiSection: '' } } };
    const calculate = vi.fn(async (_kind: string, _params: Record<string, any>) => ({ result: { ...item.pan, snapshot: item.snapshot } }));
    const result = await prepareSingleTechniqueResults(source, ['nanji'], { calculate });
    expect(result.self.nanji?.status).toBe('ready');
    expect(calculate.mock.calls[0][1]).toMatchObject({ nanjiLunarYear: 2000, nanjiSolarMonth: 4, nanjiAfterLichun: false });
    expect(calculate.mock.calls[0][1].nanjiSection).toBeUndefined();
  });

  it('不同命盘分别计算，不能串用另一份结果', async () => {
    const a = cases.find(x => x.kind === 'fendjing' && x.params.date === '1988-05-20');
    const b = cases.find(x => x.kind === 'fendjing' && x.params.date === '2024-02-03' && x.options.after23NewDay === 0);
    const source = (item: any, id: string) => ({ id, params: item.params, settings: { fendjing: item.options } });
    const calculate = vi.fn(async (_kind: string, params: Record<string, any>) => {
      const item = params.date === a.params.date ? a : b;
      return { result: { ...item.pan, snapshot: item.snapshot } };
    });
    const result = await preparePairTechniqueResults(source(a, 'a'), source(b, 'b'), ['fendjing'], { calculate });
    expect(result.self.fendjing?.content).toBe(a.snapshot);
    expect(result.partner.fendjing?.content).toBe(b.snapshot);
    expect(calculate).toHaveBeenCalledTimes(2);
  });

  it('全局日界改变后，签名与缓存随之更新', async () => {
    const first = cases.find(x => x.kind === 'fendjing' && x.params.date === '1988-05-20' && x.options.after23NewDay === 1 && x.options.lateZiHourUseNextDay === 1);
    const second = cases.find(x => x.kind === 'fendjing' && x.params.date === '1988-05-20' && x.options.after23NewDay === 0 && x.options.lateZiHourUseNextDay === 0);
    const source = { id: 'synthetic', params: first.params };
    const cache = createTechniqueComputationCache();
    const calculate = vi.fn(async (_kind: string, params: Record<string, any>) => {
      const item = params.after23NewDay ? first : second;
      return { result: { ...item.pan, snapshot: item.snapshot } };
    });
    const before = await prepareSingleTechniqueResults(source, ['fendjing'], { calculate, cache });
    expect(before.self.fendjing?.content).toBe(first.snapshot);
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'today' }));
    expect(pairComputationSignature(source, null, ['fendjing'])).not.toBe(before.signature);
    const after = await prepareSingleTechniqueResults(source, ['fendjing'], { calculate, cache });
    expect(after.self.fendjing?.content).toBe(second.snapshot);
    expect(calculate).toHaveBeenCalledTimes(2);
  });

  it('日界设置事件使已选技法在界面重新计算', () => {
    const { result, unmount } = renderHook(() => useProgressionDateRevision(null, null, ['nanji']));
    expect(result.current).toBe(0);
    act(() => window.dispatchEvent(new Event(GLOBAL_SETTINGS_EVENT)));
    expect(result.current).toBe(1);
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'globalSetup' })));
    expect(result.current).toBe(2);
    unmount();
  });
});
