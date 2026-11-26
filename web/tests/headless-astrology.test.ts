import { describe, expect, it, vi } from 'vitest';
import { castAcg, rectifyIndia, skyAt } from '../src/headless/astrology';
import { resolvePlace } from '../src/headless/place';
import type { HeadlessWebContext } from '../src/headless/types';
import reference from './fixtures/headless/astrology-reference.json';

const source = {
  kind: 'natal', birth: '1990-01-01 08:00', gpsLat: 39.9, gpsLon: 116.4, zone: '+08:00',
};
function context(readRecord = vi.fn()) {
  return {
    signal: new AbortController().signal,
    now: () => new Date('2026-03-01T13:00:00Z'),
    readRecord,
    core: vi.fn(),
    requestCore: vi.fn(),
    progress: vi.fn(),
  };
}

describe('v3.15 headless astrology contracts', () => {
  it('uses locally normalized time and the shared planetarium route', async () => {
    const runtime = context();
    runtime.core.mockResolvedValue({
      observer: { date: '2026/03/01', time: '21:00:00', zone: '+08:00' },
      sky: { mode: 'night', sunAltitude: -20, moonPhase: { phaseName: '盈凸月', illumination: 0.95, ageDays: 12 } },
      bodies: [
        { id: 'Jupiter', azimuth: 179, altitudeAppa: 0.1, altitudeTrue: 0.07, mag: -2 },
        { id: 'Sun', azimuth: 28, altitudeAppa: -20 },
        { id: 'Moon', azimuth: 187, altitudeAppa: 54, mag: null },
      ],
      stars: {
        fixed: [{ id: 'test', name: '样例', altitudeAppa: 3 }, { id: 'test', altitudeAppa: 5 }],
        catalog: [{ id: 'bsc5-2491', hr: 2491, mag: -1.46, altitudeAppa: 20 }, { id: 'below', mag: -2, altitudeAppa: -0.1 }],
      },
    });
    const result = await skyAt({
      gpsLat: 39.9, gpsLon: 116.4, zone: '+08:00',
      bodies: ['Moon', 'Jupiter'], fixedStars: true, brightestStars: 1, visibleOnly: true,
    }, runtime);
    expect(runtime.core).toHaveBeenCalledWith('planetarium/state', expect.objectContaining({
      date: '2026/03/01', time: '21:00:00', zone: '+08:00', includeRiseSet: true, starLimit: 9000,
      zodiacal: 0, siderealAyanamsa: '',
    }));
    expect(result).toMatchObject({ ok: true, data: { divTime: '2026-03-01 21:00:00' } });
    if (!result.ok) throw Error(result.message);
    expect(result.data.content).toMatch(/\| 月 \| 7\.00° \|[^\n]+\| — \|/);
    expect(result.data.content).not.toContain('| 日 |');
    expect(result.data.content.match(/样例\(test\)/g)).toHaveLength(1);
    expect(result.data.content).toContain('天狼 Sirius');
    expect(result.data.content).not.toContain('below');
  });

  it('returns the full reference text from authentic sky, map, and rectification responses', async () => {
    expect(reference.meta.commit).toBe('b4c252f0d8aa7844c2983baf4bc727f72e2670fc');
    const runtime = context();
    const endpoints: Record<string, { request: unknown; responseProjection: unknown }> = reference.endpoints;
    runtime.core.mockImplementation(async (operation, params) => {
      const endpoint = endpoints[operation];
      expect(endpoint, operation).toBeDefined();
      expect(params, operation).toEqual(endpoint.request);
      return endpoint.responseProjection;
    });
    const [sky, acg, rectification] = await runReferenceInputs(runtime);
    expect(sky).toMatchObject({ ok: true, data: { content: reference.expected.skyContent } });
    expect(acg).toMatchObject({ ok: true, data: { content: reference.expected.acgContent } });
    expect(rectification).toMatchObject({ ok: true, data: { content: reference.expected.rectifyContent } });
    expect(runtime.core).toHaveBeenCalledTimes(4);
  });

  it('reports unavailable reference responses without a fabricated text result', async () => {
    const runtime = context();
    const endpoints: Record<string, { invalidResponse: unknown }> = reference.endpoints;
    runtime.core.mockImplementation(async method => endpoints[method].invalidResponse);
    for (const result of await runReferenceInputs(runtime)) {
      expect(result).toMatchObject({ ok: false, code: 'E_CAST_BACKEND_FAILED', retryable: true });
      expect(result).not.toHaveProperty('data.content');
    }
  });

  it('reuses ACG map settings and sends the optional point request', async () => {
    const runtime = context();
    runtime.core.mockResolvedValueOnce({
      planets: { Sun: { lines: { mc: { lon: 10 }, ic: { lon: -170 },
        asc: [{ lat: 1, lon: 99 }, { lat: 0, lon: 100 }], desc: [{ lat: 0, lon: -80 }] } } },
      meta: { mode: 'mundo', coord: 'geo' },
    }).mockResolvedValueOnce({ lat: 31.23, lon: 121.47, orb: 3, hits: [] });
    const result = await castAcg({ source, point: { lat: 31.23, lon: 121.47 }, orb: 3 }, runtime);
    expect(runtime.core).toHaveBeenNthCalledWith(1, 'location/acg', expect.objectContaining({
      date: '1990/01/01', time: '08:00:00', hsys: 'placidus', mode: 'mundo',
      lat: '39n54', lon: '116e24', gpsLat: 39.9, gpsLon: 116.4,
    }));
    expect(runtime.core).toHaveBeenNthCalledWith(2, 'location/acgpoint', expect.objectContaining({
      clickLat: 31.23, clickLon: 121.47, orb: 3, hsys: 'placidus',
    }));
    expect(result).toMatchObject({ ok: true, data: {
      point: { lat: 31.23, lon: 121.47 },
      content: expect.stringContaining('MC 10.00°E / IC 170.00°W / ASC 100.00°E / DSC 80.00°W'),
    } });
  });

  it('returns rectification candidates and recovers from unavailable native data', async () => {
    const runtime = context();
    runtime.core.mockResolvedValueOnce({
      available: true, resolution: { maxLagnaDeltaDeg: 0.27, narrowestSubDeg: 0.67, adequate: true },
      runs: { lagnaSubLord: [{ value: 'Moon', fromTime: '07:40:00', toTime: '07:44:00', count: 5 }] },
      top: [{ time: '07:46:00', offsetSeconds: -840, score: { total: 13 }, rp: { score: 6 }, pranapada: { overall: 'good' } }],
    }).mockResolvedValueOnce({ available: false });
    const result = await rectifyIndia({ source, windowMinutes: 20, stepSeconds: 30, rpSource: 'candidate' }, runtime);
    expect(runtime.core).toHaveBeenNthCalledWith(1, 'india/rectification/scan', expect.objectContaining({
      date: '1990/01/01', time: '08:00:00', indiaAyanamsa: 'lahiri', indiaHsys: 0,
      chartnum: 1, rectifyWindowMinutes: 20, rectifyStepSeconds: 30, rectifyRpSource: 'candidate',
    }));
    expect(result).toMatchObject({ ok: true, data: {
      content: expect.stringContaining('月亮:07:40:00 ~ 07:44:00(5 采样)'),
      candidates: [{ time: '07:46:00', total: 13, rp: 6, pranapada: 'good', offsetSeconds: -840 }],
    } });
    expect(await rectifyIndia({ source }, runtime)).toMatchObject({ ok: false, code: 'E_CAST_BACKEND_FAILED', retryable: true });
    expect(await rectifyIndia({ source: { kind: 'record', cid: 'missing' } }, runtime))
      .toMatchObject({ ok: false, code: 'E_RECORD_NOT_FOUND' });
  });

  it('uses a temporary observation time, rejects saved cases, and honors saved chart settings', async () => {
    const record = { title: '案例', kind: 'case', time: '1990-01-01 08:00:00', gpsLat: 39.9, gpsLon: 116.4, zone: '+08:00' };
    const runtime = context(vi.fn((id: string) => id === 'local-chart'
      ? { ...record, title: '命盘', kind: 'chart', indiaSchool: 'kp', indiaNodeType: 'true' }
      : record));
    runtime.core.mockImplementation(async op => op === 'location/acg'
      ? { planets: { Sun: {} } }
      : { available: true, top: [] });

    const timepoint = { ...source, kind: 'timepoint', birth: undefined, divTime: '1990-01-01 08:00' };
    expect(await castAcg({ source: timepoint }, runtime)).toMatchObject({ ok: true });
    expect(await rectifyIndia({ source: timepoint }, runtime)).toMatchObject({ ok: true });
    expect(runtime.core).toHaveBeenNthCalledWith(1, 'location/acg', expect.objectContaining({ time: '08:00:00' }));
    expect(runtime.core).toHaveBeenNthCalledWith(2, 'india/rectification/scan', expect.objectContaining({ time: '08:00:00' }));

    const caseSource = { kind: 'record', cid: 'local-case' };
    expect(await castAcg({ source: caseSource }, runtime)).toMatchObject({ ok: false, code: 'E_ARGS_INVALID' });
    expect(await rectifyIndia({ source: caseSource }, runtime)).toMatchObject({ ok: false, code: 'E_ARGS_INVALID' });
    expect(runtime.core).toHaveBeenCalledTimes(2);

    const chartSource = { kind: 'record', cid: 'local-chart' };
    expect(await rectifyIndia({ source: chartSource }, runtime)).toMatchObject({ ok: true });
    expect(runtime.core).toHaveBeenNthCalledWith(3, 'india/rectification/scan', expect.objectContaining({
      indiaAyanamsa: 'krishnamurti', indiaHsys: 3, nodeType: 'true', time: '08:00:00',
    }));
  });

  it('resolves the bundled city data and preserves a retryable backend error', async () => {
    expect(await resolvePlace('北京', '2026-03-01')).toMatchObject({
      resolved: true, place: { name: '北京', zone: '+08:00' },
    });
    expect(await resolvePlace('不存在地名zzzz')).toMatchObject({ resolved: false, candidates: [] });
    const runtime = context();
    runtime.core.mockRejectedValue(new Error('unavailable'));
    expect(await skyAt({ gpsLat: 10, gpsLon: 10 }, runtime))
      .toMatchObject({ ok: false, code: 'E_CAST_BACKEND_FAILED', retryable: true });
  });
});

