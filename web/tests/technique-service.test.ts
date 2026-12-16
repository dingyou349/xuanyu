// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runTechnique, projectTechniqueText } from '../src/techniques/client';
import { readTechniqueProvider, writeTechniqueProvider, techniqueProviderFingerprint } from '../src/techniques/settings';
import { calculateChartNative } from '../src/platform/tauriBridge';
import { publicApi } from '../src/api';
import { enrichBaziChart } from '../src/platform/bazi/baziChartEnrich';
import { invokeAstroPredictiveNative } from '../src/direction/astroPredictiveNativeRpc';
import { preparePairTechniqueResults } from '../src/ai/pairComputation';
import { buildAiExportDocument } from '../src/platform/aiExport';
import { techniqueContentStore } from '../src/ai/techniqueContentSettings';
import { saveTechniqueSnapshot, resolveTechniqueSnapshot } from '../src/ai/techniqueSnapshots';
import { PILOT_ENGINE_PIN } from '../src/techniques/protocol';
import type { Chart } from '../src/types';

const input = { date: '1990-01-01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00', gender: 1 };
function response(request: any, patch: any = {}) {
  return { ...request, inputNormalized: input, data: { chart: { objects: [{ id: 'Sun', lon: 280.1 }] } },
    export: { text: '[行星]\n太阳\n\n[相位]\n合相', sections: [{ id: 'section-1', title: '行星', body: '太阳' },
      { id: 'section-2', title: '相位', body: '合相' }], missingSections: [] },
    engine: { provider: 'horosa-skill', ...PILOT_ENGINE_PIN },
    calculatedAt: '2026-11-18T00:00:00Z', warnings: [], complete: true, ...patch };
}
beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  writeTechniqueProvider({ provider: 'horosa-skill', serviceOrigin: '' });
});

describe('unified technique service', () => {
  it('sends explicit inputs once and preserves the same raw result and export', async () => {
    const fetcher = vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => new Response(JSON.stringify(response(JSON.parse(String(init?.body))))));
    const result = await runTechnique('astrochart', input);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[0]).toBe('/api/v1/techniques/run');
    expect(result.input).toEqual(input);
    expect(result.data.chart.objects[0].lon).toBe(280.1);
    expect(projectTechniqueText(result)).toBe(result.export.text);
    expect(projectTechniqueText(result, ['相位'])).toBe('[相位]\n合相');
  });
  it.each(['requestId', 'technique', 'input', 'schema'])('rejects a mismatched %s instead of publishing another result', async field => {
    vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => {
      const req = JSON.parse(String(init?.body));
      return new Response(JSON.stringify(response(req, { [field]: field === 'input' ? { ...input, zone: '+00:00' } : 'mismatch' })));
    });
    await expect(runTechnique('astrochart', input)).rejects.toThrow(/不匹配|合同/);
  });
  it('uses a secure request UUID on WebViews without randomUUID', async () => {
    const randomBytes = vi.fn(crypto.getRandomValues.bind(crypto));
    vi.stubGlobal('crypto', { getRandomValues: randomBytes });
    try {
      const fetcher = vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => new Response(JSON.stringify(response(JSON.parse(String(init?.body))))));
      const result = await runTechnique('astrochart', input);
      const request = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
      expect(randomBytes).toHaveBeenCalledExactlyOnceWith(expect.any(Uint8Array));
      expect(result.requestId).toBe(request.requestId);
      expect(result.requestId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('keeps missing sections visible and rejects a clipped or empty raw result', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => new Response(JSON.stringify(response(JSON.parse(String(init?.body)),
      { complete: false, export: { text: '[行星]\n太阳', sections: [{ id: '1', title: '行星', body: '太阳' }], missingSections: ['古典格局'] } }))));
    const result = await runTechnique('astrochart', input);
    expect(result.complete).toBe(false);
    expect(projectTechniqueText(result)).toContain('古典格局');
    vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => new Response(JSON.stringify(response(JSON.parse(String(init?.body)), { data: {} }))));
    await expect(runTechnique('astrochart', input)).rejects.toThrow(/完整|星体/);
  });
  it('does not accept a late result after changing engines', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => {
      writeTechniqueProvider({ provider: 'native', serviceOrigin: '' });
      return new Response(JSON.stringify(response(JSON.parse(String(init?.body)))));
    });
    await expect(runTechnique('astrochart', input)).rejects.toThrow(/计算来源已改变/);
  });
  it('includes the provider in cache identity and fails explicitly on invalid settings', () => {
    const before = techniqueProviderFingerprint();
    writeTechniqueProvider({ provider: 'native', serviceOrigin: '' });
    expect(techniqueProviderFingerprint()).not.toBe(before);
    expect(() => writeTechniqueProvider({ provider: 'horosa-skill', serviceOrigin: 'http://user:pass@localhost:8766' })).toThrow();
    expect(readTechniqueProvider().provider).toBe('native');
  });
  it('never starts a request after cancellation', async () => {
    const fetcher = vi.spyOn(window, 'fetch');
    const abort = new AbortController(); abort.abort();
    await expect(runTechnique('astrochart', input, { signal: abort.signal })).rejects.toThrow(/取消/);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('invalidates snapshots when changing the calculation provider', () => {
    writeTechniqueProvider({ provider: 'native', serviceOrigin: '' });
    saveTechniqueSnapshot('bazi', '本机正文');
    expect(resolveTechniqueSnapshot('bazi')?.content).toBe('本机正文');
    writeTechniqueProvider({ provider: 'horosa-skill', serviceOrigin: '' });
    expect(resolveTechniqueSnapshot('bazi')).toBeNull();
    saveTechniqueSnapshot('bazi', 'Skill正文', { executionProvider: 'horosa-skill', providerFingerprint: techniqueProviderFingerprint() });
    expect(resolveTechniqueSnapshot('bazi')?.content).toBe('Skill正文');
    writeTechniqueProvider({ provider: 'native', serviceOrigin: '' });
    expect(resolveTechniqueSnapshot('bazi')).toBeNull();
  });
  it('rejects a stale service pin and an empty four-pillar result', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => new Response(JSON.stringify(response(JSON.parse(String(init?.body)),
      { engine: { provider: 'horosa-skill', ...PILOT_ENGINE_PIN, sourceHash: '0'.repeat(64) } }))));
    await expect(runTechnique('astrochart', input)).rejects.toThrow(/版本不匹配/);
    vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => new Response(JSON.stringify(response(JSON.parse(String(init?.body)), { data: { bazi: {} } }))));
    await expect(runTechnique('bazi', input)).rejects.toThrow(/八字.*完整/);
  });
});

