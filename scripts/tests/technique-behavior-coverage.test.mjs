import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildObligations, summarize } from '../audit/technique-behavior-coverage.mjs';
import { applyRunEvidence, registerHttpBehaviorCases } from '../audit/technique-behavior-coverage.evidence.mjs';
import { loadReference, loadReferenceCheckout } from '../audit/technique-behavior-coverage.sources.mjs';
import { replayPageModels, zhufangPagePlan } from '../audit/technique-behavior-coverage.models.mjs';
import { loadZhufangPageEvidence, readZhufangPageWire } from '../audit/lib/zhufang-page-evidence.mjs';

import { compareWorkbenchChoiceRows, tongSheFaPlan, workbenchChoiceRegistrations } from '../audit/lib/technique-workbench-choices.mjs';
import { compareLiurenCasts, compareLiurenWorkbench, liurenMoment, liurenPlan, liurenRegistrations } from '../audit/lib/technique-workbench-liuren.mjs';
import { liurenCastCases } from '../audit/lib/technique-workbench-liuren-casts.mjs';
import { registerSourcePackChecks, sourcePackCheckKey } from '../audit/lib/technique-source-pack-checks.mjs';

const history = [
  { technique: 'bazi', items: [{ id: 'HB.DESTINY.BAZI.INPUT.TIME', description: '时间', aspect: 'INPUT', status: 'verified', oracleCaseIds: ['time-a'] },
    { id: 'HB.DESTINY.BAZI.PERSISTENCE.AI_SNAPSHOT', description: '恢复已保存的排盘快照', aspect: 'PERSISTENCE',
      status: 'excepted', oracleCaseIds: ['bazi-snapshot-restored'] }] },
  { technique: 'content-pages', items: [{ id: 'HB.CONTENT.PAGES.AI', status: 'not-applicable' }] },
];
const candidate = {
  routes: [{ id: 'bazi', label: '八字', kind: 'bazi' }],
  modules: [{ kind: 'bazi', label: '八字', optionFields: [{ key: 'method', choices: [{ value: 0 }, { value: 1 }] }] }],
  capabilities: [{ kind: 'bazi', nativeBuild: true, nativeEntry: 'calculate-chart', offline: true, endpoint: 'calculate_chart' }],
  serviceKinds: ['bazi'], desktopKinds: [{ kind: 'bazi', build: true, endpoint: 'calculate_chart' }], pilots: [],
};
const reference = {
  status: 'current', routes: [{ id: 'bazi', label: '八字', file: 'pages/index.js' }, { id: 'new-technique', label: '新增技法', file: 'pages/index.js' }],
  settings: [], archives: [],
};

test('links only the named source checks whose historical inputs exercise them', () => {
  const root = new URL('../../', import.meta.url);
  const obligations = [];
  const checks = registerSourcePackChecks(obligations, root, reference);
  assert.equal(checks.size, 323);
  assert.equal(obligations.flatMap(row => row.caseIds).length, checks.size);
  assert.ok(obligations.every(row => row.dimension === 'source-pack-case' && row.status === 'missing'));
  const find = caseId => [...checks.values()].find(row => row.caseId === caseId);
  assert.match(find('acg-js-259').target, /acgColors$/);
  assert.match(find('bazi-local-zihour-yezi').target, /zichu$/);
  assert.match(find('bazi-local-zihour-zizheng').target, /yezi$/);
  assert.match(find('qimen-local-wangshuai-baseline').target, /snapshot$/);
  assert.equal(find('election-mundane-000').scope, 'partial');
  assert.equal(find('qimen-local-pan-dayJiaJu-1'), undefined);
  assert.equal(find('qimen-local-pan-jinhanMenPai-0'), undefined);
  assert.equal(find('election-chart-c1'), undefined);
});