function runReferenceInputs(runtime: HeadlessWebContext) {
  return Promise.all([
    skyAt({ gpsLat: 39.9, gpsLon: 116.4, zone: '+08:00', ...reference.expected.skyOptions }, runtime),
    castAcg({ source, point: { lat: 31.23, lon: 121.47 }, orb: 3 }, runtime),
    rectifyIndia({ source, ...reference.expected.rectifySettings }, runtime),
  ]);
}

const nativeOrigin = process.env.HOROSA_HEADLESS_CORE_TEST_URL;

it.runIf(Boolean(nativeOrigin))('matches the actual Rust gateway against the v3.15 tool text', async () => {
  const origin = new URL(nativeOrigin!);
  expect(origin.protocol).toBe('http:');
  expect(origin.hostname).toBe('127.0.0.1');
  const runtime: HeadlessWebContext = {
    ...context(),
    async core<T>(endpoint: string, params: Record<string, unknown>) {
      const response = await fetch(new URL('/api/v1/predict/native', origin), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint, params }),
      });
      expect(response.ok, `${endpoint} HTTP ${response.status}`).toBe(true);
      const envelope = await response.json() as { ResultCode: number; Result: T };
      expect(envelope.ResultCode, endpoint).toBe(0);
      return envelope.Result;
    },
  };
  const [sky, acg, rectification] = await runReferenceInputs(runtime);
  expect(sky).toMatchObject({ ok: true, data: { content: reference.expected.skyContent } });
  expect(acg).toMatchObject({ ok: true, data: { content: reference.expected.acgContent } });
  expect(rectification).toMatchObject({ ok: true, data: { content: reference.expected.rectifyContent } });
}, 45000);
