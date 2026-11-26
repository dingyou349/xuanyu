import { describe, expect, it } from 'vitest';
import { buildTiebanFramework, buildTiebanFrameworkSnapshot } from '../src/ai/original/shusuan/tiebanMountFramework.js';
import oracle from './fixtures/ai-shaozi-tieban-mount-v313-oracle.json';

const cases = (oracle.cases as any[]).filter(item => item.kind === 'tieban');
describe('命盘自动挂载的铁板框架正文', () => {
  it.each(cases)('与参考端完整正文一致 %#', item => {
    const p = Object.fromEntries(item.pan.pillars.map((pillar: any) => [pillar.key, pillar.ganzhi]));
    const o = item.frameworkOptions || {};
    const model = buildTiebanFramework(p, {
      school: o.tiebanSchool || 'south', keSystem: o.tiebanKeSystem || 'qing8', ke: o.tiebanKe ?? 1,
      gender: item.params.gender === 'female' ? 0 : 1, birthYear: Number(item.params.date.slice(0, 4)),
    });
    expect(buildTiebanFrameworkSnapshot(model)).toBe(item.frameworkSnapshot);
  });
});
