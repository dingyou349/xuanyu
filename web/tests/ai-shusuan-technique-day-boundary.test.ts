import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import oracle from './fixtures/ai-shusuan-mount-reference-expanded.json';
import { textForYizhangjingReference } from './fixtures/yizhangjing-reference-compat';

const yizhangjing: any = JSON.parse(readFileSync(path.resolve(process.cwd(), 'tests/fixtures/yizhangjing-oracle.json'), 'utf8'));
const previousTimezone = process.env.TZ;
beforeAll(() => { process.env.TZ = 'Asia/Shanghai'; });
afterAll(() => {
  if (previousTimezone === undefined) delete process.env.TZ;
  else process.env.TZ = previousTimezone;
});

describe('命盘技法设置覆盖随盘八字日界', () => {
  it('参评数使用技法指定的日界与晚子取干', async () => {
    const item = oracle.canping.find(case_ => case_.id === 'latezi-before-lichun-today')!;
    const source = { id: item.id, params: { ...item.params, after23NewDay: 1, lateZiHourUseNextDay: 1 },
      settings: { canping: { ...item.opts, after23NewDay: 0, lateZiHourUseNextDay: 0 } }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['canping']);
    expect(result.self.canping?.status).toBe('ready');
    expect(result.self.canping?.content).toBe(item.expected);
  });

  it('河洛使用技法指定的日界与晚子取干', async () => {
    const item = oracle.heluo.find(case_ => case_.id === 'calendar-before-lichun')!;
    const source = { id: item.id, params: { ...item.params, after23NewDay: 1, lateZiHourUseNextDay: 1 },
      settings: { heluo: { after23NewDay: 0, lateZiHourUseNextDay: 0 } }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['heluo']);
    expect(result.self.heluo?.status).toBe('ready');
    expect(result.self.heluo?.content).toBe(item.expected);
  });

  it('河洛技法层日界优先于档案中旧的页面专属字段', async () => {
    const item = oracle.heluo.find(case_ => case_.id === 'calendar-before-lichun')!;
    const source = { id: item.id, params: { ...item.params, options: { heluoAfter23NewDay: 1, heluoLateZiHourUseNextDay: 1 } },
      settings: { heluo: { after23NewDay: 0, lateZiHourUseNextDay: 0 } }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['heluo']);
    expect(result.self.heluo?.status).toBe('ready');
    expect(result.self.heluo?.content).toBe(item.expected);
  });

  it('一掌经使用技法指定的日界', async () => {
    const item = yizhangjing.cases.find((case_: any) => case_.id === 'c056');
    expect(item).toBeTruthy();
    const source = { id: item.id, params: { ...item.params, lat: 30, after23NewDay: 1 },
      settings: { yizhangjing: { ...item.opts, after23NewDay: 0 } }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['yizhangjing']);
    expect(result.self.yizhangjing?.status).toBe('ready');
    expect(createHash('sha256').update(textForYizhangjingReference(result.self.yizhangjing!.content)).digest('hex')).toBe(item.expect.snapshotSha256);
  });

  it('参评数使用技法指定的真太阳时', async () => {
    const item = oracle.canping.find(case_ => case_.id === 'leap-day-foreign-zone')!;
    const source = { id: item.id, params: { ...item.params, timeAlg: 1 },
      settings: { canping: { ...item.opts, timeAlg: 0 } }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['canping']);
    expect(result.self.canping?.status).toBe('ready');
    expect(result.self.canping?.content).toBe(item.expected);
  });

  it('河洛使用技法指定的真太阳时', async () => {
    const item = oracle.heluo.find(case_ => case_.id === 'leap-day-foreign-zone')!;
    const source = { id: item.id, params: { ...item.params, timeAlg: 1 },
      settings: { heluo: { timeAlg: 0 } }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['heluo']);
    expect(result.self.heluo?.status).toBe('ready');
    expect(result.self.heluo?.content).toBe(item.expected);
  });

  it('一掌经使用技法指定的真太阳时', async () => {
    const item = yizhangjing.cases.find((case_: any) => case_.id === 'c001');
    expect(item).toBeTruthy();
    const source = { id: item.id, params: { ...item.params, lat: 30, timeAlg: 1 },
      settings: { yizhangjing: { ...item.opts, timeAlg: 0 } }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['yizhangjing']);
    expect(result.self.yizhangjing?.status).toBe('ready');
    expect(createHash('sha256').update(textForYizhangjingReference(result.self.yizhangjing!.content)).digest('hex')).toBe(item.expect.snapshotSha256);
  });
});
