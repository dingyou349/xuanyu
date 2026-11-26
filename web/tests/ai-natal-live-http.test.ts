import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const base = process.env.HOROSA_MOUNT_TEST_URL;
let prepareSingleTechniqueResults: typeof import('../src/ai/pairComputation').prepareSingleTechniqueResults;

describe.runIf(Boolean(base))('本命和印度盘实际网页网关挂载', () => {
  beforeAll(async () => {
    window.HOROSA_API_BASE_URL = base;
    ({ prepareSingleTechniqueResults } = await import('../src/ai/pairComputation'));
  });
  afterAll(() => { delete window.HOROSA_API_BASE_URL; });

  it.each([
    { id: '西盘回归黄道', key: 'astrochart', params: { date: '2000-01-01', time: '12:34:56', zone: '+08:00', latitude: 26.076417, longitude: 119.315161, hsys: 1 } },
    { id: '西盘恒星黄道', key: 'astrochart', params: { date: '1987-09-04', time: '23:48:51', zone: '+05:30', latitude: 19.076, longitude: 72.8777, hsys: 3, zodiacal: 1, siderealAyanamsa: 'lahiri' } },
    { id: '印度 KP 流派', key: 'indiachart', params: { date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 39.906783, longitude: 116.397423, hsys: 1, nodeType: 'mean' }, settings: { india: { indiaSchool: 'kp', indiaNodeType: 'true' } } },
    { id: '印度 D9 其他口径', key: 'indiachart', params: { date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4 }, settings: { india: { chartnum: 9, indiaHsys: 7, indiaAyanamsa: 'raman', indiaNodeType: 'true' } } },
  ])('$id 来自当前请求并能生成快照', async ({ id, key, ...source }) => {
    const result = await prepareSingleTechniqueResults({ id, ...source }, [key]);
    expect(result.self[key]?.status, result.self[key]?.content).toBe('ready');
    expect(result.self[key]?.content).not.toMatch(/undefined|NaN/);
    if (id === '印度 KP 流派') expect(result.self[key]?.content).toContain('Krishnamurti');
    if (id === '印度 D9 其他口径') expect(result.self[key]?.content).toContain('Raman');
  }, 60_000);
});
