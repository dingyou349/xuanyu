import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const base = process.env.HOROSA_MOUNT_TEST_URL;
let prepareSingleTechniqueResults: typeof import('../src/ai/pairComputation').prepareSingleTechniqueResults;

describe.runIf(Boolean(base))('印度主盘与附加盘实际网页网关', () => {
  beforeAll(async () => {
    window.HOROSA_API_BASE_URL = base;
    ({ prepareSingleTechniqueResults } = await import('../src/ai/pairComputation'));
  });
  afterAll(() => { delete window.HOROSA_API_BASE_URL; });

  it('独立原生请求产生 D9 主盘、D7 简表及 Chara 中运', async () => {
    const source = { id: 'india-live-synthetic', params: { date: '1990-01-01', time: '12:00:00',
      zone: '+08:00', latitude: 39.9, longitude: 116.4 }, settings: { india: {
      indiaChartnum: 9, indiaExtraVargas: [9, 7], indiaDashaSystem: 'chara',
      indiaDashaVariants: { rasiAntarSplit: 'equal' },
    } } };
    const result = await prepareSingleTechniqueResults(source, ['indiachart']);
    const layer = result.self.indiachart;
    expect(layer?.status, layer?.content).toBe('ready');
    expect(layer?.content).toContain('分盘：D9');
    expect(layer?.content).toContain('系统：Chara');
    expect(layer?.content).toContain('小运序列(Antardasha');
    expect(layer?.content).toContain('── D7 子嗣 ──');
    expect(layer?.content).not.toContain('── D9 合作 ──');
    expect(layer?.content).not.toMatch(/undefined|NaN/);
  }, 60_000);

  it('本机引擎真实主盘包含六力、KP 四级、座运、年盘和行运正文', async () => {
    const source = { id: 'india-live-d1-synthetic', params: { date: '1990-01-01', time: '12:00:00',
      zone: '+08:00', latitude: 39.9, longitude: 116.4 } };
    const result = await prepareSingleTechniqueResults(source, ['indiachart']);
    const layer = result.self.indiachart;
    expect(layer?.status, layer?.content).toBe('ready');
    for (const expected of ['[Shadbala 六力]', '| 星曜 | 总力 | 所需 | 达标比 |',
      '[KP 意义者 Significators]', '| 星曜 | 司宫 | A 星主所占 | B 自占 | C 星主所主 | D 自主 |',
      '[座运·Chakra]', '[Tajika 年主]', '[Tajika 年 Yoginī]', '[Tajika Patyāyinī 年运]',
      '[行运 Gochara（从日）]', '[过运×大运联动]']) {
      expect(layer?.content).toContain(expected);
    }
    expect(layer?.content).not.toMatch(/undefined|NaN/);
  }, 60_000);
});
