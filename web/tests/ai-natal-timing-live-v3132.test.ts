import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { buildSingleTechniqueContext } from '../src/ai/pairContext';
import * as api from '../src/api';
import * as native from '../src/direction/astroPredictiveNativeRpc';

const oracle: any = JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(), 'tests/fixtures/ai-natal-timing-live-v3132-oracle.json.gz'))).toString('utf8'));
type NatalTimingSample = { key:string; name:string; opts:any; result:any; expected:string; params:any };
const samples:NatalTimingSample[] = oracle.samples;
const previousTimezone = process.env.TZ;
const source = { id: 'natal-timing-live', kind: 'astrology', params: {
  date: '1990-05-18', time: '16:30:00', zone: '+08:00', latitude: 39.9, longitude: 116.4,
  gender: 'male', hsys: 1, zodiacal: 0,
} };
beforeEach(() => {
  process.env.TZ = 'Asia/Shanghai'; localStorage.clear(); vi.useFakeTimers(); vi.setSystemTime(new Date(oracle.frozenNow));
});
afterEach(() => {
  vi.useRealTimers(); vi.restoreAllMocks();
  if (previousTimezone === undefined) delete process.env.TZ; else process.env.TZ = previousTimezone;
});

function verifyRequest(sample: any, params: any, natal: any) {
  const reference = sample.params;
  expect(params).toMatchObject({ date: reference.date.replaceAll('-', '/'), time: reference.time, zone: reference.zone,
    lat: Number(reference.lat), lon: Number(reference.lon), hsys: reference.hsys, zodiacal: 0 });
  expect(Number(params.ad ?? 1)).toBe(reference.ad);
  expect(params.siderealAyanamsa ?? '').toBe(reference.siderealAyanamsa);
  expect(Boolean(params.tradition ?? false)).toBe(reference.tradition);
  expect(Boolean(params.predictive ?? false)).toBe(reference.predictive);
  const defaults = sample.key === 'agepoint'
    ? { apMethod: 'koch', apEvents: 'full', apYear: 'tropical', apMaxAge: 72 }
    : { distReleaser: 'Asc', distMethod: 'classical', distYear: 'tropical', distYears: 100 };
  expect(params).toMatchObject({ ...defaults, ...sample.opts });
  const asc = natal.chart.objects.find((point: any) => point.id === 'Asc').lon;
  if (sample.key === 'agepoint') expect(params).toMatchObject({ natalAsc: asc, natalObjects: natal.chart.objects });
  else expect(params).toMatchObject({ asc, objects: natal.chart.objects, termsVariant: 0 });
}

describe('同一真实本命盘的年龄推进点及界推运', () => {
  it.each(samples)('$key/$name：参考结果用于挂载时全文一致', async sample => {
    const subject = { ...source, settings: { [sample.key]: sample.opts } };
    const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: structuredClone(oracle.localNatal) }));
    const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockResolvedValue(
      structuredClone(sample.key === 'agepoint' ? sample.result.agepoint : sample.result));
    const mounted = await prepareSingleTechniqueResults(subject, [sample.key], { calculate });
    expect(mounted.self[sample.key]?.status, mounted.self[sample.key]?.content).toBe('ready');
    expect(mounted.self[sample.key]?.content).toBe(sample.expected);
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke.mock.calls[0][1].method).toBe(sample.key === 'agepoint' ? 'agepoint' : 'term_distributions');
    verifyRequest(sample, invoke.mock.calls[0][1].params, oracle.localNatal);
  });

  it.each(['agepoint', 'distributions'])('%s：错盘回包不能触发后续计算', async key => {
    const wrong = structuredClone(oracle.localNatal);
    wrong.params.birth = '1991-05-18 16:30:00';
    const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: wrong }));
    const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative');
    const mounted = await prepareSingleTechniqueResults(source, [key], { calculate });
    expect(mounted.self[key]?.status).toBe('missing');
    expect(mounted.self[key]?.content).toContain('本命盘来源时间、时区或地点与当前命盘不一致');
    expect(invoke).not.toHaveBeenCalled();
  });

  it.runIf(process.env.HOROSA_VERIFY_LIVE_NATAL_TIMING === '1').each(samples)(
    '$key/$name：实际本地请求、回包与参考正文一致', async sample => {
      const post = async (path: string, body: unknown) => {
        const response = await fetch(`http://127.0.0.1:8090${path}`, {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
        });
        expect(response.status).toBe(200);
        return response.json();
      };
      let natal: any;
      const calculate = vi.spyOn(api, 'pcOperation').mockImplementation(async request => {
        expect(request).toMatchObject({ version: 1, operation: 'astro.chart', params: {
          date: '1990/05/18', time: '16:30:00', zone: '+08:00', lat: '39.9', lon: '116.4', hsys: 1, zodiacal: 0,
        } });
        const data = await post('/api/v1/pc/operations', request);
        expect(data.response?.ResultCode).toBe(0);
        natal = data.response.Result;
        expect(natal.chart.objects).toEqual(oracle.natal.chart.objects);
        expect(natal.chart.houses).toEqual(oracle.natal.chart.houses);
        return data;
      });
      const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockImplementation(async (_endpoint, payload) => {
        expect(payload.method).toBe(sample.key === 'agepoint' ? 'agepoint' : 'term_distributions');
        verifyRequest(sample, payload.params, natal);
        const data = await post('/api/v1/predict/native', { endpoint: 'astro_predictive_native', method: payload.method, params: payload.params });
        expect(data.ResultCode).toBe(0);
        expect(data.Result).toEqual(sample.key === 'agepoint' ? sample.result.agepoint : sample.result);
        return data.Result;
      });
      const subject = { ...source, settings: { [sample.key]: sample.opts } };
      const mounted = await prepareSingleTechniqueResults(subject, [sample.key]);
      expect(calculate).toHaveBeenCalledTimes(1);
      expect(invoke).toHaveBeenCalledTimes(1);
      expect(mounted.self[sample.key]?.status, mounted.self[sample.key]?.content).toBe('ready');
      expect(mounted.self[sample.key]?.content).toBe(sample.expected);
      const context = buildSingleTechniqueContext(subject, [sample.key], { computed: mounted, snapshots: [] });
      expect(context.layers.find(layer => layer.key === sample.key)).toMatchObject({ status: 'ready', content: sample.expected });
    }, 30000,
  );
});
