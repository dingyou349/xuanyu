import { afterAll, beforeAll, expect, it } from 'vitest';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import oracle from './fixtures/ai-shusuan-mount-reference-expanded.json';

const previousTimezone = process.env.TZ;
beforeAll(() => { process.env.TZ = 'Asia/Shanghai'; });
afterAll(() => {
  if (previousTimezone === undefined) delete process.env.TZ;
  else process.env.TZ = previousTimezone;
});

it('页面保存的古法 canpingMethod 进入命盘挂载', async () => {
  const item = oracle.canping.find(case_ => case_.id === 'gu-mingGongQiyun')!;
  const source = { id: 'canping-page', params: { ...item.params,
    options: { canpingMethod: 'gu', dayunRule: 'mingGongQiyun' } }, result: {} };
  const result = await prepareSingleTechniqueResults(source, ['canping']);
  expect(result.self.canping?.status).toBe('ready');
  expect(result.self.canping?.content).toBe(item.expected);
});

it('技法专属取法覆盖随盘保存的页面取法', async () => {
  const item = oracle.canping.find(case_ => case_.id === 'ming-mingGongQiyun')!;
  const source = { id: 'canping-explicit', params: { ...item.params,
    options: { canpingMethod: 'gu', dayunRule: 'mingGongQiyun' } },
    settings: { canping: { method: 'ming' } }, result: {} };
  const result = await prepareSingleTechniqueResults(source, ['canping']);
  expect(result.self.canping?.status).toBe('ready');
  expect(result.self.canping?.content).toBe(item.expected);
});
