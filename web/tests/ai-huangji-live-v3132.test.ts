import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import oracle from './fixtures/ai-huangji-mount-v3132-oracle.json';
import webPreview from './fixtures/ai-huangji-web-v3132-oracle.json';

const base = process.env.HOROSA_MOUNT_TEST_URL;
let prepareSingleTechniqueResults: typeof import('../src/ai/pairComputation').prepareSingleTechniqueResults;

describe.runIf(Boolean(base))('皇极经世同盘真实服务自动挂载', () => {
  beforeAll(async () => {
    window.HOROSA_API_BASE_URL = base;
    ({ prepareSingleTechniqueResults } = await import('../src/ai/pairComputation'));
  });
  afterAll(() => { delete window.HOROSA_API_BASE_URL; });

  it('默认设置的完整正文与参考服务和参考源码生成的金标一致', async () => {
    const reference = oracle.cases.find(item => item.id === 'default')!;
    const source = { id: 'huangji-beijing-live', params: {
      date: reference.date, time: reference.time, zone: '+08:00', latitude: 39.9, longitude: 116.4,
    } };
    const result = await prepareSingleTechniqueResults(source, ['huangji']);
    expect(result.self.huangji?.status, result.self.huangji?.content).toBe('ready');
    expect(result.self.huangji?.content).toBe(reference.expected);
    // The running reference's shorter preview is wholly contained at the
    // start; the source-based result also includes history and classic text.
    expect(result.self.huangji?.content?.startsWith(webPreview.content)).toBe(true);
  }, 120_000);
});
