import {afterAll,afterEach,beforeAll,beforeEach,describe,expect,it,vi} from 'vitest';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {resolve} from 'node:path';
import {prepareSingleTechniqueResults} from '../src/ai/pairComputation';
import {buildQuickMountSource} from '../src/ai/quickMount';
import * as bridge from '../src/platform/tauriBridge';
import {__resetClassicalGlobalsCacheForTest} from '../src/renderers/astroClassical/classicalChartGlobals';
import {referenceGermanyMountSnapshot} from './helpers/referenceGermanyMountSnapshot';
import reference from './fixtures/ai-india-germany-v315-snapshot-delta.json';

const captureName='tests/fixtures/ai-germany-live-v3132-oracle.json.gz';
const frozen=readFileSync(resolve(process.cwd(),captureName));
const oracle=JSON.parse(gunzipSync(frozen).toString('utf8'));
type GermanyCase = { id:string; settings:any; requests:any[]; expected:string };
const cases:GermanyCase[]=oracle.cases;
const expectedText=(item:GermanyCase)=>referenceGermanyMountSnapshot(item.id,item.expected,'germanyLive');
const runLive = process.env.HOROSA_VERIFY_LIVE_GERMANY === '1';
const liveOrigin = process.env.HOROSA_MOUNT_TEST_URL || 'http://127.0.0.1:8090';
const fixtureBytes = (name: string) => readFileSync(resolve(process.cwd(), 'tests/fixtures', name));
const readCapture = (bytes: Buffer) => JSON.parse(gunzipSync(bytes).toString('utf8'));
const digest = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');
beforeEach(()=>{localStorage.clear();__resetClassicalGlobalsCacheForTest();});
afterEach(()=>{vi.restoreAllMocks();delete window.HOROSA_API_BASE_URL;localStorage.clear();__resetClassicalGlobalsCacheForTest();});
function source(item:GermanyCase){
  const { date, time, zone, lat, lon, hsys, zodiacal } = item.requests.find(request => request.operation === 'astro.chart').params;
  return {id:`synthetic-germany-${item.id}`,kind:'astrology',params:{date,time,zone,lat,lon,gender:'male',hsys,zodiacal},
    settings:{germany:item.settings}};
}
describe('量化盘历史计算录制与当前参考正文',()=>{
  it('将当前参考正文修订绑定到原始本命与中点录制',()=>{
    expect(reference.version).toBe('v3.15.0');
    expect(digest(frozen)).toBe(reference.frozenInput['web/tests/fixtures/ai-germany-live-v3132-oracle.json.gz']);
  });
  it.each(cases)('$id：录制本命和中点回包生成完整参考正文',async item=>{
    const calculate=vi.spyOn(bridge,'calculateChartNative').mockImplementation(async(payload:any)=>{
      const operation=payload.fullGermany?'astro.germany':'astro.chart';
      const row=item.requests.find((request:any)=>request.operation===operation);
      expect(row).toBeDefined();
      return {kind:payload.kind,params:payload.params,result:structuredClone(row.result)} as any;
    });
    const result=await prepareSingleTechniqueResults(source(item),['germany']);
    expect(result.self.germany?.status,result.self.germany?.content).toBe('ready');
    expect(result.self.germany?.content).toBe(expectedText(item));
    expect(calculate).toHaveBeenCalledTimes(2);
  });
});

describe.runIf(runLive)('量化盘实际 HTTP 计算和完整挂载对照星阙 3.15', () => {
  const currentBytes = runLive ? fixtureBytes('germany-mount-http-reference.json.gz') : null;
  const current = currentBytes && readCapture(currentBytes);
  const bodies = runLive ? readCapture(fixtureBytes('ai-mount-bodies-v315.json.gz')) : null;
  beforeAll(() => {
    expect(digest(currentBytes!)).toBe(reference.germanyHttpFixtureSha256);
    expect(current.version).toBe(1);
    expect(current.commit).toBe(reference.commit);
    expect(current.commit).toBe(bodies.provenance.commit);
    expect(current.httpArchiveSha256).toBe(bodies.provenance.httpArchiveSha256);
    expect(current.variants.map((row: { id: string }) => row.id)).toEqual(cases.map(row => `recheck-germany-${row.id}`));
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(bodies.provenance.clock));
  });
  afterAll(() => vi.useRealTimers());

  it.each(cases)('$id：本命、中点和完整正文', async item => {
    const id = `recheck-germany-${item.id}`;
    const expected = bodies.variants.find((row: { id: string }) => row.id === id);
    const midpoint = current.variants.find((row: { id: string }) => row.id === id);
    const natal = current.natal;
    expect(expected.status).toBe('ready');
    expect(digest(expected.content)).toBe(expected.bodySha256);
    const profile = expected.profile;
    const [date, time] = profile.birth.split(' ');
    const chart = buildQuickMountSource('natal', {
      date, time, zone: profile.zone, latitude: profile.gpsLat, longitude: profile.gpsLon,
      cityName: profile.pos ?? '', name: profile.name, gender: profile.gender === 0 ? 'female' : 'male',
    }, id);
    Object.assign(chart.params, {
      hsys: natal.params.hsys, zodiacal: natal.params.zodiacal, lat: profile.lat, lon: profile.lon,
      gpsLat: profile.gpsLat, gpsLon: profile.gpsLon,
    });
    chart.settings = { germany: expected.settings ?? {} };
    const endpoint = new URL(liveOrigin);
    expect(endpoint.protocol).toBe('http:');
    expect(endpoint.hostname).toBe('127.0.0.1');
    window.HOROSA_API_BASE_URL = endpoint.origin;
    const fetchActual = globalThis.fetch;
    const calls: Array<{ request: { operation: string; params: unknown }; result: any }> = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const response = await fetchActual(input, init);
      const request = JSON.parse(String(init?.body));
      const body = await response.clone().json();
      expect(response.status).toBe(200);
      expect(body.response?.ResultCode).toBe(0);
      calls.push({ request, result: body.response.Result });
      return response;
    });
    const result = await prepareSingleTechniqueResults(chart, ['germany']);
    expect(result.self.germany?.status, result.self.germany?.content).toBe('ready');
    expect(result.self.germany?.content).toBe(expected.content);
    expect(calls).toHaveLength(2);
    const actualNatal = calls.find(row => row.request.operation === 'astro.chart');
    const actualMidpoint = calls.find(row => row.request.operation === 'astro.germany');
    // The reference adds a null Java controller identifier to the natal request.
    const { cid, ...natalParams } = natal.params;
    expect(cid).toBeNull();
    expect(actualNatal?.request.params).toEqual(natalParams);
    expect(actualMidpoint?.request.params).toEqual(midpoint.params);
    // The source has its own primary-direction revision stamp. The PC wrapper
    // also supplies a predictives field, outside this natal and midpoint contract.
    const expectedNatal = structuredClone(natal.result);
    const localNatal = JSON.parse(JSON.stringify(actualNatal!.result));
    delete expectedNatal.params.pdSyncRev;
    delete localNatal.params.pdSyncRev;
    delete localNatal.predictives;
    // The recording's JSON serialization combines signed zeros only.
    expect(localNatal).toEqual(expectedNatal);
    expect(JSON.parse(JSON.stringify(actualMidpoint!.result))).toEqual(midpoint.result);
  }, 120_000);
});