test('source check evidence must match the registered pack, input and exact result scope', async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'xuanyu-source-pack-check-'));
  const hash = bytes => createHash('sha256').update(bytes).digest('hex');
  const pack = 'horosa-example-local-js', behaviorId = 'HB.DESTINY.EXAMPLE.OUTPUT.META';
  const caseId = 'test', target = 'source-pack:example/case', input = { n: 5 };
  const source = { status: 'current', checkout: root, path: root, referenceRevision: 'a'.repeat(40) };
  const sources = { 'source.js': hash('code') };
  const dir = path.join(root, 'acceptance/oracle/packs', pack, 'cases', behaviorId);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(root, 'source.js'), 'code');
  writeFileSync(path.join(dir, caseId + '.json'), JSON.stringify({ oracleId: pack, behaviorId, caseId, request: { body: input } }));
  const fields = ['value'];
  const plan = new Map([[sourcePackCheckKey(pack, behaviorId, caseId), { target, caseId, scope: 'partial', fields }]]);
  async function apply(overrides = {}) {
    const expected = 12, actual = overrides.actual ?? expected;
    const row = { behaviorId, caseId, scope: 'partial', fields, input, expected, actual,
      inputSha256: hash(JSON.stringify(input)), referenceSha256: hash(JSON.stringify(expected)),
      candidateSha256: hash(JSON.stringify(actual)), status: expected === actual ? 'pass' : 'fail', ...overrides };
    const wire = JSON.stringify({ runId: 'current', reference: { root, revision: source.referenceRevision },
      packs: [{ pack, sources, candidateSources: sources, cases: [row] }] });
    writeFileSync(path.join(root, 'report.json'), wire);
    const evidence = path.join(root, 'index.json');
    writeFileSync(evidence, JSON.stringify({ schemaVersion: 1, runId: 'current', referenceRevision: source.referenceRevision,
      reports: [{ collector: 'source-packs', path: 'report.json', sha256: hash(wire), exitCode: 0 }] }));
    const obligations = [target, behaviorId].map(id => ({ id, caseIds: [caseId], status: 'missing' }));
    await applyRunEvidence({ root, source, obligations, evidence, runId: 'current', sourcePackChecks: plan });
    return obligations.map(item => item.status);
  }
  try {
    assert.deepEqual(await apply(), ['verified', 'missing']);
    assert.deepEqual(await apply({ fields: ['another'] }), ['missing', 'missing']);
    assert.deepEqual(await apply({ input: { n: 6 } }), ['missing', 'missing']);
    assert.deepEqual(await apply({ actual: 12.000000000001 }), ['failed', 'missing']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('registers exact historical HTTP requests and the Gong12 extension with their own scope', async () => {
  const obligations = [];
  const { registrations } = await registerHttpBehaviorCases(obligations, reference);
  const external = registrations.filter(row => ['case', 'gong12-extension'].includes(row.check));
  assert.ok(external.length > 300);
  assert.equal(new Set(obligations.map(row => row.id)).size, obligations.length);
  const expected = new Map(obligations.map(row => [row.id, row]));
  for (const row of external) {
    const item = expected.get(row.behaviorId);
    assert.ok(item?.caseIds.includes(row.caseId));
    assert.equal(item.status, 'missing');
    assert.equal(item.dimension, 'historical-case');
  }
  assert.ok(obligations.every(row => !row.id.startsWith('HB.')));
});

test('TongSheFa choices bind the actual transition and compare the mounted snapshot and rendered lines', () => {
  const choices = workbenchChoiceRegistrations();
  assert.equal(new Set(choices.filter(row => row.target.startsWith('choice:tongshefa/')).map(row => row.target)).size, 32);
  assert.equal(choices.filter(row => row.target === 'result:cnyibu/tongshefa').length, 32);
  assert.equal(choices.filter(row => row.target === 'runtime:tongshefa/client').length, 32);
  const [step] = tongSheFaPlan;
  const panel = { names: ['无妄', '复'], stacks: Array(4).fill('阳、阴、阴') };
  const observed = { id: step.id, before: step.before, selection: step.selection,
    choices: [...'乾兑离震巽坎艮坤'].map(value => `（${value}）`),
    panels: { 本卦: panel, 互潜: panel, 错亲: panel }, snapshot: '完整盘面' };
  assert.ok(compareWorkbenchChoiceRows([step], [observed], [observed])[0].equal);
  assert.deepEqual(compareWorkbenchChoiceRows([step], [observed], [{ ...observed, snapshot: '旧盘面' }])[0].mismatches, ['snapshot']);
  const changed = { ...observed.panels, 互潜: { ...panel, stacks: Array(4).fill('阳、阴、阳') } };
  assert.deepEqual(compareWorkbenchChoiceRows([step], [observed], [{ ...observed, panels: changed }])[0].mismatches, ['panels']);
  assert.throws(() => compareWorkbenchChoiceRows([step], [observed], [{ ...observed, selection: step.before }]));
  assert.throws(() => compareWorkbenchChoiceRows([step], [observed], [{ ...observed, choices: observed.choices.slice(1) }]));
  assert.throws(() => compareWorkbenchChoiceRows([step], [observed], []));
});

test('LiuRen receipt retains every setting and recomputes separate full-text difference paths', () => {
  const rows = liurenPlan.map(item => ({ id: item.id, before: item.before, value: item.value, offered: [item.option],
    selected: item.selected[0], snapshot: '[起盘信息]\n[四课]\n[三传]\n[七政]\n原版' }));
  const other = rows.map((row, index) => ({ ...row, before: liurenPlan[index].beforeLabel }));
  const input = liurenMoment;
  assert.equal(liurenRegistrations().length, 69);
  assert.equal(compareLiurenWorkbench({ input, rows }, { input, rows: other }).length, 21);
  other[0].snapshot = other[0].snapshot.replace('原版', '另一盘');
  assert.deepEqual(compareLiurenWorkbench({ input, rows }, { input, rows: other })[0].differences,
    [{ path: '[七政]/1', reference: '原版', candidate: '另一盘' }]);
  other[0].value = 4;
  assert.throws(() => compareLiurenWorkbench({ input, rows }, { input, rows: other }));
});

test('LiuRen cast receipts require all actual menu choices and retain the separate initial archive publication', () => {
  const offered = liurenCastCases.map(item => item.label);
  const snapshot = '[起盘信息]\n[四课]\n[三传]\n[七政]\n原版';
  const reference = { casts: liurenCastCases.map(({ id, value, before, originalLabel, branch, number }) => ({
    id, value, before, selected: originalLabel, branch, number, offered, snapshot,
  })), archive: liurenCastCases.filter(item => item.reopen).map(item => ({
    id: item.id, selected: item.originalLabel, snapshotOnMount: '[object Object]', snapshot, requests: 0,
    saved: { payload: { castMethod: item.value, liureng: {}, snapshot: { content: snapshot } } },
  })) };
  const candidate = { casts: reference.casts.map((row, index) => ({ ...row, selected: liurenCastCases[index].label,
    before: liurenCastCases[index].beforeLabel })), archive: reference.archive.map(row => ({
    id: row.id, snapshot, requests: 0, saved: { params: { options: {
      castMethod: row.saved.payload.castMethod, liurengFrozenCourse: 'frozen',
    } } },
  })) };
  const compared = compareLiurenCasts(reference, candidate);
  assert.equal(compared.casts.filter(row => row.equal).length, 26);
  assert.equal(compared.archive.filter(row => row.equal).length, 5);
  assert.ok(compared.archive.every(row => row.initialPublicationDifferences[0].reference === '[object Object]'));
  candidate.archive[0].snapshot = snapshot.replace('原版', '另一盘');
  const changed = compareLiurenCasts(reference, candidate).archive[0];
  assert.equal(changed.equal, false);
  assert.deepEqual(changed.candidateRoundTrip, [{ path: '[七政]/1', reference: '原版', candidate: '另一盘' }]);
  assert.throws(() => compareLiurenCasts(reference, { ...candidate, casts: candidate.casts.slice(1) }));
});

test('an old pass, a new source-only technique and a supported runtime each require independent current evidence', () => {
  const { obligations, historical, routes } = buildObligations({ candidate, reference, history, exceptions: [] });
  const row = id => obligations.find(item => item.id === id);
  assert.equal(historical.items, 3);
  assert.equal(historical.excluded, 1);
  assert.equal(row('HB.DESTINY.BAZI.INPUT.TIME').status, 'missing');
  assert.equal(row('HB.CONTENT.PAGES.AI'), undefined);
  assert.equal(row('HB.DESTINY.BAZI.PERSISTENCE.AI_SNAPSHOT')?.status, 'missing');
  assert.equal(row('result:new-technique').status, 'blocked');
  assert.deepEqual(routes.find(item => item.id === 'bazi').inventories, ['bazi']);
  for (const id of ['result:bazi', 'runtime:bazi/tauri', 'runtime:bazi/service', 'runtime:bazi/offline', 'choice:bazi/method/0', 'choice:bazi/method/1']) assert.equal(row(id).status, 'missing', id);
  const counts = summarize(obligations);
  assert.equal(counts.applicable, counts.missing + counts.blocked);
  assert.equal(counts.verified, 0);
});

test('current East Asia and two local Zhufang page models compare whole independently computed trees', async context => {
  const root = path.resolve(import.meta.dirname, '../..');
  if (!existsSync('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/HOROSA_PROJECT_DIR.txt')) {
    return context.skip('Designated Windows reference checkout is unavailable');
  }
  const pending = process.env.XUANYU_TEST_REFERENCE_REVISION;
  const checkout = pending ? loadReferenceCheckout(root, pending) : null;
  const source = checkout ? { ...checkout, status: 'current', path: checkout.sourceRoot } : await loadReference(root);
  assert.equal(source.status, 'current', source.problem);
  const obligations = ['mingother/dongya/tibetan', 'mingother/dongya/iching', 'mingother/zhufang/mayan', 'mingother/zhufang/dreamspell',
    'mingother/zhufang/hd', 'mingother/zhufang/spirit'].map(route => ({ id: 'result:' + route, status: 'missing' }));
  const measured = await replayPageModels({ root, source, obligations, runId: 'test' });
  assert.equal(measured.reason, undefined, measured.reason);
  assert.equal(measured.cases.length, 7);
  assert.ok(measured.cases.every(row => row.equal && row.inputSha256 && row.expected && row.actual));
  assert.deepEqual(obligations.map(row => row.status), ['verified', 'verified', 'verified', 'verified', 'missing', 'missing']);
});

test('only a current indexed complete case set can close its own behavior; a differing value survives', async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'xuanyu-behavior-'));
  const hash = bytes => createHash('sha256').update(bytes).digest('hex');
  const valueHash = item => hash(JSON.stringify(item));
  const source = { status: 'current', checkout: root, path: root, referenceRevision: 'a'.repeat(40) };
  writeFileSync(path.join(root, 'engine.js'), 'code');
  const obligation = () => ({ id: 'HB.DESTINY.BAZI.INPUT.TIME', caseIds: ['a', 'b'], status: 'missing' });
  const input = { t: '12:00' }, expected = { answer: ['one', 'two'] };
  const item = (id, actual = expected) => ({ id, behaviorIds: [obligation().id], scope: 'case',
    input, inputSha256: valueHash(input), expected, expectedSha256: valueHash(expected), actual, actualSha256: valueHash(actual),
    status: valueHash(actual) === valueHash(expected) ? 'pass' : 'fail' });
  async function check(cases, indexChanges = {}, changes = {}, candidateSha256) {
    const raw = JSON.stringify({ runId: 'now', referenceRevision: source.referenceRevision, reference: { root, sources: { 'engine.js': hash('code') } },
      candidateIdentity: { before: { pid: 1 }, after: { pid: 1 } },
      candidateSources: { 'engine.js': hash('code') }, cases, ...changes });
    writeFileSync(path.join(root, 'report.json'), raw);
    const index = { schemaVersion: 1, runId: 'now', referenceRevision: source.referenceRevision,
      reports: [{ collector: 'historical', path: 'report.json', sha256: hash(raw), exitCode: 0 }], ...indexChanges };
    const evidence = path.join(root, 'index.json');
    writeFileSync(evidence, JSON.stringify(index));
    const obligations = [obligation()];
    const historicalPlan = cases.map(({ id, behaviorIds, scope }) => ({ id, behaviorIds, scope }));
    await applyRunEvidence({ root, source, obligations, evidence, runId: 'now', historicalPlan, candidateSha256 });
    return obligations[0];
  }
  try {
    assert.equal((await check([item('a')])).status, 'missing');
    assert.equal((await check([item('a'), item('b')])).status, 'verified');
    assert.equal((await check([item('a'), item('b', { answer: ['two', 'one'] })])).status, 'failed');
    const candidateSha256 = hash('current candidate');
    const olderSha256 = hash('older candidate');
    const differingCases = [item('a'), item('b', { answer: ['two', 'one'] })];
    await assert.rejects(check(differingCases, { candidateSha256: olderSha256 }, {}, candidateSha256), /candidate SHA-256/);
    await assert.rejects(check(differingCases, {}, {}, candidateSha256), /candidate SHA-256/);
    assert.equal((await check(differingCases, { candidateSha256 }, {}, candidateSha256)).status, 'failed');
    assert.equal((await check([item('a'), { ...item('b'), scope: 'partial' }])).status, 'missing');
    await assert.rejects(check([item('a')], { runId: 'old' }), /run/i);
    assert.notEqual((await check([item('a'), item('b')], {}, { candidateSources: { 'engine.js': hash('older') } })).status, 'verified');
    assert.notEqual((await check([item('a'), item('b')], {}, { referenceRevision: 'b'.repeat(40) })).status, 'verified');
    assert.notEqual((await check([item('a'), { ...item('b'), actualSha256: hash('bad') }])).status, 'verified');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a failed Skill report or collector cannot promote passing individual comparisons', async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'horosa-skill-behavior-'));
  const hash = bytes => createHash('sha256').update(bytes).digest('hex');
  const source = { status: 'current', checkout: root, path: root, referenceRevision: 'a'.repeat(40) };
  const audit = path.join(root, 'scripts/audit');
  const record = { id: 'astrochart-default', status: 'passed', inputSha256: 'a'.repeat(64), expectedSha256: 'b'.repeat(64),
    actualSha256: 'b'.repeat(64), checks: Object.fromEntries([
      'fullOriginalResult', 'sameInput', 'selectedConsumer', 'http', 'rawDecoded', 'rawHashes', 'referenceIdentity',
      'contract', 'enginePin', 'complete',
    ].map(check => [check, true])) };
  try {
    mkdirSync(audit, { recursive: true });
    writeFileSync(path.join(root, 'source.js'), 'source');
    // Isolate the catalogue receipt from the execution details of the original engines.
    writeFileSync(path.join(audit, 'verify-skill-pilot.py'), [
      'def cases(): return [{"id":"astrochart-default", "technique":"astrochart"}]',
      'def assess(case, directory, report): return report["techniques"][0]["cases"][0]',
    ].join('\n'));
    for (const [status, exitCode] of [['failed', 0], ['passed', 4]]) {
      const raw = JSON.stringify({ schemaVersion: 2, runId: 'now', status, referenceRevision: source.referenceRevision,
        referenceRoot: root, candidateIdentityBefore: { pid: 1 }, candidateIdentityAfter: { pid: 1 },
        candidateSources: { 'source.js': hash('source') }, referenceSources: { 'source.js': hash('source') },
        techniques: [{ id: 'astrochart', status: 'passed', cases: [record] }] });
      writeFileSync(path.join(root, 'report.json'), raw);
      const evidence = path.join(root, 'index.json');
      writeFileSync(evidence, JSON.stringify({ schemaVersion: 1, runId: 'now', referenceRevision: source.referenceRevision,
        reports: [{ collector: 'skill', path: 'report.json', sha256: hash(raw), exitCode }] }));
      const obligations = [{ id: 'skill:astrochart', status: 'missing' }];
      const rows = await applyRunEvidence({ root, source, obligations, evidence, runId: 'now' });
      assert.equal(obligations[0].status, 'missing');
      assert.equal(rows[0].compared, 0);
      assert.match(rows[0].reason, /Skill run did not pass/);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('Zhufang live evidence rejects the Python ingress, changed Normal settings, and altered raw bytes', () => {
  const { birth, steps } = zhufangPagePlan();
  const selected = steps.find(step => step.id === 'second-quadrant').settings;
  const encoded = value => Buffer.from(JSON.stringify(value));
  const hash = value => createHash('sha256').update(value).digest('hex');
  const input = { ...birth, hdTrueNode: Number(selected.hdTrueNode), spiritQuadrant: selected.spiritQuadrant };
  const result = { humanDesign: { trueNode: selected.hdTrueNode, personality: Array(13).fill(null), design: Array(13).fill(null) },
    spiritNames: { quadrant: selected.spiritQuadrant, ibnEzra: Array(5).fill(null), quadrantRows: Array(4).fill(null) } };
  const request = encoded(input), response = encoded({ ResultCode: 0, Result: result });
  const wire = { server: 'java', endpoint: '/astroextra/zhufang', method: 'POST', status: 200,
    wireRequestBase64: request.toString('base64'), wireRequestSha256: hash(request),
    responseBodyBase64: response.toString('base64'), responseSha256: hash(response),
    requestText: request.toString(), decodedText: response.toString(), encryption: '0' };
  const read = (row, settings = selected) => readZhufangPageWire(row, 'reference', {}, birth, settings);
  assert.deepEqual(read(wire).remote, result);
  assert.throws(() => read({ ...wire, server: 'python' }), /normal Java page route/);
  assert.throws(() => read(wire, { ...selected, spiritQuadrant: 3 }), /selected settings/);
  assert.throws(() => read({ ...wire, responseSha256: '0'.repeat(64) }), /wire bytes or digest/);
});

test('Zhufang page model receipts bind to the current run and candidate build', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'xuanyu-zhufang-'));
  try {
    mkdirSync(path.join(root, 'target'));
    const evidence = path.join(root, 'target', 'receipt.json');
    writeFileSync(evidence, JSON.stringify({ schemaVersion: 1, status: 'passed', runId: 'earlier',
      original: { runId: 'earlier' }, candidate: { runId: 'earlier' } }));
    const options = { root, evidence, source: {}, plan: zhufangPagePlan() };
    assert.throws(() => loadZhufangPageEvidence({ ...options, runId: 'earlier' }), /this run and build/);
    assert.throws(() => loadZhufangPageEvidence({ ...options, runId: 'current', candidateSha256: 'a'.repeat(64) }), /different run/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
