import { afterEach, describe, expect, it } from 'vitest';
import type { Chart } from '../src/types';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { guiceWorkspaceSourceKey } from '../src/platform/guice/guiceCase';
import { __resetTechniqueSnapshots, resolveTechniqueSnapshotForChart, saveTechniqueSnapshot } from '../src/ai/techniqueSnapshots';
import { buildAiExportDocument } from '../src/platform/aiExport';

const original = {
  id: 'saved-manual-a', kind: 'guice', name: '第一卦', recordType: 'case', coreVersion: 'test', calculatedAt: '2026-11-15T00:00:00Z',
  params: { date: '2020-06-01', time: '12:00:00', zone: '+08:00', latitude: 30, longitude: 120 },
  result: { frozenReading: 'a' },
} as Chart;

afterEach(__resetTechniqueSnapshots);

describe('Guice snapshots belong to one frozen manual workspace', () => {
  it('refuses another saved reading with identical time and place in exports and source resolution', () => {
    const other = { ...original, id: 'saved-manual-b', result: { frozenReading: 'b' } };
    expect(sourceSignature(other)).toBe(sourceSignature(original));
    saveTechniqueSnapshot('guice', '第一卦的完整正文', {
      sourceSignature: sourceSignature(original), guiceSourceKey: guiceWorkspaceSourceKey(original),
    });
    expect(resolveTechniqueSnapshotForChart('guice', original)?.content).toBe('第一卦的完整正文');
    expect(resolveTechniqueSnapshotForChart('guice', other)).toBeNull();
    expect(buildAiExportDocument({ kind: 'guice', chart: original }).hasSnapshot).toBe(true);
    expect(buildAiExportDocument({ kind: 'guice', chart: other }).hasSnapshot).toBe(false);
    expect(buildAiExportDocument({ kind: 'guice' }).hasSnapshot).toBe(false);
  });

  it('does not assign an anonymous or legacy reading to the current workspace', () => {
    saveTechniqueSnapshot('guice', '旧版无来源正文');
    expect(resolveTechniqueSnapshotForChart('guice', original)).toBeNull();
    expect(buildAiExportDocument({ kind: 'guice', chart: original }).hasSnapshot).toBe(false);
    saveTechniqueSnapshot('guice', '只有相同的时地', { sourceSignature: sourceSignature(original) });
    expect(resolveTechniqueSnapshotForChart('guice', original)).toBeNull();
  });
});
