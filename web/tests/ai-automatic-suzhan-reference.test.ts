import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import oracle from './fixtures/ai-suzhan-mount-v313-oracle.json';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { calculateChartNative } from '../src/platform/tauriBridge';

vi.mock('../src/platform/tauriBridge', () => ({
  calculateChartNative: vi.fn(), isTauri: vi.fn(), invokeRustBackend: vi.fn(), invokeUniversalBackendRpc: vi.fn(),
}));

const cases: any[] = oracle.cases;
const fixturePath = (name: string) => path.resolve(process.cwd(), 'tests', 'fixtures', name);
const currentPalaces = JSON.parse(readFileSync(fixturePath('suzhan-original-source-oracle.json'), 'utf8')).mountPalaces;
function expectedSnapshot(item: any): string {
  const header = '[宿盘宫位与二十八宿星曜]\n';
  const [prefix, previous] = item.expected.split(header);
  const current = currentPalaces.projections.find((projection: { id: string }) => projection.id === item.id);
  expect(previous).toBe(current.before);
  // The v3.13 chart and body remain the oracle for unchanged fields.
  // v3.15 annotates ASC start, as recorded in the full supplemental mount.
  const bodyInfo = item.options.houseStartMode === 1
    ? prefix.replace('人事十二宫起盘：ASC起盘\n',
      '人事十二宫起盘：ASC起盘\n上升取法：改进(上升点真赤经,与行星、宫头同一坐标)\n')
    : prefix;
  return bodyInfo + header + current.after;
}
beforeEach(() => vi.resetAllMocks());

describe('宿占命盘自动挂载：参考真实盘与完整正文', () => {
  it('宫宿表更新沿用同一批参考星盘', () => {
    const bytes = readFileSync(fixturePath('ai-suzhan-mount-v313-oracle.json'));
    expect(currentPalaces.referenceRelease).toBe('v3.15.0');
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(currentPalaces.captureSha256);
    expect(currentPalaces.projections).toHaveLength(cases.length);
  });

  it.each(cases)('$id 保留盘面选项与参考文本', async item => {
    // The chart response is the Java /chart result; the separate bazi response
    // is intentionally inconsistent so it cannot silently replace chart.nongli.
    vi.mocked(calculateChartNative).mockImplementation(async (request: any) => request.kind === 'astrology'
      ? { result: { params: structuredClone(item.params), chart: structuredClone(item.chart) } } as any
      : { result: { bazi: { nongli: {}, fourColumns: { time: { ganzi: '甲子', branch: { cell: '子' } } } } } } as any);
    const source = { id: item.id, params: item.birth, settings: { suzhan: item.options } };
    const result = await prepareSingleTechniqueResults(source, ['suzhan']);
    expect(result.self.suzhan?.status, result.self.suzhan?.content).toBe('ready');
    expect(result.self.suzhan?.content).toBe(expectedSnapshot(item));
    expect(vi.mocked(calculateChartNative).mock.calls.filter(([arg]) => arg.kind === 'bazi')).toHaveLength(0);
    const request: any = vi.mocked(calculateChartNative).mock.calls.find(([arg]) => arg.kind === 'astrology')?.[0];
    for (const key of ['hsys', 'zodiacal', 'doubingSu28', 'siderealAyanamsa', 'after23NewDay', 'lateZiHourUseNextDay']) {
      if (Object.hasOwn(item.input, key)) {
        const expected = key === 'zodiacal' && item.input.doubingSu28 === 4 ? 1 : item.input[key];
        expect(request.params[key], `${item.id}: ${key}`).toEqual(expected);
      }
    }
  });

  it('原盘缺农历时可以使用独立四柱，不能以另一张盘的农历覆盖', async () => {
    const item = cases.find(row => row.id === 'default');
    const withoutNongli = structuredClone(item.chart);
    delete withoutNongli.nongli;
    const time = structuredClone(item.chart.nongli.bazi.time);
    vi.mocked(calculateChartNative).mockImplementation(async (request: any) => request.kind === 'astrology'
      ? { result: { params: structuredClone(item.params), chart: withoutNongli } } as any
      : { result: { bazi: { nongli: {}, fourColumns: { time } } } } as any);
    const result = await prepareSingleTechniqueResults({ id: item.id, params: item.birth }, ['suzhan']);
    expect(result.self.suzhan?.status, result.self.suzhan?.content).toBe('ready');
    expect(result.self.suzhan?.content).toBe(expectedSnapshot(item));
    expect(vi.mocked(calculateChartNative).mock.calls.filter(([arg]) => arg.kind === 'bazi')).toHaveLength(1);
  });
});
