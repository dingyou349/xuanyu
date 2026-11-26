import { describe, expect, it } from 'vitest';
import { buildPairTechniqueContext, buildSingleTechniqueContext, sourceSignature } from '../src/ai/pairContext';
import { resolveTechniqueSnapshotForChart, type TechniqueSnapshotRecord } from '../src/ai/techniqueSnapshots';
import { relocationExtrasFingerprint } from '../src/ai/relocationSettings';
import { auxiliaryLabMountFingerprint } from '../src/ai/auxiliaryLabMountComputation';

const self = { id: 'derived-self', name: '合成甲', kind: 'astrology', params: { date: '2000-01-01', time: '12:34:56', zone: '+08:00', lat: 26.0667, lon: 119.3167 }, result: {} };
const partner = { ...self, id: 'derived-partner', name: '合成乙', params: { ...self.params, time: '13:34:56' } };

function snapshot(module: string, content: string, source: unknown, invalidated = false): TechniqueSnapshotRecord {
  const params = (source as any).params;
  return { module, version: 1, content, createdAt: '2026-01-01T00:00:00Z', meta: { sourceSignature: sourceSignature(source),
    ...(['transformchart', 'zodiacsystems'].includes(module) ? { labSettingsFingerprint: JSON.stringify(auxiliaryLabMountFingerprint([module])) } : {}),
    ...(module === 'relocation' ? { relocationParams: params, relocationExtrasFingerprint: relocationExtrasFingerprint(params) } : {}) }, ...(invalidated ? { invalidated } : {}) };
}

describe('派生盘聚合挂载', () => {
  it('按参考端顺序汇合同源派生盘，排除其他命盘和已失效快照', () => {
    const records = [
      snapshot('relocation', '重置结果', self),
      snapshot('harmonic', '调波结果', self),
      snapshot('hellenastro', '十三分结果', self),
      snapshot('dwadasamsa', '其他命盘十二分', partner),
      snapshot('draconic', '失效龙盘', self, true),
      snapshot('zodiacsystems', '黄道结果', self),
      snapshot('transformchart', '变换结果', self),
    ];
    const result = buildSingleTechniqueContext(self, ['astrochart_like'], { snapshots: records });
    const layer = result.layers[0]!;
    expect(layer.status).toBe('missing');
    expect(layer.partial).toBe(true);
    expect(layer.content).toBe([
      '（以下为十三分盘）\n十三分结果', '（以下为调波盘）\n调波结果',
      '（以下为重置盘）\n重置结果', '（以下为变换盘）\n变换结果', '（以下为黄道制）\n黄道结果',
    ].join('\n\n'));
    expect(layer.detail).toContain('已取得 5/7 项');
    const exported = resolveTechniqueSnapshotForChart('astrochart_like', self, records);
    expect(exported?.content).toBe(layer.content);
    expect(exported?.meta?.derivedCharts).toEqual(['hellenastro', 'harmonic', 'relocation', 'transformchart', 'zodiacsystems']);
  });

  it('双盘分别聚合各自来源，缺少同源结果时保持缺失', () => {
    const records = [snapshot('hellenastro', '甲的十三分', self), snapshot('harmonic', '乙的调波', partner)];
    const result = buildPairTechniqueContext(self, partner, ['astrochart_like'], { snapshots: records });
    const a = result.layers.find(layer => layer.key === 'technique:astrochart_like')!;
    const b = result.layers.find(layer => layer.key === 'technique:astrochart_like@partner')!;
    expect(a.status).toBe('missing'); expect(a.partial).toBe(true); expect(a.content).toContain('甲的十三分'); expect(a.content).not.toContain('乙的调波');
    expect(b.status).toBe('missing'); expect(b.partial).toBe(true); expect(b.content).toContain('乙的调波'); expect(b.content).not.toContain('甲的十三分');
    const missing = buildSingleTechniqueContext(partner, ['astrochart_like'], { snapshots: [records[0]!] });
    expect(missing.layers[0]?.status).toBe('missing');
  });
});
