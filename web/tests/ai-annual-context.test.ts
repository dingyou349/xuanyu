import { describe, expect, it } from 'vitest';
import { parseAnnualYear, prepareAnnualContext } from '../src/ai/annualContext';

const chart = {
  id: 'annual-test', name: '测试命盘', kind: 'astrology',
  params: { date: '1990-05-18', time: '10:00:00', zone: '+08:00', latitude: 31.23, longitude: 121.47, gender: 'male' },
  result: { objects: {} },
};

describe('流年目标年与真实上下文', () => {
  it('支持数字、中文数字和相对年份，拒绝无法计算的年份', () => {
    const now = new Date(2026, 10, 8);
    expect(parseAnnualYear('', now)).toBe(2026);
    expect(parseAnnualYear('明年', now)).toBe(2027);
    expect(parseAnnualYear('二〇二七 年', now)).toBe(2027);
    expect(parseAnnualYear('2027年', now)).toBe(2027);
    expect(() => parseAnnualYear('随便哪年', now)).toThrow(/年份/);
    expect(() => parseAnnualYear('0', now)).toThrow(/年份/);
  });

  it('从真实八字与紫微计算目标年，切换年份后结果同步改变', async () => {
    const first = await prepareAnnualContext(chart as any, 2026);
    const next = await prepareAnnualContext(chart as any, 2027);
    expect(first.text).toContain('流年：2026年 丙午');
    expect(next.text).toContain('流年：2027年 丁未');
    expect(next.text).toContain('紫微斗数');
    expect(next.text).toContain('目标年：2027');
    expect(next.text).toMatch(/流年命宫|流年所在宫/);
    expect(next.text).not.toContain('流年：2026年 丙午');
  }, 20000);

  it('目标年超出结果范围时明确标为未提供，缺出生参数时不伪造', async () => {
    const distant = await prepareAnnualContext(chart as any, 2300);
    expect(distant.text).toMatch(/超出|未提供/);
    expect(distant.readyYears).toBe(0);
    await expect(prepareAnnualContext({ ...chart, params: { date: '1990-05-18' } } as any, 2027)).rejects.toThrow(/无法计算|未提供/);
  }, 20000);
});
