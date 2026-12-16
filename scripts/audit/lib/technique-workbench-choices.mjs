import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

export const tongSheFaChoices = { taiyin: '太阴·本体', taiyang: '太阳·方法', shaoyang: '少阳·认识', shaoyin: '少阴·宇宙' };
const defaultSelection = { taiyin: '巽', taiyang: '坤', shaoyang: '震', shaoyin: '震' };
const gua = [...'乾兑离震巽坎艮坤'];
const resultTargets = ['result:cnyibu/tongshefa', 'runtime:tongshefa/client'];
const fixture = 'web/tests/fixtures/tongshefa-original-source-oracle.json';
const testName = '逐项实际改选四个八卦控件，绑定三个盘面和完整挂载快照';
export const workbenchChoiceTest = { file: 'tests/tongshefa-panel.test.tsx', name: testName };
export const workbenchChoiceCandidateFiles = [
  'scripts/audit/lib/technique-workbench-choices.mjs', 'scripts/audit/lib/technique-workbench-choices.d.mts',
  'scripts/audit/lib/technique-workbench-original.mjs',
  'scripts/audit/replay-technique-workbench-choices.mjs', 'web/' + workbenchChoiceTest.file,
  'web/src/renderers/tongshefa/TongSheFaPanel.tsx', 'web/src/platform/tongshefa/compute.ts',
  'web/src/platform/tongshefa/tongshefaReference.js', 'web/src/platform/liuyao/GuaConst.js',
  'web/src/components/shared/FieldSelect.tsx', 'web/src/components/ui/combobox.tsx',
  'web/src/ai/snapshotRegistry.ts', 'web/src/ai/techniqueSnapshots.ts',
  'web/src/ai/original/mantic/index.ts', 'web/src/ai/techniqueContentSettings.ts', 'pnpm-lock.yaml', fixture,
];

export const tongSheFaPlan = Object.keys(tongSheFaChoices).flatMap(field => {
  const values = [...gua.filter(value => value !== defaultSelection[field]), defaultSelection[field]];
  return values.map((value, index) => ({
    id: `workbench/tongshefa/${field}/${encodeURIComponent(value)}`,
    target: `choice:tongshefa/${field}/${encodeURIComponent(value)}`,
    field, value, choiceCount: values.length,
    before: { ...defaultSelection, [field]: index === 0 ? defaultSelection[field] : values[index - 1] },
    selection: { ...defaultSelection, [field]: value },
  }));
});

export function shortTongSheFaName(value) {
  return /^([乾兑离震巽坎艮坤])为.$/u.exec(value)?.[1] ?? (value.length <= 2 ? value : value.slice(2));
}

export function workbenchChoiceRegistrations() {
  return tongSheFaPlan.flatMap(({ id, target }) => [target, ...resultTargets].map(target => ({ id, target })));
}

export function workbenchChoiceFileHashes(root, files) {
  const base = realpathSync(root);
  return Object.fromEntries(files.map(name => {
    const absolute = realpathSync(path.resolve(base, name));
    const relative = path.relative(base, absolute);
    assert.ok(relative && !path.isAbsolute(relative) && !relative.startsWith('..'), `Invalid workbench evidence path ${name}`);
    return [name, hash(readFileSync(absolute))];
  }));
}

const hash = bytes => createHash('sha256').update(bytes).digest('hex');

export const workbenchChoiceVitestFile = 'workbench-choices-vitest.json';

export function checkWorkbenchChoiceVitest(directory) {
  const bytes = readFileSync(path.join(directory, workbenchChoiceVitestFile));
  const report = JSON.parse(bytes);
  const ran = report.testResults.flatMap(row => row.assertionResults).filter(row => row.title === workbenchChoiceTest.name);
  assert.ok(report.success && ran.length === 1 && ran[0].status === 'passed', 'Candidate workbench test was not run to completion');
  return { sha256: hash(bytes), name: ran[0].title, status: ran[0].status, exitCode: 0 };
}

export function verifyTongSheFaArchive(root, rows) {
  const archive = JSON.parse(readFileSync(path.join(root, fixture)));
  const all = new Map(archive.allCombos.map(row => [row.s, row]));
  assert.equal(all.size, 4096);
  for (const row of rows) {
    const selection = Object.keys(defaultSelection).map(key => row.selection[key]).join('');
    assert.equal(hash(row.snapshot), all.get(selection)?.t, `Current original mounted snapshot differs from the frozen combination ${selection}`);
  }
}

export function compareWorkbenchChoiceRows(plan, original, candidate) {
  for (const rows of [original, candidate]) {
    assert.equal(rows.length, plan.length);
    for (const [index, item] of plan.entries()) {
      const row = rows[index];
      assert.equal(row.id, item.id);
      assert.deepEqual(row.before, item.before);
      assert.deepEqual(row.selection, item.selection);
      assert.ok(Array.isArray(row.choices) && row.choices.length === item.choiceCount &&
        row.choices.some(label => label.endsWith(`（${item.value}）`)), item.id);
      assert.ok(typeof row.snapshot === 'string' && row.snapshot.length > 0, item.id);
      assert.deepEqual(Object.keys(row.panels).sort(), ['互潜', '本卦', '错亲']);
      for (const { names, stacks } of Object.values(row.panels)) {
        assert.ok(names.length === 2 && names.every(Boolean) && stacks.length === 4 &&
          stacks.every(stack => /^[阴阳](、[阴阳]){2}$/.test(stack)), item.id);
      }
    }
  }
  return plan.map((item, index) => {
    const expected = original[index], actual = candidate[index];
    const mismatches = ['choices', 'panels', 'snapshot'].filter(key => !isDeepStrictEqual(expected[key], actual[key]));
    return { id: item.id, targets: [item.target, ...resultTargets], equal: mismatches.length === 0, mismatches, producedResult: true,
      scope: 'Selected choice, available control values, all three rendered matrices and complete mounted snapshot' };
  });
}

export function validateWorkbenchChoiceReport({ root, source, report, directory, runId, exitCode }) {
  assert.ok(runId && report.runId === runId && report.collector === 'workbench-choices' && report.schemaVersion === 1 &&
    report.referenceRevision === source.referenceRevision && realpathSync(report.referenceRoot) === realpathSync(source.path),
  'Workbench choice report identifies a different run or source');
  assert.deepEqual(workbenchChoiceFileHashes(root, workbenchChoiceCandidateFiles), report.candidateSources);
  const originalFiles = Object.keys(report.referenceSources);
  for (const required of ['components/tongshefa/TongSheFaMain.js', 'components/xq-ui/index.js', 'utils/moduleAiSnapshot.js']) {
    assert.ok(originalFiles.includes('astrostudyui/src/' + required), `Missing original workbench source ${required}`);
  }
  assert.deepEqual(workbenchChoiceFileHashes(source.path, originalFiles), report.referenceSources);
  assert.deepEqual(report.test, checkWorkbenchChoiceVitest(directory));
  const cases = compareWorkbenchChoiceRows(tongSheFaPlan, report.original, report.candidate);
  verifyTongSheFaArchive(root, report.original);
  assert.deepEqual(cases, report.cases);
  const equal = cases.every(row => row.equal);
  assert.equal(report.status, equal ? 'passed' : 'failed');
  assert.equal(exitCode, equal ? 0 : 1);
  return cases;
}
