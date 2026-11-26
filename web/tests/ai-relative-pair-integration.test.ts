import { beforeEach, describe, expect, it, vi } from 'vitest';
import { preparePairTechniqueResults } from '../src/ai/pairComputation';
import { buildPairTechniqueContext } from '../src/ai/pairContext';
import { computeRelativeMount, type RelativeMountSection } from '../src/ai/relativeMountComputation';
import { orchestrationCandidates } from '../src/ai/orchestrationContext';

vi.mock('../src/ai/relativeMountComputation', () => ({ computeRelativeMount: vi.fn() }));

const self = { id: 'a', name: '甲', kind: 'astrology', params: {
  date: '1990-05-18', time: '10:00:00', zone: '+08:00', latitude: 30, longitude: 120,
} };
const partner = { id: 'b', name: '乙', kind: 'astrology', params: {
  date: '1992-03-07', time: '08:30:00', zone: '-05:00', latitude: 40, longitude: -74, hsys: 3,
} };
const sections = [
  { name: '比较盘', status: 'ready' as const, content: '比较事实'.repeat(5000) },
  { name: '组合盘', status: 'ready' as const, content: '组合事实'.repeat(5000) },
  { name: '影响盘', status: 'missing' as const, content: '[未提供] 影响盘：服务故障' },
  { name: '关系量化', status: 'ready' as const, content: '[关系量化] 真实评分 73' },
];

beforeEach(() => { localStorage.clear(); vi.mocked(computeRelativeMount).mockReset(); });

describe('关系盘自动挂载接线', () => {
  it('合盘使用 A 的默认口径，分配各项预算并用同一份起盘信息发送正文', async () => {
    const header = '[关系起盘信息]\n星盘A：甲\n星盘B：乙\n\n';
    const koota = '[八重合]\n合计 14.5 / 36';
    const facts: RelativeMountSection[] = [
      { ...sections[0]!, content: `${header}${sections[0]!.content}` },
      { ...sections[1]!, content: `${header}${sections[1]!.content}`, contextContent: sections[1]!.content },
      ...sections.slice(2),
      { name: '八重合', status: 'ready' as const, content: koota },
    ];
    vi.mocked(computeRelativeMount).mockResolvedValue({ content: '完整全文', missing: ['影响盘'], sections: facts });
    const calculated = await preparePairTechniqueResults(self, partner, ['relative']);
    expect(computeRelativeMount).toHaveBeenCalledWith(
      expect.objectContaining({ name: '甲', hsys: 1, date: '1990-05-18' }),
      expect.objectContaining({ name: '乙', date: '1992-03-07' }), 'relative', expect.any(Object));
    expect(calculated.relationships.map(layer => [layer.title, layer.status])).toEqual([
      [expect.stringContaining('比较盘'), 'ready'], [expect.stringContaining('组合盘'), 'ready'],
      [expect.stringContaining('影响盘'), 'missing'], [expect.stringContaining('关系量化'), 'ready'],
      [expect.stringContaining('八重合'), 'ready'],
    ]);
    const context = buildPairTechniqueContext(self, partner, ['relative'], { computed: calculated });
    expect(context.layers.find(layer => layer.title.includes('比较盘'))?.clipped).toBe(true);
    expect(context.layers.find(layer => layer.title.includes('组合盘'))?.clipped).toBe(true);
    expect(context.fullText).toContain('影响盘：服务故障');
    expect(context.fullText).toContain('[关系量化] 真实评分 73');
    expect(context.fullText).toContain(koota);
    const sent = context.budgetSource?.layers.filter(layer => layer.key.startsWith('relationship:relative'));
    expect(sent).toHaveLength(facts.length);
    facts.forEach((section, index) => {
      const content = section.contextContent ?? section.content;
      expect(sent?.[index]?.content === content, section.name).toBe(true);
    });
    expect(context.fullText.match(/\[关系起盘信息\]/g)).toHaveLength(1);
    expect(context.fullText).not.toContain('不含合婚评分');
    expect(context.missingTechniques?.some(name => name.includes('影响盘'))).toBe(true);
    expect(context.fullText.length).toBeLessThanOrEqual(24000);
    const orchestration = orchestrationCandidates({ chart: self, partner, keys: ['relative'], computed: calculated });
    expect(orchestration.candidates[0]?.context).toContain('组合事实');
    expect(orchestration.candidates[0]?.context).toContain('影响盘：服务故障');
    expect(orchestration.candidates[0]?.context).toContain('[关系量化] 真实评分 73');
  });

  it.each(['synastry', 'composite'] as const)('单项 %s 只暴露对应关系层', async key => {
    vi.mocked(computeRelativeMount).mockResolvedValue({ content: sections[0]!.content, missing: [], sections: [sections[0]!] });
    const calculated = await preparePairTechniqueResults(self, partner, [key]);
    expect(computeRelativeMount).toHaveBeenCalledWith(expect.anything(), expect.anything(), key, expect.anything());
    expect(calculated.relationships).toHaveLength(1);
    expect(calculated.relationships[0]?.key).toBe(`relationship:${key}`);
  });

  it('全部失败时关系层明确未提供，取消时不发布', async () => {
    vi.mocked(computeRelativeMount).mockRejectedValue(new Error('关系盘服务不可用'));
    const calculated = await preparePairTechniqueResults(self, partner, ['relative']);
    expect(calculated.relationships[0]).toMatchObject({ status: 'missing', content: expect.stringContaining('服务不可用') });
    const controller = new AbortController(); controller.abort();
    await expect(preparePairTechniqueResults(self, partner, ['relative'], { signal: controller.signal })).rejects.toThrow('取消');
  });
});
