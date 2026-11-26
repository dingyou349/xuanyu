import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as api from '../src/api';
import { preparePairTechniqueResults } from '../src/ai/pairComputation';
import { buildPairTechniqueContext, buildSingleTechniqueContext } from '../src/ai/pairContext';
import { purePredictiveSettingsFingerprint } from '../src/ai/purePredictiveMountSettings';
import { __resetTechniqueSnapshots } from '../src/ai/techniqueSnapshots';
import oracle from './fixtures/ai-pure-predictive-automatic-v3132-oracle.json';

const fixture = oracle.cases.find(item => item.key === 'persiandirected' && item.name === 'default')!;
const source = { ...fixture.source, name: '测试甲', kind: 'astrology', calculationId: 'periodic', result: fixture.chart };
const savePageSettings = (persianYear: string) => localStorage.setItem('horosa.direction.settings.v1', JSON.stringify({
  values: { persianRateKey: 'periodic', persianDirection: 'converse', persianMaxYears: 50, persianYear },
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-14T00:00:00Z'));
  localStorage.clear(); sessionStorage.clear(); __resetTechniqueSnapshots();
  vi.spyOn(api, 'pcOperation').mockResolvedValue({
    response: { ResultCode: 0, Result: structuredClone(fixture.chart) },
    coreVersion: 'fixture', receivedAt: '2026-11-14T00:00:00Z',
  } as any);
});
afterEach(() => { vi.useRealTimers(); localStorage.clear(); sessionStorage.clear(); __resetTechniqueSnapshots(); vi.restoreAllMocks(); });

it('AI 自动挂载使用页面的周期律和年长，并在年长改变后替换正文', async () => {
  savePageSettings('hellenistic');
  const fingerprint = purePredictiveSettingsFingerprint(['persiandirected']);
  const first = await preparePairTechniqueResults(source, null, ['persiandirected']);
  const firstText = buildSingleTechniqueContext(source, ['persiandirected'], { computed: first }).fullText;
  expect(firstText).toContain('周期律：十星');
  expect(firstText).toContain('逆向(Converse)');
  expect(firstText).toContain('埃及 / 希腊化年（360 日）');

  savePageSettings('bijaClassic');
  expect(purePredictiveSettingsFingerprint(['persiandirected'])).not.toBe(fingerprint);
  const second = await preparePairTechniqueResults(source, null, ['persiandirected']);
  const secondText = buildSingleTechniqueContext(source, ['persiandirected'], { computed: second }).fullText;
  expect(secondText).toContain('Bija 年 · 经典（366.2564 日）');
  expect(secondText).not.toContain('埃及 / 希腊化年（360 日）');
  expect(secondText).not.toBe(firstText);
});

it('双盘挂载保留各自显式的周期律年长', async () => {
  savePageSettings('hellenistic');
  const first = { ...source, id: 'periodic-first', settings: { persiandirected: { rateKey: 'periodic', persianYear: 'bijaClassic' } } };
  const second = { ...source, id: 'periodic-second', name: '测试乙', calculationId: 'periodic-second', settings: { persiandirected: { rateKey: 'periodic', persianYear: 'sidereal' } } };
  const computed = await preparePairTechniqueResults(first, second, ['persiandirected']);
  const context = buildPairTechniqueContext(first, second, ['persiandirected'], { computed });
  expect(context.layers.filter(layer => layer.key.startsWith('technique:')).map(layer => layer.status)).toEqual(['ready', 'ready']);
  expect(context.fullText).toContain('Bija 年 · 经典（366.2564 日）');
  expect(context.fullText).toContain('恒星年');
  expect(context.fullText).not.toContain('埃及 / 希腊化年（360 日）');
});
