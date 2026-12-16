import assert from 'node:assert/strict';
import { liurenCastCases } from './technique-workbench-liuren-casts.mjs';

export const liurenCastTargets = item => [`choice:liureng-gods/castMethod/${item.value}`,
  ...(item.branch ? [`choice:liureng-gods/xuanShiZhi/${encodeURIComponent(item.branch)}`] : [])];

export function compareLiurenCastResults(original, candidate, snapshotDiff) {
  if (!Object.hasOwn(original, 'casts') && !Object.hasOwn(candidate, 'casts')) return { casts: [], archive: [] };
  assert.equal(original.casts?.length, liurenCastCases.length);
  assert.equal(candidate.casts?.length, liurenCastCases.length);
  const archivePlan = liurenCastCases.filter(item => item.reopen);
  assert.equal(original.archive?.length, archivePlan.length);
  assert.equal(candidate.archive?.length, archivePlan.length);
  const labels = liurenCastCases.map(item => item.label).sort();
  const casts = liurenCastCases.map((item, index) => {
    const reference = original.casts[index], current = candidate.casts[index];
    for (const row of [reference, current]) {
      assert.equal(row.id, item.id);
      assert.equal(row.value, item.value, item.id);
      assert.deepEqual([...row.offered].sort(), labels, item.id);
      if (item.branch) assert.equal(row.branch, item.branch, item.id);
      if (item.number) assert.equal(row.number, item.number, item.id);
      for (const section of ['[起盘信息]', '[四课]', '[三传]', '[七政]']) {
        assert.ok(row.snapshot.includes(section), `${item.id} ${section}`);
      }
    }
    assert.equal(reference.selected, item.originalLabel, item.id);
    assert.equal(current.selected, item.label, item.id);
    assert.equal(reference.before, item.before, item.id);
    assert.equal(current.before, item.beforeLabel, item.id);
    const differences = snapshotDiff(reference.snapshot, current.snapshot);
    return {
      id: item.id, targets: liurenCastTargets(item), equal: differences.length === 0, differences, producedResult: true,
      scope: 'Actual cast method selection, supplemental method input and complete mounted LiuRen snapshot',
    };
  });
  const archive = archivePlan.map((item, index) => {
    const reference = original.archive[index], current = candidate.archive[index];
    assert.equal(reference.id, item.id);
    assert.equal(current.id, item.id);
    assert.equal(reference.saved.payload.castMethod, item.value, item.id);
    assert.equal(current.saved.params.options.castMethod, item.value, item.id);
    assert.ok(reference.saved.payload.liureng && current.saved.params.options.liurengFrozenCourse, item.id);
    assert.equal(reference.selected, item.originalLabel, item.id);
    assert.equal(reference.requests, 0, item.id);
    assert.equal(current.requests, 0, item.id);
    const preSaveReference = original.casts.find(row => row.id === item.id).snapshot;
    const preSaveCandidate = candidate.casts.find(row => row.id === item.id).snapshot;
    assert.equal(reference.saved.payload.snapshot.content, preSaveReference, item.id);
    const differences = snapshotDiff(reference.snapshot, current.snapshot);
    const referenceRoundTrip = snapshotDiff(preSaveReference, reference.snapshot);
    const candidateRoundTrip = snapshotDiff(preSaveCandidate, current.snapshot);
    const initialPublicationDifferences = reference.snapshotOnMount === current.snapshot ? [] : [
      { path: 'snapshotOnMount', reference: reference.snapshotOnMount ?? null, candidate: current.snapshot },
    ];
    return { id: item.id, equal: differences.length + referenceRoundTrip.length + candidateRoundTrip.length === 0,
      differences, referenceRoundTrip, candidateRoundTrip, initialPublicationDifferences };
  });
  return { casts, archive };
}
