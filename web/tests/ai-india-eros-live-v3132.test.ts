import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const base = process.env.HOROSA_MOUNT_TEST_URL;
let prepareSingleTechniqueResults: typeof import('../src/ai/pairComputation').prepareSingleTechniqueResults;

describe.runIf(Boolean(base))('印度盘爱欲点的真实服务挂载', () => {
  beforeAll(async () => {
    window.HOROSA_API_BASE_URL = base;
    ({ prepareSingleTechniqueResults } = await import('../src/ai/pairComputation'));
  });
  afterAll(() => { delete window.HOROSA_API_BASE_URL; });

  // The reference service results are recorded in india-eros-live-v3132.json.
  it.each([
    ['16:30:00', '4th', '28˚射手51分'],
    ['02:00:00', '9th', '21˚天秤24分'],
  ])('uses the reference point for a synthetic chart at %s', async (time, house, position) => {
    const source = {
      id: `india-eros-${time}`,
      params: { date: '1990-05-18', time, zone: '+08:00', latitude: 39.9, longitude: 116.4 },
    };
    const result = await prepareSingleTechniqueResults(source, ['indiachart']);
    const layer = result.self.indiachart;
    expect(layer?.status, layer?.content).toBe('ready');
    const lines = layer?.content?.split('\n').filter(line => line.includes('爱欲点')) ?? [];
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line).toContain(`爱欲点 (${house}; -)`);
      expect(line).toContain(position);
    }
  }, 120_000);
});