describe('existing consumers use the skill result', () => {
  it.each(['public-api', 'native-bridge'])('routes the real %s chart entry without falling through to another engine', async entry => {
    const fetcher = vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => {
      const req = JSON.parse(String(init?.body));
      return new Response(JSON.stringify(response(req)));
    });
    const payload = { kind: 'astrology', name: '试点', params: input };
    const chart: any = entry === 'public-api'
      ? await publicApi('/charts/calculate', 'POST', payload)
      : await calculateChartNative(payload);
    expect(fetcher.mock.calls[0]?.[0]).toBe('/api/v1/techniques/run');
    expect(chart.techniqueResult.export.text).toContain('太阳');
    expect(chart.coreVersion).toContain('horosa-skill');
    expect(chart.result).toEqual(chart.techniqueResult.data);
    expect(buildAiExportDocument({ kind: 'astrology', chart }).text).toContain(chart.techniqueResult.export.text);
  });
  it('keeps authoritative BaZi data intact and uses its text for an automatic AI mount', async () => {
    const fetcher = vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => {
      const req = JSON.parse(String(init?.body));
      return new Response(JSON.stringify(response(req, { data: { bazi: { fourColumns: Object.fromEntries(['year', 'month', 'day', 'time'].map(key => [key, { ganzi: '庚午' }])), direction: [] } } })));
    });
    const chart: any = await calculateChartNative({ kind: 'bazi', name: '试点', params: input });
    expect(enrichBaziChart(chart, input)).toBe(chart);
    const result = await preparePairTechniqueResults({ ...chart, name: '甲' }, null, ['bazi']);
    expect(result.self.bazi.content).toContain('太阳');
    expect(fetcher.mock.calls.every(([url]) => String(url).endsWith('/techniques/run'))).toBe(true);
  });
  it('routes the existing solar-return command with explicit target time and place', async () => {
    const fetcher = vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => {
      const req = JSON.parse(String(init?.body));
      return new Response(JSON.stringify(response(req, { data: { date: '2026-01-01 03:02:01', chart: { objects: [{ id: 'Sun' }] },
        dirChart: { chart: { objects: [{ id: 'Sun' }] } }, dirParams: { zone: '+08:00' } } })));
    });
    const result: any = await invokeAstroPredictiveNative('astro_predictive_native', { method: 'solar_lunar_return', params: {
      ...input, returnType: 'solar', targetDate: '2026-01-01', targetTime: '12:00:00', returnZone: '+05:30', returnLat: '28n36', returnLon: '77e12' } });
    const sent = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
    expect(sent.technique).toBe('solarreturn');
    expect(sent.input).toMatchObject({ datetime: '2026-01-01 12:00:00', dirZone: '+05:30', dirLat: '28n36', dirLon: '77e12' });
    expect(result.techniqueResult.export.text).toContain('太阳');
  });
  it('projects the selected BaZi sections at export while preserving the Skill source text', async () => {
    const sections = [
      { id: 'birth', title: '起盘信息', body: '八字出生时刻' },
      { id: 'luck', title: '大运', body: '八字推运正文' },
    ];
    const text = '[起盘信息]\n八字出生时刻\n\n[大运]\n八字推运正文';
    vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => {
      const req = JSON.parse(String(init?.body));
      const fourColumns = Object.fromEntries(['year', 'month', 'day', 'time'].map(key => [key, { ganzi: '庚午' }]));
      return new Response(JSON.stringify(response(req, {
        data: { bazi: { fourColumns } },
        export: { text, sections, missingSections: [] },
      })));
    });
    const chart = await calculateChartNative<Chart>({ kind: 'bazi', name: '试点', params: input } as any);
    try {
      techniqueContentStore.save({ 'bazi:大运': false });
      const document = buildAiExportDocument({ kind: 'bazi', chart });
      expect(document.text).toContain('八字出生时刻');
      expect(document.text).not.toContain('八字推运正文');
      expect(chart.techniqueResult?.export.text).toBe(text);
    } finally {
      techniqueContentStore.reset();
    }
  });

  it('normalizes gender from the ordinary chart form before the Skill request', async () => {
    const fetcher = vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => {
      const req = JSON.parse(String(init?.body));
      return new Response(JSON.stringify(response(req, { data: { bazi: { fourColumns: Object.fromEntries(['year', 'month', 'day', 'time'].map(key => [key, { ganzi: '庚午' }])) } } })));
    });
    await calculateChartNative({ kind: 'bazi', name: '表单', params: { ...input, gender: 'female' } } as any);
    expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body)).input.gender).toBe(0);
  });
  it('does not cache an incomplete solar return as a ready AI mount', async () => {
    let incomplete = true;
    const fetcher = vi.spyOn(window, 'fetch').mockImplementation(async (_url, init) => {
      const req = JSON.parse(String(init?.body));
      const patch = req.technique === 'solarreturn' ? { complete: !incomplete, data: { date: '2026-01-01 03:02:01',
        chart: { objects: [{ id: 'Sun' }], aspects: [] }, dirChart: { chart: { objects: [{ id: 'Sun' }] } } } }
        : { data: { chart: {
          objects: ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Asc', 'MC'].map((id, lon) => ({ id, lon })),
          houses: Array.from({ length: 12 }, (_, index) => ({ id: `House${index + 1}`, lon: index * 30 })),
          geo: { lat: req.input.lat, lon: req.input.lon }, aspects: [] }, params: { ...req.input, birth: `${req.input.date} ${req.input.time}` } } };
      return new Response(JSON.stringify(response(req, patch)));
    });
    const source = { kind: 'astrology', name: '返照缺段', params: { ...input, date: '1991-02-02' } };
    const first = await preparePairTechniqueResults(source, null, ['solarreturn']);
    expect(first.self.solarreturn.status).toBe('missing');
    incomplete = false;
    const before = fetcher.mock.calls.length;
    const second = await preparePairTechniqueResults(source, null, ['solarreturn']);
    expect(second.self.solarreturn.status, second.self.solarreturn.content).toBe('ready');
    expect(fetcher.mock.calls.length).toBeGreaterThan(before);
  });
});
