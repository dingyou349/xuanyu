import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearDirectionCalculationCacheSource, loadDirectionCalculation, setDirectionCalculationCacheSource } from '../src/direction/directionCalculationCache';
import { __resetTechniqueSnapshots, clearDirectionSnapshotSource, saveTechniqueSnapshot } from '../src/ai/techniqueSnapshots';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { buildAllSnapshotsDocument } from '../src/shell/aiExportAll';
import { buildAiExportDocument } from '../src/platform/aiExport';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

describe('星运计算缓存控制', () => {
  beforeEach(() => { clearDirectionCalculationCacheSource(); setDirectionCalculationCacheSource('radix-1'); });
  afterEach(() => { clearDirectionCalculationCacheSource(); vi.unstubAllGlobals(); });

  it('reuses the same request when object key order differs', async () => {
    const compute = vi.fn(async () => ({ value: 1 }));
    expect(await loadDirectionCalculation('radix-1', 'progression', { year: 2000, options: { a: 1, b: 2 } }, compute)).toEqual({ value: 1 });
    expect(await loadDirectionCalculation('radix-1', 'progression', { options: { b: 2, a: 1 }, year: 2000 }, compute)).toEqual({ value: 1 });
    expect(compute).toHaveBeenCalledTimes(1);
  });

  it('coalesces in-flight work and returns an independent deep copy to every caller', async () => {
    const pending = deferred<{ chart: { objects: { lon: number }[] } }>();
    const compute = vi.fn(() => pending.promise);
    const first = loadDirectionCalculation('radix-1', 'progression', { year: 2000 }, compute);
    const second = loadDirectionCalculation('radix-1', 'progression', { year: 2000 }, compute);
    expect(compute).toHaveBeenCalledTimes(1);
    const nativeResult = { chart: { objects: [{ lon: 12 }] } };
    pending.resolve(nativeResult);
    const [a, b] = await Promise.all([first, second]);
    a.chart.objects[0].lon = 99;
    nativeResult.chart.objects[0].lon = 88;
    expect(b.chart.objects[0].lon).toBe(12);
    const c = await loadDirectionCalculation('radix-1', 'progression', { year: 2000 }, compute);
    expect(c.chart.objects[0].lon).toBe(12);
    b.chart.objects.push({ lon: 33 });
    expect(c.chart.objects).toHaveLength(1);
  });

  it('distinguishes every request field, channel, undefined, and signed zero', async () => {
    const compute = vi.fn(async () => ({ number: compute.mock.calls.length }));
    const run = (channel: string, request: unknown) => loadDirectionCalculation('radix-1', channel, request, compute);
    expect(await run('p', { a: 1, options: { ayan: 0, lat: 1 }, list: [1, 2] })).toEqual({ number: 1 });
    expect(await run('p', { a: 1, options: { ayan: 1, lat: 1 }, list: [1, 2] })).toEqual({ number: 2 });
    expect(await run('p', { a: 1, options: { ayan: 0, lat: 1 }, list: [2, 1] })).toEqual({ number: 3 });
    expect(await run('q', { a: 1, options: { ayan: 0, lat: 1 }, list: [1, 2] })).toEqual({ number: 4 });
    expect(await run('u', { value: undefined })).toEqual({ number: 5 });
    expect(await run('u', {})).toEqual({ number: 6 });
    expect(await run('z', { value: -0 })).toEqual({ number: 7 });
    expect(await run('z', { value: 0 })).toEqual({ number: 8 });
  });

  it('preserves undefined and negative zero in cached results', async () => {
    const compute = vi.fn(async () => ({ params: { optional: undefined, longitude: -0 } }));
    await loadDirectionCalculation('radix-1', 'p', {}, compute);
    const cached = await loadDirectionCalculation('radix-1', 'p', {}, compute);
    expect(Object.hasOwn(cached.params, 'optional')).toBe(true);
    expect(Object.is(cached.params.longitude, -0)).toBe(true);
    expect(compute).toHaveBeenCalledTimes(1);
  });

  it('does not cache or deduplicate missing, empty, or mismatched source IDs', async () => {
    const pending = deferred<number>();
    const compute = vi.fn(() => pending.promise);
    const calls = [null, undefined, '', 'other'].flatMap(id => [loadDirectionCalculation(id, 'p', {}, compute), loadDirectionCalculation(id, 'p', {}, compute)]);
    expect(compute).toHaveBeenCalledTimes(8);
    pending.resolve(1);
    await Promise.all(calls);
    await loadDirectionCalculation('radix-1', 'p', {}, compute);
    expect(compute).toHaveBeenCalledTimes(9);
    setDirectionCalculationCacheSource('radix-1');
    await loadDirectionCalculation('radix-1', 'p', {}, compute);
    expect(compute).toHaveBeenCalledTimes(9);
  });

  it('retries rejected and incomplete native charts and stores a complete result', async () => {
    const complete = { result: { chart: { objects: [{ id: 'Sun', lon: 12 }] } } };
    const compute = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ result: { chart: { objects: [] } } })
      .mockResolvedValueOnce({ result: { chart: {} } })
      .mockResolvedValueOnce(complete);
    const options = { cacheable: (value: any) => Array.isArray(value?.result?.chart?.objects) && value.result.chart.objects.length > 0 };
    const run = () => loadDirectionCalculation('radix-1', 'p', {}, compute, options);
    await expect(run()).rejects.toThrow('offline');
    expect(await run()).toEqual({ result: { chart: { objects: [] } } });
    expect(await run()).toEqual({ result: { chart: {} } });
    expect(await run()).toEqual(complete);
    expect(await run()).toEqual(complete);
    expect(compute).toHaveBeenCalledTimes(4);
  });

  it('invalidates an old flight even if the same source ID becomes current again', async () => {
    const old = deferred<{ value: string }>(), fresh = deferred<{ value: string }>();
    const compute = vi.fn().mockImplementationOnce(() => old.promise).mockImplementationOnce(() => fresh.promise);
    const oldCall = loadDirectionCalculation('radix-1', 'p', {}, compute);
    setDirectionCalculationCacheSource(null);
    setDirectionCalculationCacheSource('radix-1');
    const freshCall = loadDirectionCalculation('radix-1', 'p', {}, compute);
    old.resolve({ value: 'old' });
    expect(await oldCall).toEqual({ value: 'old' });
    const joined = loadDirectionCalculation('radix-1', 'p', {}, compute);
    expect(compute).toHaveBeenCalledTimes(2);
    fresh.resolve({ value: 'fresh' });
    expect(await freshCall).toEqual({ value: 'fresh' });
    expect(await joined).toEqual({ value: 'fresh' });
    expect(await loadDirectionCalculation('radix-1', 'p', {}, compute)).toEqual({ value: 'fresh' });
  });

  it('recomputes for a new calculation ID even with identical birth parameters', async () => {
    const compute = vi.fn().mockResolvedValueOnce('old').mockResolvedValueOnce('new');
    expect(await loadDirectionCalculation('radix-1', 'p', { date: '2000-01-01' }, compute)).toBe('old');
    setDirectionCalculationCacheSource('radix-2');
    expect(await loadDirectionCalculation('radix-2', 'p', { date: '2000-01-01' }, compute)).toBe('new');
    expect(compute).toHaveBeenCalledTimes(2);
  });

  it('does not let an older flight overwrite a newer bypass result', async () => {
    const old = deferred<{ value: string }>(), fresh = deferred<{ value: string }>();
    const compute = vi.fn().mockImplementationOnce(() => old.promise).mockImplementationOnce(() => fresh.promise);
    const oldCall = loadDirectionCalculation('radix-1', 'p', {}, compute);
    const freshCall = loadDirectionCalculation('radix-1', 'p', {}, compute, { bypass: true });
    expect(compute).toHaveBeenCalledTimes(2);
    fresh.resolve({ value: 'new' });
    expect(await freshCall).toEqual({ value: 'new' });
    old.resolve({ value: 'old' });
    expect(await oldCall).toEqual({ value: 'old' });
    expect(await loadDirectionCalculation('radix-1', 'p', {}, compute)).toEqual({ value: 'new' });
    expect(compute).toHaveBeenCalledTimes(2);
  });

  it('keeps the bypass flight registered when an older flight finishes first', async () => {
    const old = deferred<string>(), fresh = deferred<string>();
    const compute = vi.fn().mockImplementationOnce(() => old.promise).mockImplementationOnce(() => fresh.promise);
    const oldCall = loadDirectionCalculation('radix-1', 'p', {}, compute);
    const bypass = loadDirectionCalculation('radix-1', 'p', {}, compute, { bypass: true });
    old.resolve('old');
    expect(await oldCall).toBe('old');
    const joined = loadDirectionCalculation('radix-1', 'p', {}, compute);
    expect(compute).toHaveBeenCalledTimes(2);
    fresh.resolve('new');
    expect(await bypass).toBe('new');
    expect(await joined).toBe('new');
  });

  it('does not retain a result if the request was mutated while the native calculation ran', async () => {
    const pending = deferred<{ params: { year: number } }>();
    const request = { year: 2000 };
    const compute = vi.fn().mockImplementationOnce(() => pending.promise).mockResolvedValueOnce({ params: { year: 2000 } });
    const first = loadDirectionCalculation('radix-1', 'p', request, compute);
    request.year = 2001;
    pending.resolve({ params: request });
    await first;
    expect(await loadDirectionCalculation('radix-1', 'p', { year: 2000 }, compute)).toEqual({ params: { year: 2000 } });
    expect(compute).toHaveBeenCalledTimes(2);
  });

  it('reuses earlier techniques over a full pass and evicts the least recently used above 48 results', async () => {
    const compute = vi.fn(async () => 'native');
    const run = (i: number) => loadDirectionCalculation('radix-1', `channel-${i}`, { year: i }, compute);
    for (let i = 0; i < 48; i++) await run(i);
    await run(0);
    expect(compute).toHaveBeenCalledTimes(48);
    await run(48); await run(0);
    expect(compute).toHaveBeenCalledTimes(49);
    await run(1);
    expect(compute).toHaveBeenCalledTimes(50);
  });

  it('retains at most two results per channel and refreshes their LRU order', async () => {
    const compute = vi.fn(async () => 'native');
    const run = (i: number) => loadDirectionCalculation('radix-1', 'p', { year: i }, compute);
    await run(1); await run(2); await run(1); await run(3); await run(1);
    expect(compute).toHaveBeenCalledTimes(3);
    await run(2);
    expect(compute).toHaveBeenCalledTimes(4);
  });

  it('does not retain a single result larger than the memory limit', async () => {
    const compute = vi.fn(async () => ({ data: 'x'.repeat(17 * 1024 * 1024) }));
    await loadDirectionCalculation('radix-1', 'large', {}, compute);
    await loadDirectionCalculation('radix-1', 'large', {}, compute);
    expect(compute).toHaveBeenCalledTimes(2);
  });

  it('evicts older results when their combined size exceeds the memory limit', async () => {
    const data = 'x'.repeat(5 * 1024 * 1024);
    const compute = vi.fn(async () => ({ data }));
    const run = (i: number) => loadDirectionCalculation('radix-1', `large-${i}`, {}, compute);
    await run(0); await run(1); await run(2); await run(3); await run(3);
    expect(compute).toHaveBeenCalledTimes(4);
    await run(0);
    expect(compute).toHaveBeenCalledTimes(5);
  });

  it('does not publish a result when validation synchronously changes the active scope', async () => {
    const compute = vi.fn().mockResolvedValueOnce('old').mockResolvedValueOnce('new');
    const old = await loadDirectionCalculation('radix-1', 'p', {}, compute, {
      cacheable: () => { setDirectionCalculationCacheSource(null); setDirectionCalculationCacheSource('radix-1'); return true; },
    });
    expect(old).toBe('old');
    expect(await loadDirectionCalculation('radix-1', 'p', {}, compute)).toBe('new');
  });

  it('does not publish an old result if validation starts a newer bypass flight', async () => {
    const fresh = deferred<string>();
    const compute = vi.fn().mockResolvedValueOnce('old').mockImplementationOnce(() => fresh.promise);
    let bypass!: Promise<string>;
    expect(await loadDirectionCalculation('radix-1', 'p', {}, compute, {
      cacheable: () => { bypass = loadDirectionCalculation('radix-1', 'p', {}, compute, { bypass: true }); return true; },
    })).toBe('old');
    const joined = loadDirectionCalculation('radix-1', 'p', {}, compute);
    fresh.resolve('new');
    expect(await bypass).toBe('new');
    expect(await joined).toBe('new');
    expect(compute).toHaveBeenCalledTimes(2);
  });

  it('does not return a cached value if its source changes while the value is copied', async () => {
    const compute = vi.fn().mockResolvedValueOnce('old').mockResolvedValueOnce('new');
    expect(await loadDirectionCalculation('radix-1', 'p', {}, compute)).toBe('old');
    const nativeClone = globalThis.structuredClone;
    vi.stubGlobal('structuredClone', (value: unknown) => {
      vi.stubGlobal('structuredClone', nativeClone);
      setDirectionCalculationCacheSource(null);
      setDirectionCalculationCacheSource('radix-1');
      return nativeClone(value);
    });
    expect(await loadDirectionCalculation('radix-1', 'p', {}, compute)).toBe('new');
  });
});

