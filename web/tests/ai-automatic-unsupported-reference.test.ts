import { describe, expect, it, vi } from 'vitest';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';

const source = { id: 'source', name: '合成案例', kind: 'astrology', result: {}, params: {
  date: '2000-01-01', time: '12:34:56', zone: '+08:00', latitude: 26.0764, longitude: 119.3152,
} };

describe('没有对应快照构建器的自动挂载', () => {
  it.each(['qimen'])(
    '%s 不把原始后台 JSON 当作参考端上下文', async key => {
      const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: { raw: '后台原始数据' } }));
      const result = await prepareSingleTechniqueResults(source, [key], { calculate });
      expect(result.self[key]).toMatchObject({ status: 'missing', reason: 'unsupported' });
      expect(result.self[key]?.content).not.toContain('后台原始数据');
      expect(calculate).not.toHaveBeenCalled();
    },
  );
});
