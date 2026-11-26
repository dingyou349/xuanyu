import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import * as api from '../src/api';
import * as native from '../src/direction/astroPredictiveNativeRpc';

const readGzip = (path:string) => JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(),path))).toString('utf8'));
const natal = readGzip('tests/fixtures/ai-return-decimal-natal-v3132.json.gz').result;
const reference = readGzip('../rust/horosa-contract/tests/fixtures/ai-return-decimal-reference-v3132.json.gz').cases;
const textReference = readGzip('tests/fixtures/ai-return-decimal-text-v3132.json.gz');
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); localStorage.clear(); });

// A real astro.chart response for a synthetic birth, combined with recorded
// reference return results. These tests assert the native request boundary.
describe('AI 返照保留非整分经纬度', () => {
  it.each(['solarreturn','lunarreturn'] as const)(
    '%s：默认出生地与出生坐标保留完整精度', async key => {
      const source = {id:`decimal-birth-${key}`,kind:'astrology',params:{
        date:'1990-05-18',time:'16:30:00',zone:'+08:00',latitude:39.9042,longitude:116.4074,gender:'male',hsys:1,zodiacal:0,
      },settings:{[key]:{datetime:'2026-11-10 12:00:00',asporb:1}}};
      const calculate = vi.fn(async (kind:string,params:any) => ({kind,params,result:natal}));
      const expected = reference.find((row:any) => row.name === `${key === 'solarreturn' ? 'solar' : 'lunar'}-both-decimal`).expected;
      const invoke = vi.spyOn(native,'invokeAstroPredictiveNative').mockResolvedValue(expected);
      const result = await prepareSingleTechniqueResults(source,[key],{calculate});
      expect(result.self[key]?.status,result.self[key]?.content).toBe('ready');
      expect(invoke).toHaveBeenCalledTimes(1);
      expect(invoke.mock.calls[0][1].params).toMatchObject({
        lat:'39.9042',lon:'116.4074',returnLat:'39.9042',returnLon:'116.4074',returnZone:'+08:00',
      });
    },
  );

  it.each(['solarreturn','lunarreturn'] as const)(
    '%s：数值输入的异地坐标也以完整精度传给返照计算', async key => {
      const source = {id:`decimal-other-${key}`,kind:'astrology',params:{
        date:'1990-05-18',time:'16:30:00',zone:'+08:00',latitude:39.9042,longitude:116.4074,gender:'male',hsys:1,zodiacal:0,
      },settings:{[key]:{datetime:'2026-11-10 12:00:00',asporb:1,dirLat:40.7128,dirLon:-74.006,dirZone:'-05:00'}}};
      const calculate = vi.fn(async (kind:string,params:any) => ({kind,params,result:natal}));
      const expected = reference.find((row:any) => row.name === `${key === 'solarreturn' ? 'solar' : 'lunar'}-both-decimal`).expected;
      const invoke = vi.spyOn(native,'invokeAstroPredictiveNative').mockResolvedValue(expected);
      const result = await prepareSingleTechniqueResults(source,[key],{calculate});
      expect(result.self[key]?.status,result.self[key]?.content).toBe('ready');
      expect(invoke).toHaveBeenCalledTimes(1);
      expect(invoke.mock.calls[0][1].params).toMatchObject({
        lat:'39.9042',lon:'116.4074',returnLat:'40.7128',returnLon:'-74.006',returnZone:'-05:00',
      });
    },
  );

  it.each(['solarreturn','lunarreturn'] as const)(
    '%s：默认返照地使用原始出生坐标而非回包中取整后的坐标', async key => {
      const source = {id:`rounded-natal-${key}`,kind:'astrology',params:{
        date:'1990-05-18',time:'16:30:00',zone:'+08:00',latitude:39.9042,longitude:116.4074,gender:'male',hsys:1,zodiacal:0,
      },settings:{[key]:{datetime:'2026-11-10 12:00:00',asporb:1}}};
      const roundedNatal = {...natal,params:{...natal.params,lat:'39n54:15',lon:'116e24:27'}};
      const calculate = vi.fn(async (kind:string,params:any) => ({kind,params,result:roundedNatal}));
      const expected = reference.find((row:any) => row.name === `${key === 'solarreturn' ? 'solar' : 'lunar'}-both-decimal`).expected;
      const invoke = vi.spyOn(native,'invokeAstroPredictiveNative').mockResolvedValue(expected);
      const result = await prepareSingleTechniqueResults(source,[key],{calculate});
      expect(result.self[key]?.status,result.self[key]?.content).toBe('ready');
      expect(invoke.mock.calls[0][1].params).toMatchObject({
        lat:'39.9042',lon:'116.4074',returnLat:'39.9042',returnLon:'116.4074',
      });
    },
  );

  it('显式南纬和西经零度保留方向字符串', async () => {
    const source = {id:'negative-zero-return',kind:'astrology',params:{
      date:'1990-05-18',time:'16:30:00',zone:'+08:00',latitude:39.9042,longitude:116.4074,gender:'male',hsys:1,zodiacal:0,
    },settings:{solarreturn:{datetime:'2026-11-10 12:00:00',dirLat:'0s00',dirLon:'0w00'}}};
    const calculate = vi.fn(async (kind:string,params:any) => ({kind,params,result:natal}));
    const expected = reference.find((row:any) => row.name === 'solar-both-decimal').expected;
    const invoke = vi.spyOn(native,'invokeAstroPredictiveNative').mockResolvedValue(expected);
    const result = await prepareSingleTechniqueResults(source,['solarreturn'],{calculate});
    expect(result.self.solarreturn?.status,result.self.solarreturn?.content).toBe('ready');
    expect(invoke.mock.calls[0][1].params).toMatchObject({returnLat:'0s00',returnLon:'0w00'});
  });

  it.runIf(process.env.HOROSA_VERIFY_LIVE_TIMED === '1').each(['solarreturn','lunarreturn'] as const)(
    '%s：真实服务的非整分坐标结果与参考端正文一致', async key => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(textReference.frozenNow));
      const post = async (endpoint:string,body:unknown) => {
        const response = await fetch(`http://127.0.0.1:8090${endpoint}`,{
          method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
        });
        expect(response.status).toBe(200);
        return response.json();
      };
      const calculate = vi.spyOn(api,'pcOperation').mockImplementation(async request => {
        const data = await post('/api/v1/pc/operations',request);
        expect(data.response?.ResultCode).toBe(0);
        return data;
      });
      let actual:any;
      const invoke = vi.spyOn(native,'invokeAstroPredictiveNative').mockImplementation(async (_endpoint,payload) => {
        const data = await post('/api/v1/predict/native',{endpoint:'astro_predictive_native',method:payload.method,params:payload.params});
        expect(data.ResultCode).toBe(0);
        actual = data.Result;
        return actual;
      });
      const source = {id:`live-decimal-${key}`,kind:'astrology',params:{
        date:'1990-05-18',time:'16:30:00',zone:'+08:00',latitude:39.9042,longitude:116.4074,gender:'male',hsys:1,zodiacal:0,
      },settings:{[key]:{datetime:'2026-11-10 12:00:00',asporb:1,nodeRetrograde:false,
        dirLat:'40.7128',dirLon:'-74.0060',dirZone:'-05:00'}}};
      const result = await prepareSingleTechniqueResults(source,[key]);
      expect(result.self[key]?.status,result.self[key]?.content).toBe('ready');
      expect(calculate).toHaveBeenCalledTimes(1);
      expect(invoke).toHaveBeenCalledTimes(1);
      expect(invoke.mock.calls[0][1].params).toMatchObject({lat:'39.9042',lon:'116.4074',
        returnLat:'40.7128',returnLon:'-74.0060',returnZone:'-05:00'});
      // The native wire format uses numeric 0 for the same tropical zodiac.
      const comparable = structuredClone(actual);
      expect(comparable.dirParams.zodiacal).toBe(0);
      expect(textReference.captured[key].result.dirParams.zodiacal).toBe('Tropical');
      comparable.dirParams.zodiacal = 'Tropical';
      expect(comparable).toEqual(textReference.captured[key].result);
      expect(result.self[key]?.content).toBe(textReference.expected[key]);
    },30000,
  );
});
