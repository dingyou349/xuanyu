import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import oracle from './fixtures/ai-kinastro-mount-v313-oracle.json';

// Opt-in: both the reference service and the current local Rust service must
// already be running. Responses are fetched live, not replaced with fixtures.
const enabled = process.env.HOROSA_KINASTRO_LIVE === '1';
const refOrigin = process.env.HOROSA_REFERENCE_ORIGIN || 'http://127.0.0.1:8899';
const nativeOrigin = process.env.HOROSA_NATIVE_ORIGIN || 'http://127.0.0.1:8090';
const birthCases = [
  { date: '1979-12-31', time: '23:59:00', zone: '-05:00', latitude: 40.7, longitude: -74, gender: 'male' },
  { date: '2000-02-29', time: '00:10:00', zone: '+05:30', latitude: 28.6, longitude: 77.2, gender: 'female' },
  { date: '2004-02-04', time: '15:20:00', zone: '+08:00', latitude: 23.1, longitude: 113.3, gender: 'male' },
];
const referenceCases: any[] = oracle.cases;
const base = referenceCases[0].params;
const cases: any[] = [
  ...referenceCases,
  ...['fendjing', 'beiji', 'nanji', 'chunzi'].flatMap(kind => birthCases.map(params => ({
    kind, params, options: kind === 'beiji' ? {} : { after23NewDay: 1, lateZiHourUseNextDay: 0 },
  }))),
  ...[
    { stemOverride: true, yearStem: '癸', hourStem: '辛' },
    { stemOverride: true, yearStem: '己', hourStem: '壬' },
  ].map(options => ({ kind: 'fendjing', params: base, options })),
  ...[
    { beijiKeMode: 'auto' },
    { beijiKeMode: 'manual', beijiKe: 2, beijiLookupCode: '1112', beijiKeyword: '婚' },
    { beijiKeMode: 'manual', beijiKe: 4, beijiLookupCode: '1111', beijiKeyword: '婚姻' },
    { beijiKeMode: 'manual', beijiKe: 8 },
  ].map(options => ({ kind: 'beiji', params: base, options })),
  ...[
    { nanjiMode: 'solar', nanjiSection: '子部', nanjiJianchu: '建', nanjiXiu: '角', nanjiChart: 1, nanjiPalace: '子', nanjiDegree: 30 },
    { nanjiMode: 'manual', nanjiLunarYear: 1975, nanjiSolarMonth: 12, nanjiHourZhi: '亥', nanjiAfterLichun: '1', nanjiDayGan: '丁', nanjiDayZhi: '卯' },
    { nanjiChart: 18, nanjiPalace: '午', nanjiDegree: 0.5, nanjiPasswordCode: '陰盛' },
  ].map(options => ({ kind: 'nanji', params: base, options })),
  ...[
    { chunziKeMode: 'manual', chunziKe: 1, chunziLunarMode: 'manual', chunziLunarMonth: 1, chunziLunarDay: 30 },
    { chunziKeMode: 'manual', chunziKe: 10, chunziLunarMode: 'auto', chunziMansion: '角', chunziHourBranch: '子', chunziResultLimit: 50 },
    { chunziKeMode: 'auto', chunziLunarMode: 'none', chunziLookupCode: '女紫15亥', chunziTags: '事业', chunziResultLimit: 5 },
  ].map(options => ({ kind: 'chunzi', params: base, options })),
];
let prepare: typeof import('../src/ai/pairComputation').prepareSingleTechniqueResults;
let originalFetch: typeof fetch;
let nativeResponses: any[] = [];

describe.skipIf(!enabled)('四种数术 AI 挂载：参考与本机服务实时全文', () => {
  beforeAll(async () => {
    window.HOROSA_API_BASE_URL = nativeOrigin;
    originalFetch = globalThis.fetch;
    globalThis.fetch = async (input, init) => {
      const response = await originalFetch(input, init);
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url === `${nativeOrigin}/api/v1/charts/calculate`) nativeResponses.push(await response.clone().json());
      return response;
    };
    ({ prepareSingleTechniqueResults: prepare } = await import('../src/ai/pairComputation'));
  });
  beforeEach(() => { localStorage.clear(); nativeResponses = []; });
  afterAll(() => { globalThis.fetch = originalFetch; delete window.HOROSA_API_BASE_URL; });

  it.each(cases)('$kind $params.date $options', async item => {
    // The mount resolves both global switches before calling the service.
    // Send the same resolved defaults to the reference: omitting them there
    // adds an explanatory "request omitted" row to an otherwise equal pan.
    const options = { ...(item.kind === 'beiji' ? {} : { after23NewDay: 1, lateZiHourUseNextDay: 1 }), ...item.options };
    // This reference input is not consumed by the reference engine and is
    // intentionally outside the native contract; omit it from both requests.
    delete options.nanjiDay;
    const [year, month, day] = item.params.date.split('-').map(Number);
    const [hour, minute, second] = item.params.time.split(':').map(Number);
    const refPayload = { ...item.params, ...options, year, month, day, hour, minute, second,
      lat: item.params.latitude, lon: item.params.longitude,
      gender: item.params.gender === 'female' ? '0' : '1', pos: '' };
    const response = await fetch(`${refOrigin}/${item.kind}/pan`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(refPayload),
      signal: AbortSignal.timeout(60000),
    });
    expect(response.ok, `参考 ${response.status}`).toBe(true);
    const envelope: any = await response.json();
    expect(envelope.ResultCode).toBe(0);
    const ref = envelope.Result;
    expect(typeof ref?.snapshot).toBe('string');
    expect(ref.snapshot.length).toBeGreaterThan(0);

    const source = { id: 'kinastro-live', params: item.params, settings: { [item.kind]: options } };
    const mounted = await prepare(source, [item.kind]);
    expect(nativeResponses).toHaveLength(1);
    expect(nativeResponses[0]?.coreVersion).toBe('rust-engine');
    const actual = nativeResponses[0]?.result;
    for (const key of ['technique', 'dateStr', 'timeStr', 'timezone', 'gender', 'dayBoundary']) {
      if (Object.hasOwn(ref, key)) expect(actual?.[key], key).toEqual(ref[key]);
    }
    expect(actual?.sections).toEqual(ref.sections);
    expect(actual?.snapshot).toBe(ref.snapshot);
    expect(mounted.self[item.kind]?.status, mounted.self[item.kind]?.content).toBe('ready');
    expect(mounted.self[item.kind]?.content).toBe(ref.snapshot);
  }, 90000);
});
