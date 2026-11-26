import { afterEach, describe, expect, it } from 'vitest';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';

// Explicitly opt in with a local test service; no user archives or model calls.
const testBase = process.env.HOROSA_MOUNT_TEST_URL;

describe.runIf(Boolean(testBase))('果老自动挂载真实 HTTP 链路', () => {
  afterEach(() => { delete window.HOROSA_API_BASE_URL; });

  it.each([
    { date: '1990-07-15', time: '12:00:00', latitude: 39.9, longitude: 116.4,
      settings: { doubingSu28: 2, guolaoLifeMode: 'asc', guolaoNodeMode: 'north_ketu' }, label: '北计南罗' },
    { date: '2000-01-01', time: '12:34:56', latitude: 26 + 4 / 60, longitude: 119 + 19 / 60,
      settings: { doubingSu28: 4, guolaoAyanamsa: 'raman', guolaoLifeMode: 'yumao', guolaoNodeMode: 'north_rahu' }, label: '北罗南计' },
  ])('实时计算并挂载合成盘 $date', async ({ date, time, latitude, longitude, settings, label }) => {
    window.HOROSA_API_BASE_URL = testBase;
    const source = { id: 'synthetic-live-guolao', kind: 'astrology',
      params: { date, time, zone: '+08:00', latitude, longitude, gender: 'male' },
      settings: { qizhengkin: settings } };
    const result = await prepareSingleTechniqueResults(source, ['qizheng']);
    const item = result.self.qizheng;
    expect(item?.status, item?.content).toBe('ready');
    expect(item?.content).toContain(label);
    expect(item?.content).toContain('[七政四余宫位与二十八宿星曜]');
    expect(item?.content).toContain('[大限]');
    expect(item?.content).toContain('命度宿主：');
    expect(item?.content).toContain('[三主与化曜]');
    expect(item?.content).toContain('生年化曜(A诀)：');
    expect(item?.content).toContain('[虚实]\n| 宫位 | 虚实 | 虚柱 | 实柱 |');
    expect(item?.content).toMatch(/\[神煞\]\n子：/);
    expect(item?.content).toMatch(/\[本命化曜\]\n本命年柱：/);
    expect(item?.content).toMatch(/\[流年流曜\]\n基准时刻：[^\n]+\n流年干支：/);
    expect(item?.content).toMatch(/\[政余格局\]\n(?:喜格：|无\n)/);
    expect(item?.content).toContain('[覆盖说明]');
  }, 30_000);
});
