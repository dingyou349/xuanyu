import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

const base = process.env.HOROSA_MOUNT_TEST_URL;
const directOracle = JSON.parse(readFileSync('tests/fixtures/ai-primary-mount-v313-oracle.json', 'utf8'));
const chartOracle = JSON.parse(readFileSync('tests/fixtures/ai-primary-chart-mount-v313-oracle.json', 'utf8'));
let prepareSingleTechniqueResults: typeof import('../src/ai/pairComputation').prepareSingleTechniqueResults;
function syntheticSource(item: any, key: string) {
  const p = item.chartObj.params;
  const [date, time] = p.birth.split(' ');
  return { id: `synthetic-${key}`, params: { date, time, zone: p.zone, lat: p.lat, lon: p.lon, hsys: p.hsys, zodiacal: 0, gender: 1 }, settings: { [key]: item.options } };
}

describe.runIf(Boolean(base))('主限法实际网页网关链路', () => {
  beforeAll(async () => {
    window.HOROSA_API_BASE_URL = base;
    ({ prepareSingleTechniqueResults } = await import('../src/ai/pairComputation'));
  });
  afterEach(() => localStorage.clear());
  afterAll(() => { delete window.HOROSA_API_BASE_URL; });

  it('从合成档案计算主限表并展示真实事件', async () => {
    const item = directOracle.cases[0];
    const source = syntheticSource(item, 'primarydirect');
    const result = await prepareSingleTechniqueResults(source, ['primarydirect']);
    expect(result.self.primarydirect?.status, result.self.primarydirect?.content).toBe('ready');
    expect(result.self.primarydirect?.content).toContain('[主限法设置]');
    expect(result.self.primarydirect?.content).toContain('[主限法表格]');
    expect(result.self.primarydirect?.content).toContain('[方法说明]');
  }, 60_000);

  it('从合成档案计算主限外圈并与参考全文一致', async () => {
    const item = chartOracle.cases[0];
    const source = syntheticSource(item, 'primarydirchart');
    const result = await prepareSingleTechniqueResults(source, ['primarydirchart']);
    expect(result.self.primarydirchart?.status, result.self.primarydirchart?.content).toBe('ready');
    expect(result.self.primarydirchart?.content).toBe(item.expected);
  }, 60_000);
});
