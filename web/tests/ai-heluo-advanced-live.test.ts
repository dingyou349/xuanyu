import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { heluoSnapshotFromNative } from '../src/ai/original/shusuan/adapters-b';

const base = process.env.HOROSA_MOUNT_TEST_URL;
let prepareSingleTechniqueResults: typeof import('../src/ai/pairComputation').prepareSingleTechniqueResults;
const natal = { date: '1990-05-18', time: '23:30:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'male' };
const opts = { ziShuMode: 'single', jiGongMode: 'legacy', zhiZunEnabled: true, pureGanKunVariant: 'alt',
  liuNianStep2: 'sequential', liunianStep2: 'sequential', huangdiOffset: 2697, liuYueMode: 'ying' };
const period = { segmentIndex: 0, yearIndex: 0, month: 1, day: 1 };
const settings = { heluoAdvanced: true, ziShuMode: 'single', jiGongMode: 'legacy',
  zhiZunEnabled: true, pureGanKunVariant: 'alt', liuNianStep2: 'sequential', huangdiOffset: '2697', liuYueMode: 'ying' };

async function rpc(action: string, params: Record<string, unknown>) {
  const response = await fetch(`${base}/api/v1/chart-rpc`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, payload: { params } }) });
  expect(response.ok).toBe(true);
  const envelope = await response.json();
  expect(envelope.ResultCode).toBe(0);
  return envelope.Result;
}

describe.runIf(Boolean(base))('河洛高级设置真实服务挂载', () => {
  beforeAll(async () => {
    window.HOROSA_API_BASE_URL = base;
    ({ prepareSingleTechniqueResults } = await import('../src/ai/pairComputation'));
  });
  afterAll(() => { delete window.HOROSA_API_BASE_URL; });

  it('出生参数覆盖使用与工作台同一原生回包和正文', async () => {
    const input = { date: natal.date, time: natal.time, zone: '-05:00', inspectionDate: natal.date, gender: 1,
      timeAlg: 3, lon: -74.006, lat: '-33.87', after23NewDay: 0, lateZiHourUseNextDay: 1,
      southMonth: 'chong', quHuaGong: 'tuWangKunGen', monthYangLing: true, opts, period };
    const actual = await rpc('shusuan/heluo-from-birth', input);
    const source = { id: 'heluo-advanced-live-birth', params: { ...natal, options: { ...settings,
      heluoSourceMode: 'birth', heluoZone: '-05:00', heluoTimeAlg: '3', heluoLongitude: '-74.006',
      heluoLatitude: '-33.87', heluoAfter23NewDay: '0', heluoLateZiHourUseNextDay: '1',
      heluoSouthMonth: 'chong', heluoYangLing: 'yang' } } };
    const mounted = await prepareSingleTechniqueResults(source, ['heluo']);
    expect(mounted.self.heluo?.status, mounted.self.heluo?.content).toBe('ready');
    expect(mounted.self.heluo?.content).toContain('1990-05-18 23:30:00，时区 -05:00');
    expect(mounted.self.heluo?.content).toContain('节气阴阳令：强制阳令');
    expect(mounted.self.heluo?.content).toContain(actual.originalFullSnapshot.trim());
  }, 120_000);

  it('手工四柱与阴阳令使用与工作台同一原生回包和正文', async () => {
    const input = { fourPillars: { year: '庚午', month: '辛巳', day: '辛丑', hour: '戊子' },
      birthYear: 1990, gender: '男', hourZhi: '子', monthZhi: '巳', monthYangLing: false, opts, period };
    const actual = await rpc('shusuan/heluo-select-period', input);
    const source = { id: 'heluo-advanced-live-manual', params: { ...natal, options: { ...settings,
      heluoSourceMode: 'manual', heluoYearPillar: '庚午', heluoMonthPillar: '辛巳',
      heluoDayPillar: '辛丑', heluoHourPillar: '戊子', heluoYangLing: 'yin' } } };
    const mounted = await prepareSingleTechniqueResults(source, ['heluo']);
    expect(mounted.self.heluo?.status, mounted.self.heluo?.content).toBe('ready');
    expect(mounted.self.heluo?.content).toContain('四柱来源：手工指定；庚午 辛巳 辛丑 戊子');
    expect(mounted.self.heluo?.content).toContain('节气阴阳令：强制阴令');
    expect(mounted.self.heluo?.content).toContain(heluoSnapshotFromNative(actual, input));
  }, 120_000);
});
