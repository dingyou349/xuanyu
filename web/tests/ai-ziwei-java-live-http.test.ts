import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fixture from './fixtures/ai-ziwei-java-compat-v313.json';
import { calculateZiweiMountChart } from '../src/ai/ziweiMountSnapshot';

const base = process.env.HOROSA_MOUNT_TEST_URL;
describe.runIf(Boolean(base))('紫微 Java 兼容挂载经过真实 HTTP 服务', () => {
  beforeAll(() => { window.HOROSA_API_BASE_URL = base; });
  afterAll(() => { delete window.HOROSA_API_BASE_URL; });

  it.each(['ordinary', 'late-today', 'late-custom-pattern', 'leap-second-half', 'solar-cross-day'])(
    '%s 按相同生辰、日界和四化表取得参考盘', async id => {
      const item: any = fixture.cases.find(row => row.id === id);
      const request = item.request;
      const params = { ...request, latitude: 31.2, longitude: id === 'solar-cross-day' ? 100 : 121.5,
        ...(request.sihua ? { sihuaSchool: 'custom', sihuaCustomTable: request.sihua } : {}) };
      const { result } = await calculateZiweiMountChart(params);
      expect(result.chart.birth).toBe(`${request.date} ${request.time}`);
      expect(result.chart.ziweiIndex).toBe(item.expected.ziweiIndex);
      expect(result.chart.nongli.dayInt).toBe(item.expected.nongli.dayInt);
      expect(result.chart.bazi.bazi.day.ganzi).toBe(item.expected.pillars.day);
      expect(result.patterns.map((p: any) => ({ name: p.name, broken: p.broken }))).toEqual(item.expected.patterns);
    }, 60_000,
  );

  it('无效四化表由服务拒绝', async () => {
    const response = await fetch(`${base}/api/v1/calculate`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'ziwei', name: '测试', params: { date: '1990-05-18', time: '10:00:00', zone: '+08:00',
        latitude: 31.2, longitude: 121.5, gender: 'male', options: { sihua: '{}' } } }) });
    expect(response.status).toBe(400);
  });
});
