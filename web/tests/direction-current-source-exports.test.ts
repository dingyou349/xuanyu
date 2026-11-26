import {afterEach, beforeEach, expect, it} from 'vitest';
import {__resetTechniqueSnapshots, clearDirectionSnapshotSource, saveTechniqueSnapshot} from '../src/ai/techniqueSnapshots';
import {sourceSignature} from '../src/ai/sourceIdentity';
import {buildAllSnapshotsDocument} from '../src/shell/aiExportAll';
import {buildAiExportDocument} from '../src/platform/aiExport';

const chart = (id: string) => ({kind:'astrology', name:id, params:{date:'1990-01-01', time:'12:00:00', zone:'+08:00', latitude:30, longitude:120},
  result:{chart:{objects:[{id:'Sun'}]}}, coreVersion:'native', calculatedAt:'2026-11-02', calculationId:id}) as any;
const now = new Date('2026-11-02T12:00:00Z');
beforeEach(() => { clearDirectionSnapshotSource(); __resetTechniqueSnapshots(); });
afterEach(() => { clearDirectionSnapshotSource(); __resetTechniqueSnapshots(); });

it('all direction exports include only records bound to the current calculation', () => {
  const old = chart('old'), current = chart('current');
  saveTechniqueSnapshot('zodialrelease', '当前星释', {sourceSignature: sourceSignature(current)});
  saveTechniqueSnapshot('solarreturn', '旧返照', {sourceSignature: sourceSignature(old)});
  saveTechniqueSnapshot('astrology', '来源未知');
  const built = buildAllSnapshotsDocument(now, {chart: current, requireMatchingChart: true});
  expect(built.count).toBe(1);
  expect(built.document.text).toContain('当前星释');
  expect(built.document.text).not.toContain('旧返照');
  expect(built.document.text).not.toContain('来源未知');
  expect(buildAllSnapshotsDocument(now, {chart: null, requireMatchingChart: true}).count).toBe(0);
});

it('single direction export rejects an unscoped or previous-generation record', () => {
  const old = chart('old'), current = chart('current');
  saveTechniqueSnapshot('zodialrelease', '旧结果', {sourceSignature: sourceSignature(old)});
  expect(buildAiExportDocument({kind:'zodialrelease', chart:current, requireMatchingChart:true, now}).hasSnapshot).toBe(false);
  saveTechniqueSnapshot('zodialrelease', '无来源');
  expect(buildAiExportDocument({kind:'zodialrelease', chart:current, requireMatchingChart:true, now}).hasSnapshot).toBe(false);
  saveTechniqueSnapshot('zodialrelease', '当前结果', {sourceSignature: sourceSignature(current)});
  expect(buildAiExportDocument({kind:'zodialrelease', chart:current, requireMatchingChart:true, now}).text).toContain('当前结果');
});