describe('当前来源快照导出过滤', () => {
  const chart = (id: string) => ({
    kind: 'astrology', name: id, params: { date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 30, longitude: 120 },
    result: { chart: { objects: [{ id: 'Sun' }] } }, coreVersion: 'native', calculatedAt: '2026-11-02', calculationId: id,
  }) as any;
  const now = new Date('2026-11-02T12:00:00Z');
  beforeEach(() => { clearDirectionSnapshotSource(); __resetTechniqueSnapshots(); });
  afterEach(() => { clearDirectionSnapshotSource(); __resetTechniqueSnapshots(); });

  it('all direction exports include only records bound to the current calculation', () => {
    const old = chart('old'), current = chart('current');
    saveTechniqueSnapshot('zodialrelease', '当前星释', { sourceSignature: sourceSignature(current) });
    saveTechniqueSnapshot('solarreturn', '旧返照', { sourceSignature: sourceSignature(old) });
    saveTechniqueSnapshot('astrology', '来源未知');
    const built = buildAllSnapshotsDocument(now, { chart: current, requireMatchingChart: true });
    expect(built.count).toBe(1);
    expect(built.document.text).toContain('当前星释');
    expect(built.document.text).not.toContain('旧返照');
    expect(built.document.text).not.toContain('来源未知');
    expect(buildAllSnapshotsDocument(now, { chart: null, requireMatchingChart: true }).count).toBe(0);
  });

  it('single direction export rejects an unscoped or previous-generation record', () => {
    const old = chart('old'), current = chart('current');
    saveTechniqueSnapshot('zodialrelease', '旧结果', { sourceSignature: sourceSignature(old) });
    expect(buildAiExportDocument({ kind: 'zodialrelease', chart: current, requireMatchingChart: true, now }).hasSnapshot).toBe(false);
    saveTechniqueSnapshot('zodialrelease', '无来源');
    expect(buildAiExportDocument({ kind: 'zodialrelease', chart: current, requireMatchingChart: true, now }).hasSnapshot).toBe(false);
    saveTechniqueSnapshot('zodialrelease', '当前结果', { sourceSignature: sourceSignature(current) });
    expect(buildAiExportDocument({ kind: 'zodialrelease', chart: current, requireMatchingChart: true, now }).text).toContain('当前结果');
  });
});
