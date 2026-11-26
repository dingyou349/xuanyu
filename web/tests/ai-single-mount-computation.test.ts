import { describe, expect, it, vi } from 'vitest';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { buildSingleTechniqueContext } from '../src/ai/pairContext';
import { syntheticAstrology } from './fixtures/syntheticNatalResponses';
import { syntheticZiweiContract } from './fixtures/syntheticZiweiContract';
import { orchestrationCandidates } from '../src/ai/orchestrationContext';

const chart = { id: 'one', name: '合成甲', kind: 'astrology', coreVersion: 'test',
  params: { date: '1990-05-18', time: '10:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'male' }, result: {} };

describe('单盘来源独立重算', () => {
  it('按所选档案真实参数计算四柱、紫微和西方星盘', async () => {
    const calculate = vi.fn(async (kind: string, params: any) => kind === 'ziwei-contract'
      ? syntheticZiweiContract(kind, params) : { kind, params, result: syntheticAstrology(params) });
    const result = await prepareSingleTechniqueResults(chart, ['natal', 'bazi', 'ziwei'], { calculate });
    expect(result.self.natal?.status).toBe('ready');
    expect(result.self.bazi?.status).toBe('ready');
    expect(result.self.ziwei?.status, result.self.ziwei?.content).toBe('ready');
    expect(calculate.mock.calls.map(call => call[0]).sort()).toEqual(['astrology', 'ziwei-contract']);
    expect(calculate.mock.calls.find(call => call[0] === 'astrology')?.[1]).toMatchObject({ date: '1990-05-18', time: '10:00:00' });
    expect(calculate.mock.calls.find(call => call[0] === 'ziwei-contract')?.[1].params).toMatchObject({ date: '1990-05-18', time: '10:00:00' });
    const text = buildSingleTechniqueContext(chart, ['natal', 'bazi', 'ziwei'], { computed: result }).fullText;
    expect(text).toContain('合成甲');
    expect(text).toContain('1990');
    expect(text).not.toMatch(/undefined|NaN/);
  });

  it('换盘后不能复用上一盘计算结果，缺少参数时如实报告', async () => {
    const result = await prepareSingleTechniqueResults(chart, ['bazi']);
    const next = { ...chart, name: '合成乙', params: { date: '2001-01-01' } };
    const stale = buildSingleTechniqueContext(next, ['bazi'], { computed: result });
    expect(stale.fullText).not.toContain(result.self.bazi?.content);
    expect(stale.missingTechniques?.length).toBeGreaterThan(0);
    const failed = await prepareSingleTechniqueResults(next, ['bazi']);
    const context = buildSingleTechniqueContext(next, ['bazi'], { computed: failed });
    expect(context.fullText).toContain('缺少');
    expect(context.missingTechniques?.length).toBeGreaterThan(0);
  });

  it('多技法编排只使用当前单盘的对应计算层', async () => {
    const keys = ['bazi', 'ziwei'];
    const singleComputed = await prepareSingleTechniqueResults(chart, keys, { calculate: syntheticZiweiContract });
    const result = orchestrationCandidates({ chart, partner: null, keys, computed: null, singleComputed, singleKeys: keys });
    expect(result.candidates.map(item => item.key)).toEqual(keys);
    expect(result.candidates[0].context).toContain(singleComputed.self.bazi!.content);
    expect(result.candidates[0].context).not.toContain(singleComputed.self.ziwei!.content);
    const other = { ...chart, params: { ...chart.params, date: '2001-01-01' } };
    const stale = orchestrationCandidates({ chart: other, partner: null, keys, computed: null, singleComputed, singleKeys: keys });
    expect(JSON.stringify(stale)).not.toContain(singleComputed.self.bazi!.content);
  });
});
