import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { buildSingleTechniqueContext, pairComputationSignature } from '../src/ai/pairContext';
import { DIRECTED_FIGURES_SETTINGS_EVENT } from '../src/direction/directedFigureSettings';
import { saveBalbillusSetting } from '../src/direction/balbillusSettings';
import { saveKeypointsMode } from '../src/direction/keypointsSettings';
import { saveTriplicitySetting } from '../src/direction/triplicitySettings';
import oracle from './fixtures/ai-pure-predictive-automatic-v3132-oracle.json';
import { classicalGlobalValue, setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals.js';

afterEach(() => vi.useRealTimers());

function expectedForHost(source: { params: { date: string; time: string; zone: string } }, now: Date, expected: string) {
  const birthMs = Date.parse(`${source.params.date}T${source.params.time}${source.params.zone}`);
  const age = (now.getTime() - birthMs) / (365.2425 * 24 * 3600 * 1000);
  return expected.replace(/^盘主当前年龄：.*$/m, `盘主当前年龄：${Math.round(age * 100) / 100} 岁`);
}

describe('五种纯本命星运自动挂载与星阙原版正文', () => {
  it.each(oracle.cases)('$key/$name：完整正文、当前盘及技法设置', async ({ key, source, chart, frozenLocal, expected }) => {
    vi.useFakeTimers();
    const [year, month, day, hour, minute, second] = frozenLocal.split(/[- :]/).map(Number);
    const now = new Date(year, month - 1, day, hour, minute, second);
    vi.setSystemTime(now);
    // Only the actual age depends on the host offset when the reference's
    // local export clock is held fixed; derive that line for the host zone.
    const localExpected = expectedForHost(source, now, expected);
    const calculate = vi.fn(async () => ({ params: source.params, result: structuredClone(chart) }));
    const mounted = await prepareSingleTechniqueResults(source, [key], { calculate });
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(mounted.self[key]?.status).toBe('ready');
    expect(mounted.self[key]?.content).toBe(localExpected);
  });

  it.each(['balbillus', 'triplicityrulers', 'keypoints', 'lunationphase', 'persiandirected'])(
    '%s 不应把另一出生日期的本命盘挂入当前盘', async key => {
      const original = oracle.cases.find(item => item.key === key)!;
      const source = { ...original.source, params: { ...original.source.params, date: '1990-01-01' } };
      const calculate = vi.fn(async () => ({ params: source.params, result: structuredClone(original.chart) }));
      const mounted = await prepareSingleTechniqueResults(source, [key], { calculate });
      expect(mounted.self[key]?.status).toBe('missing');
    },
  );

  it.each([
    { key: 'balbillus', name: 'night-cycle-forward', values: { balbillusStartPlanet: 'Moon', balbillusYearType: 'sidereal', balbillusMode: 'forward', balbillusSubRule: 'cycle' }, explicit: {} },
    { key: 'triplicityrulers', name: 'night-water-variant', values: { triplicityDivision: 'halves', triplicityLifespan: 96 }, explicit: { system: 'PtolemaicWaterVariant' } },
    { key: 'keypoints', name: 'body', values: { keypointsMode: 'body' }, explicit: {} },
    { key: 'persiandirected', name: 'prophected-converse', values: { persianRateKey: 'prophected', persianDirection: 'converse', persianMaxYears: 50 }, explicit: {} },
  ])('$key 在未指定挂载选项时沿用星运页设置', async ({ key, name, values, explicit }) => {
    const fixture = oracle.cases.find(item => item.key === key && item.name === name)!;
    const source = { ...fixture.source, settings: { [key]: explicit } };
    const storageKey = 'horosa.direction.settings.v1';
    const previous = localStorage.getItem(storageKey);
    try {
      localStorage.setItem(storageKey, JSON.stringify({ v: 1, values }));
      vi.useFakeTimers();
      const [year, month, day, hour, minute, second] = fixture.frozenLocal.split(/[- :]/).map(Number);
      const now = new Date(year, month - 1, day, hour, minute, second);
      vi.setSystemTime(now);
      const calculate = vi.fn(async () => ({ params: source.params, result: structuredClone(fixture.chart) }));
      const mounted = await prepareSingleTechniqueResults(source, [key], { calculate });
      expect(mounted.self[key]?.status).toBe('ready');
      expect(mounted.self[key]?.content).toBe(expectedForHost(source, now, fixture.expected));
    } finally {
      if (previous === null) localStorage.removeItem(storageKey); else localStorage.setItem(storageKey, previous);
    }
  });

  it.each([
    { key: 'balbillus', name: 'night-cycle-forward', foreignMode: 'soul', values: { balbillusStartPlanet: 'Moon', balbillusYearType: 'sidereal', balbillusMode: 'forward', balbillusSubRule: 'cycle' } },
    { key: 'balbillus', name: 'night-cycle-forward', foreignMode: 'body', values: { balbillusStartPlanet: 'Moon', balbillusYearType: 'sidereal', balbillusMode: 'forward', balbillusSubRule: 'cycle' } },
    { key: 'keypoints', name: 'body', foreignMode: 'nearest', values: { keypointsMode: 'body' } },
    { key: 'keypoints', name: 'body', foreignMode: 'forward', values: { keypointsMode: 'body' } },
  ])('$key 忽略另一技法的档案平铺 mode=$foreignMode 并沿用本页设置', async ({ key, name, foreignMode, values }) => {
    const fixture = oracle.cases.find(item => item.key === key && item.name === name)!;
    const source = { ...fixture.source, params: { ...fixture.source.params, mode: foreignMode }, settings: { [key]: {} } };
    const storageKey = 'horosa.direction.settings.v1';
    const previous = localStorage.getItem(storageKey);
    try {
      localStorage.setItem(storageKey, JSON.stringify({ v: 1, values }));
      vi.useFakeTimers();
      const [year, month, day, hour, minute, second] = fixture.frozenLocal.split(/[- :]/).map(Number);
      const now = new Date(year, month - 1, day, hour, minute, second);
      vi.setSystemTime(now);
      const calculate = vi.fn(async () => ({ params: source.params, result: structuredClone(fixture.chart) }));
      const mounted = await prepareSingleTechniqueResults(source, [key], { calculate });
      expect(mounted.self[key]?.status).toBe('ready');
      expect(mounted.self[key]?.content).toBe(expectedForHost(source, now, fixture.expected));
    } finally {
      if (previous === null) localStorage.removeItem(storageKey); else localStorage.setItem(storageKey, previous);
    }
  });

  it('三分体系未在盘或挂载中指定时遵从全局古典设置', async () => {
    const fixture = oracle.cases.find(item => item.key === 'triplicityrulers' && item.name === 'day-ptolemaic')!;
    const source = { ...fixture.source, settings: { triplicityrulers: { division: 'halves', lifespan: 84 } } };
    const previous = classicalGlobalValue('triplicity');
    try {
      setClassicalChartGlobal('triplicity', 'Ptolemaic');
      vi.useFakeTimers();
      const [year, month, day, hour, minute, second] = fixture.frozenLocal.split(/[- :]/).map(Number);
      const now = new Date(year, month - 1, day, hour, minute, second);
      vi.setSystemTime(now);
      const calculate = vi.fn(async () => ({ params: source.params, result: structuredClone(fixture.chart) }));
      const mounted = await prepareSingleTechniqueResults(source, ['triplicityrulers'], { calculate });
      expect(mounted.self.triplicityrulers?.status).toBe('ready');
      expect(mounted.self.triplicityrulers?.content).toBe(expectedForHost(source, now, fixture.expected));
    } finally {
      setClassicalChartGlobal('triplicity', previous);
    }
  });

  it('明确的 Balbillus 挂载选项优先于页面保存值', async () => {
    const fixture = oracle.cases.find(item => item.key === 'balbillus' && item.name === 'day-default')!;
    const source = { ...fixture.source, settings: { balbillus: { startPlanet: 'Sun', yearType: 'solar', mode: 'nearest', subRule: 'once' } } };
    const key = 'horosa.direction.settings.v1';
    const previous = localStorage.getItem(key);
    try {
      localStorage.setItem(key, JSON.stringify({ v: 1, values: { balbillusStartPlanet: 'Moon', balbillusYearType: 'sidereal', balbillusMode: 'forward', balbillusSubRule: 'cycle' } }));
      vi.useFakeTimers();
      const [year, month, day, hour, minute, second] = fixture.frozenLocal.split(/[- :]/).map(Number);
      const now = new Date(year, month - 1, day, hour, minute, second);
      vi.setSystemTime(now);
      const calculate = vi.fn(async () => ({ params: source.params, result: structuredClone(fixture.chart) }));
      const mounted = await prepareSingleTechniqueResults(source, ['balbillus'], { calculate });
      expect(mounted.self.balbillus?.status).toBe('ready');
      expect(mounted.self.balbillus?.content).toBe(expectedForHost(source, now, fixture.expected));
    } finally {
      if (previous === null) localStorage.removeItem(key); else localStorage.setItem(key, previous);
    }
  });

  it.each([
    { key: 'triplicityrulers', name: 'night-water-variant', values: { triplicityDivision: 'thirds', triplicityLifespan: 75 } },
    { key: 'keypoints', name: 'body', values: { keypointsMode: 'soul' } },
    { key: 'persiandirected', name: 'prophected-converse', values: { persianRateKey: 'persian', persianDirection: 'direct', persianMaxYears: 90 } },
  ])('$key 的明确挂载选项优先于页面保存值', async ({ key, name, values }) => {
    const fixture = oracle.cases.find(item => item.key === key && item.name === name)!;
    // A technique-specific system also beats the natal record and global system.
    const source = key === 'triplicityrulers'
      ? { ...fixture.source, params: { ...fixture.source.params, triplicity: 'Dorothean' } }
      : fixture.source;
    const storageKey = 'horosa.direction.settings.v1';
    const previous = localStorage.getItem(storageKey);
    const previousSystem = classicalGlobalValue('triplicity');
    try {
      localStorage.setItem(storageKey, JSON.stringify({ v: 1, values }));
      setClassicalChartGlobal('triplicity', 'Dorothean');
      vi.useFakeTimers();
      const [year, month, day, hour, minute, second] = fixture.frozenLocal.split(/[- :]/).map(Number);
      const now = new Date(year, month - 1, day, hour, minute, second);
      vi.setSystemTime(now);
      const calculate = vi.fn(async () => ({ params: source.params, result: structuredClone(fixture.chart) }));
      const mounted = await prepareSingleTechniqueResults(source, [key], { calculate });
      expect(mounted.self[key]?.status).toBe('ready');
      expect(mounted.self[key]?.content).toBe(expectedForHost(source, now, fixture.expected));
    } finally {
      if (previous === null) localStorage.removeItem(storageKey); else localStorage.setItem(storageKey, previous);
      setClassicalChartGlobal('triplicity', previousSystem);
    }
  });

  it.each([
    { key: 'balbillus', name: 'day-default', changed: { balbillusStartPlanet: 'Moon', balbillusYearType: 'sidereal', balbillusMode: 'forward', balbillusSubRule: 'cycle' } },
    { key: 'triplicityrulers', name: 'day-default', changed: { triplicityDivision: 'halves', triplicityLifespan: 96 } },
    { key: 'keypoints', name: 'soul', changed: { keypointsMode: 'body' } },
    { key: 'persiandirected', name: 'default', changed: { persianRateKey: 'prophected', persianDirection: 'converse', persianMaxYears: 50 } },
  ])('$key 页面设置改变后旧正文和缓存失效', async ({ key, name, changed }) => {
    const fixture = oracle.cases.find(item => item.key === key && item.name === name)!;
    const source = { ...fixture.source, settings: { [key]: {} } };
    const storageKey = 'horosa.direction.settings.v1';
    const previous = localStorage.getItem(storageKey);
    const previousSystem = classicalGlobalValue('triplicity');
    try {
      localStorage.setItem(storageKey, JSON.stringify({ v: 1, values: {} }));
      setClassicalChartGlobal('triplicity', 'Dorothean');
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 3, 1, 12, 0));
      const calculate = vi.fn(async () => ({ params: source.params, result: structuredClone(fixture.chart) }));
      const cache = createTechniqueComputationCache();
      const signature = pairComputationSignature(source, null, [key]);
      const first = await prepareSingleTechniqueResults(source, [key], { calculate, cache });
      expect(first.self[key]?.status).toBe('ready');
      await prepareSingleTechniqueResults(source, [key], { calculate, cache });
      expect(calculate).toHaveBeenCalledTimes(1);
      localStorage.setItem(storageKey, JSON.stringify({ v: 1, values: { unrelatedSetting: 'ignored' } }));
      expect(pairComputationSignature(source, null, [key])).toBe(signature);
      localStorage.setItem(storageKey, JSON.stringify({ v: 1, values: changed }));
      expect(pairComputationSignature(source, null, [key])).not.toBe(signature);
      expect(buildSingleTechniqueContext(source, [key], { computed: first, snapshots: [] }).layers.find(layer => layer.key === key)?.status).toBe('missing');
      const second = await prepareSingleTechniqueResults(source, [key], { calculate, cache });
      expect(calculate).toHaveBeenCalledTimes(2);
      expect(second.self[key]?.status).toBe('ready');
      expect(second.self[key]?.content).not.toBe(first.self[key]?.content);
    } finally {
      if (previous === null) localStorage.removeItem(storageKey); else localStorage.setItem(storageKey, previous);
      setClassicalChartGlobal('triplicity', previousSystem);
    }
  });

  it('三分全局体系变化令自动挂载的签名和缓存失效', async () => {
    const fixture = oracle.cases.find(item => item.key === 'triplicityrulers' && item.name === 'day-default')!;
    const source = { ...fixture.source, settings: { triplicityrulers: {} } };
    const previous = classicalGlobalValue('triplicity');
    try {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 3, 1, 12, 0));
      setClassicalChartGlobal('triplicity', 'Dorothean');
      const calculate = vi.fn(async () => ({ params: source.params, result: structuredClone(fixture.chart) }));
      const cache = createTechniqueComputationCache();
      const first = await prepareSingleTechniqueResults(source, ['triplicityrulers'], { calculate, cache });
      setClassicalChartGlobal('triplicity', 'Ptolemaic');
      expect(pairComputationSignature(source, null, ['triplicityrulers'])).not.toBe(first.signature);
      expect(buildSingleTechniqueContext(source, ['triplicityrulers'], { computed: first, snapshots: [] }).layers.find(layer => layer.key === 'triplicityrulers')?.status).toBe('missing');
      const second = await prepareSingleTechniqueResults(source, ['triplicityrulers'], { calculate, cache });
      expect(calculate).toHaveBeenCalledTimes(2);
      expect(second.self.triplicityrulers?.status).toBe('ready');
      expect(second.self.triplicityrulers?.content).not.toBe(first.self.triplicityrulers?.content);
    } finally {
      setClassicalChartGlobal('triplicity', previous);
    }
  });

  it('本命计算未完成时变更设置，旧签名的结果不写入新缓存', async () => {
    const fixture = oracle.cases.find(item => item.key === 'keypoints' && item.name === 'soul')!;
    const source = { ...fixture.source, settings: { keypoints: {} } };
    const storageKey = 'horosa.direction.settings.v1';
    const previous = localStorage.getItem(storageKey);
    try {
      localStorage.setItem(storageKey, JSON.stringify({ v: 1, values: { keypointsMode: 'soul' } }));
      let resolve!: (value: unknown) => void;
      const calculate = vi.fn(() => new Promise<any>(done => { resolve = done; }));
      const cache = createTechniqueComputationCache();
      const pending = prepareSingleTechniqueResults(source, ['keypoints'], { calculate, cache });
      saveKeypointsMode('body');
      resolve({ params: source.params, result: structuredClone(fixture.chart) });
      const old = await pending;
      expect(old.signature).not.toBe(pairComputationSignature(source, null, ['keypoints']));
      expect(cache.get(source, 'keypoints')).toBeUndefined();
    } finally {
      if (previous === null) localStorage.removeItem(storageKey); else localStorage.setItem(storageKey, previous);
    }
  });

  it('保存页面设置会通知同窗口的 AI 挂载刷新', () => {
    const storageKey = 'horosa.direction.settings.v1';
    const previous = localStorage.getItem(storageKey);
    const changed = vi.fn();
    window.addEventListener(DIRECTED_FIGURES_SETTINGS_EVENT, changed);
    try {
      localStorage.setItem(storageKey, JSON.stringify({ v: 1, values: {} }));
      saveBalbillusSetting('mode', 'forward');
      saveTriplicitySetting('division', 'halves');
      saveKeypointsMode('body');
      expect(changed).toHaveBeenCalledTimes(3);
    } finally {
      window.removeEventListener(DIRECTED_FIGURES_SETTINGS_EVENT, changed);
      if (previous === null) localStorage.removeItem(storageKey); else localStorage.setItem(storageKey, previous);
    }
  });
});
