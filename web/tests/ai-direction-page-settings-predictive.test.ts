import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import * as native from '../src/direction/astroPredictiveNativeRpc';
import { saveMinorVariant } from '../src/direction/progressionSettings';
import { natalIdentityFixture } from './fixtures/natalIdentityFixture';
import timed from './fixtures/ai-timed-predictive-automatic-v313-oracle.json';
import progressions from './fixtures/ai-prog-oracle.json';
import minor from './fixtures/ai-minor-fixtures.json';

const tz = process.env.TZ;
beforeEach(() => {
  process.env.TZ = 'Asia/Shanghai';
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-10-18T04:00:00Z'));
  localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  if (tz === undefined) delete process.env.TZ;
  else process.env.TZ = tz;
});

function pageSettings(values: Record<string, unknown>) {
  const key = 'horosa.direction.settings.v1';
  const existing = JSON.parse(localStorage.getItem(key) || '{}');
  localStorage.setItem(key, JSON.stringify({ v:1, values:{ ...existing.values, ...values } }));
}

function progressionResult(key:'prog' | 'vedicprog') {
  const fixture = progressions.cases[key].fixture;
  const methods:any[] = fixture.progResult.methods.map((method:any) => ({ ...method,
    progressedDate:{ ...method.progressedDate,
      date:method.progressedDate.datetime.split(' ')[0], timeFull:method.progressedDate.datetime.split(' ')[1] },
    aspectsToNatal:method.aspectsToNatal ?? [],
  }));
  for (const method of ['secondary', 'tertiary', 'minor']) if (!methods.some(item => item.method === method)) {
    methods.push({ method, progressedDate:{ date:'2001-01-02', timeFull:'08:00:00' }, positions:[], aspectsToNatal:[] });
  }
  return { methods };
}

type Key = 'prog' | 'vedicprog' | 'jaynesprog' | 'profection' | 'solararc' | 'planetaryarc' | 'solarreturn' | 'lunarreturn' | 'givenyear';
function setup(key:Key, settings:Record<string, unknown>) {
  const { natal, source } = natalIdentityFixture();
  const input = { ...source, settings:{ [key]:settings } };
  const calculate = vi.fn(async (kind:string, params:any) => ({ kind, params, result:natal }));
  const fixture = key === 'prog' || key === 'vedicprog' ? progressionResult(key)
    : key === 'jaynesprog' || key === 'planetaryarc' ? minor.cases[key].result
      : timed.cases[key].result;
  const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockResolvedValue(fixture);
  return { input, calculate, invoke, cache:createTechniqueComputationCache() };
}

describe('推运自动挂载继承星运页面设置', () => {
  it.each(['prog', 'vedicprog', 'jaynesprog'] as const)(
    '%s：月长页设置用于请求，改选使缓存失效，档案显式值优先', async key => {
      saveMinorVariant('sidereal');
      const { input, calculate, invoke, cache } = setup(key, { targetDate:'2026-10-19', targetTime:'06:30:00' });
      const run = () => prepareSingleTechniqueResults(input, [key], { calculate, cache });
      const first = await run();
      expect(first.self[key]?.status, first.self[key]?.content).toBe('ready');
      expect(invoke.mock.calls[0][1].params.minorVariant).toBe('sidereal');
      await run();
      expect(invoke).toHaveBeenCalledTimes(1);
      saveMinorVariant('engine');
      await run();
      expect(invoke).toHaveBeenCalledTimes(2);
      expect(invoke.mock.calls[1][1].params.minorVariant).toBe('engine');
      input.settings[key] = { ...input.settings[key], minorVariant:'synodic' };
      await run();
      expect(invoke.mock.calls[2][1].params.minorVariant).toBe('synodic');
    },
  );

  it.each(['profection', 'solararc', 'planetaryarc'] as const)(
    '%s：交点逆移页设置用于请求，改选使缓存失效，档案显式值优先', async key => {
      pageSettings({ nodeRetrograde:true });
      const settings = key === 'planetaryarc' ? { targetDatetime:'2026-10-19 12:00:00' } : { datetime:'2026-10-18 12:00:00' };
      const { input, calculate, invoke, cache } = setup(key, settings);
      const run = () => prepareSingleTechniqueResults(input, [key], { calculate, cache });
      const first = await run();
      expect(first.self[key]?.status, first.self[key]?.content).toBe('ready');
      expect(invoke.mock.calls[0][1].params.nodeRetrograde).toBe(true);
      await run();
      expect(invoke).toHaveBeenCalledTimes(1);
      pageSettings({ nodeRetrograde:false });
      await run();
      expect(invoke).toHaveBeenCalledTimes(2);
      expect(invoke.mock.calls[1][1].params.nodeRetrograde).toBe(false);
      input.settings[key] = { ...input.settings[key], nodeRetrograde:true };
      await run();
      expect(invoke.mock.calls[2][1].params.nodeRetrograde).toBe(true);
      pageSettings({ nodeRetrograde:true });
      input.settings[key] = { ...input.settings[key], nodeRetrograde:false };
      await run();
      expect(invoke.mock.calls[3][1].params.nodeRetrograde).toBe(false);
    },
  );

  it.each(['solarreturn', 'lunarreturn', 'givenyear'] as const)(
    '%s：无交点逆移控件，不继承其他页面的开关', async key => {
      pageSettings({ nodeRetrograde:true });
      const { input, calculate, invoke, cache } = setup(key, { datetime:'2026-10-18 12:00:00' });
      const result = await prepareSingleTechniqueResults(input, [key], { calculate, cache });
      expect(result.self[key]?.status, result.self[key]?.content).toBe('ready');
      expect(invoke.mock.calls[0][1].params.nodeRetrograde).toBe(false);
    },
  );

  it('小限粒度与起点来自页面，改变后正文及缓存更新，档案显式值优先', async () => {
    pageSettings({ profGrain:'m', profStart:'moon' });
    const { input, calculate, invoke, cache } = setup('profection', { datetime:'2026-10-18 12:00:00' });
    const run = () => prepareSingleTechniqueResults(input, ['profection'], { calculate, cache });
    const first = await run();
    expect(first.self.profection?.status, first.self.profection?.content).toBe('ready');
    expect(first.self.profection?.content).toContain('月小限（自月亮）');
    expect(invoke.mock.calls[0][1].params).not.toHaveProperty('profGrain');
    expect(invoke.mock.calls[0][1].params).not.toHaveProperty('profStart');
    await run();
    expect(invoke).toHaveBeenCalledTimes(1);
    pageSettings({ profGrain:'y' });
    const year = await run();
    expect(year.self.profection?.content).toContain('年小限（自月亮）');
    expect(invoke).toHaveBeenCalledTimes(2);
    pageSettings({ profStart:'asc' });
    const asc = await run();
    expect(asc.self.profection?.content).toContain('年小限（自上升）');
    expect(invoke).toHaveBeenCalledTimes(3);
    input.settings.profection = { ...input.settings.profection, profGrain:'m', profStart:'moon' };
    const explicit = await run();
    expect(explicit.self.profection?.content).toContain('月小限（自月亮）');
    expect(invoke).toHaveBeenCalledTimes(4);
  });
});
