import path from 'node:path';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isDeepStrictEqual } from 'node:util';
import { sha256 } from './technique-behavior-coverage.sources.mjs';
import { loadZhufangPageEvidence } from './lib/zhufang-page-evidence.mjs';

// These page models are the values consumed by the ordinary tables and charts.
// Compare the entire model before assigning the case to a constituent result tab.
const base = { date: '1990-05-18', time: '16:30:25', zone: '+08:00', ad: 1, gender: 1, lat: 39.9, lon: 116.4 };
const instant = Date.parse('2026-11-27T04:00:00.000Z');
const chart = { chart: { objects: [
  { id: 'Sun', lon: 0, house: 'House1' }, { id: 'Moon', lon: 179.9999, house: 'House6' },
  { id: 'Mars', lon: 359.9999, house: 'House12' },
] } };
const eastern = [
  ['normal', base, { fenyeVersion: 'common', ichingMerge: 'horizon', flowYear: 2026 }],
  ['leap-midnight', { ...base, date: '2000-02-29', time: '00:00:00', zone: '-03:30', gender: 0, lat: -34.6, lon: -58.4 },
    { fenyeVersion: 'fajue', ichingMerge: 'lower', flowYear: 2000 }],
  ['new-year', { ...base, date: '1987-07-26', time: '23:59:59', zone: '+05:45', lon: 85.3 },
    { fenyeVersion: 'common', ichingMerge: 'upper', flowYear: 1988 }],
];
const westernCalendars = [
  ['normal', '1990-05-18', 584283], ['leap-day', '2000-02-29', 584285],
  ['day-out-of-time', '2026-07-25', 584286], ['new-year', '1987-07-26', 584283],
];

export function zhufangPagePlan() {
  const birth = { date: '1990-01-01', time: '12:00:00', zone: '+08:00', ad: 1,
    lat: '30n00', lon: '120e00', hsys: 1, gender: 1 };
  let settings = { mayanCorrelation: 584283, hdTrueNode: true, spiritQuadrant: 1 };
  const steps = [{ id: 'normal', request: true, settings }];
  for (const [id, label, option, key, value, setting] of [
    ['mean-node', '人类图交点', '平交点', 'hdTrueNode', 'mean', false],
    ['second-quadrant', '灵名象限', '2 · 5 · 8 · 11 宫', 'spiritQuadrant', 2, 2],
    ['third-quadrant', '灵名象限', '3 · 6 · 9 · 12 宫', 'spiritQuadrant', 3, 3],
    ['true-node', '人类图交点', '真交点', 'hdTrueNode', 'true', true],
    ['first-quadrant', '灵名象限', '1 · 4 · 7 · 10 宫', 'spiritQuadrant', 1, 1],
    ['correlation-584285', '玛雅历关联常数', '584285', 'mayanCorrelation', 584285, 584285],
    ['correlation-584286', '玛雅历关联常数', '584286', 'mayanCorrelation', 584286, 584286],
    ['correlation-584283', '玛雅历关联常数', '584283', 'mayanCorrelation', 584283, 584283],
  ]) {
    settings = { ...settings, [key]: setting };
    steps.push({ id, change: { label, option, value }, settings, request: key !== 'mayanCorrelation',
      ...(id === 'first-quadrant' ? { referenceReuse: 'normal' } : {}) });
  }
  return { birth, steps, clock: new Date(instant).toISOString() };
}

function snapshotParts(text) {
  const labels = ['玛雅历', '十三月亮历', '人类图', '灵名字母'];
  const parts = text.split(/\n(?=\[(?:玛雅历|十三月亮历|人类图|灵名字母)\])/);
  if (parts.length !== labels.length || parts.some((lines, index) => !lines.startsWith(`[${labels[index]}]\n`) ||
    lines.split('\n').length < 2 || lines.includes('未算出'))) throw Error('Zhufang save path did not provide all four current snapshot sections');
  return parts;
}

export async function replayPageModels({ root, source, obligations, runId, pageModelEvidence, candidateSha256 }) {
  const info = { collector: 'page-models', runId, scope: 'complete local chart models with fixed clock and chart inputs',
    cases: [], referenceRevision: source.referenceRevision };
  if (source.status !== 'current') return { ...info, reason: 'Current reference unavailable' };
  try {
    const { sourceTree, canonical, jsonValue } = await import('../../acceptance/oracle/tools/current-source/runtime.mjs');
    const target = sourceTree(root, path.join(root, 'web/src'));
    const ui = path.join(source.path, 'astrostudyui');
    const webRequire = createRequire(path.join(root, 'web/package.json'));
    const { build } = createRequire(webRequire.resolve('vite/package.json'))('esbuild');
    const [original, candidate] = await Promise.all([
      build({ absWorkingDir: ui, stdin: { resolveDir: path.join(ui, 'src'), contents:
        "export { buildEastAsiaModel } from './utils/eastAsiaSnapshot'; export { localZhufangModel, zhufangSnapshotLines } from './utils/zhufangArts';" },
        write: false, metafile: true, platform: 'node', format: 'cjs', bundle: true,
        loader: { '.js': 'jsx', '.css': 'empty', '.less': 'empty' }, logLevel: 'silent',
        plugins: [{ name: 'reference-opencc-distribution', setup(builder) {
          builder.onResolve({ filter: /^opencc-js\/dist\/umd\/(cn2t|t2cn)\.js$/ },
            ({ path: specifier }) => ({ path: path.join(ui, 'node_modules', specifier) }));
        } }] }).then(bundle => {
          const compiled = { exports: {} };
          new Function('module', 'exports', 'require', bundle.outputFiles[0].text)(compiled, compiled.exports, createRequire(path.join(ui, 'package.json')));
          info.sourceFiles = Object.fromEntries(Object.keys(bundle.metafile.inputs).filter(file => file !== '<stdin>').map(file => {
            const abs = path.resolve(ui, file);
            return [path.relative(source.checkout, abs).replaceAll('\\', '/'), sha256(readFileSync(abs))];
          }));
          return compiled.exports;
        }),
      target.bundle("export { buildEastAsiaModel } from './platform/eastasia/model'; export { localZhufangModel, zhufangSnapshotLines } from './platform/zhufang/model';"),
    ]);
    const rows = new Map(obligations.map(row => [row.id, row]));
    const outcomes = new Map();
    function compare(id, input, expected, actual, targets) {
      if (!expected || !actual) throw Error('Missing complete chart on ' + id);
      const normalized = [input, expected, actual].map(v => jsonValue(v));
      const [inputSha256, referenceSha256, candidateSha256] = normalized.map(v => sha256(canonical(v)));
      const equal = isDeepStrictEqual(normalized[1], normalized[2]);
      const evidence = { id, collector: 'page-models', inputSha256, referenceSha256, candidateSha256, equal, partial: false, producedResult: true };
      info.cases.push({ ...evidence, input, expected: normalized[1], actual: normalized[2], targets });
      for (const target of targets) {
        if (!rows.has(target)) continue;
        if (!outcomes.has(target)) outcomes.set(target, []);
        outcomes.get(target).push(evidence);
      }
    }
    const eastRoutes = ['tibetan', 'zurkhai', 'sanmei', 'ninestar', 'loshu', 'iching'].map(k => 'result:mingother/dongya/' + k);
    for (const [id, birth, settings] of eastern) {
      const args = [birth, chart, settings, instant];
      const expected = original.buildEastAsiaModel(...args);
      if (!expected?.iching?.rows?.length || !expected?.tibetan?.date || !expected?.sanmei) throw Error('Incomplete reference East Asia model');
      compare('eastasia/' + id, { birth, chart, settings, nowMs: instant }, expected, candidate.buildEastAsiaModel(...args), eastRoutes);
    }
    for (const [id, date, mayanCorrelation] of westernCalendars) {
      const birth = { ...base, date }, settings = { mayanCorrelation }, expected = original.localZhufangModel(birth, settings);
      if (!expected?.mayan || !expected?.dreamspell) throw Error('Incomplete reference Mayan/calendar model');
      compare('zhufang/' + id, { birth, settings }, expected, candidate.localZhufangModel(birth, settings),
        ['result:mingother/zhufang/mayan', 'result:mingother/zhufang/dreamspell']);
    }
    if (pageModelEvidence) {
      try {
        const plan = zhufangPagePlan();
        const observedCases = loadZhufangPageEvidence({ root, source, evidence: pageModelEvidence, runId, candidateSha256, plan });
        const projected = observedCases.map(({ step, reference, actual, expected, observed }) => {
          const { settings } = step;
          if (!isDeepStrictEqual(reference.model.local, original.localZhufangModel(plan.birth, settings)) ||
              !isDeepStrictEqual(actual.local, candidate.localZhufangModel(plan.birth, settings)) ||
              reference.snapshot !== original.zhufangSnapshotLines(reference.model.local, expected.remote, settings).join('\n') ||
              actual.snapshot !== candidate.zhufangSnapshotLines(actual.local, observed.remote, settings).join('\n')) {
            throw Error(`Zhufang saved snapshot or bound local result differs from its same-run model at ${step.id}`);
          }
          return { step, reference, actual, expected, observed, referenceParts: snapshotParts(reference.snapshot), actualParts: snapshotParts(actual.snapshot) };
        });
        function optionTargets(key, value) {
          return obligations.filter(row => row.dimension === 'reference-setting' && row.page === 'zhufang' && row.option === key &&
            (row.value === undefined || row.value === value)).map(row => row.id);
        }
        for (const { step, reference, actual, expected, observed, referenceParts, actualParts } of projected) {
          const id = `zhufang-page/${step.id}`;
          const input = { birth: plan.birth, settings: step.settings, change: step.change ?? null,
            upstreamRequest: expected.request, candidateRequest: observed.request };
          compare(id, input, { ...reference.model, snapshot: reference.snapshot },
            { local: actual.local, remote: observed.remote, snapshot: actual.snapshot }, ['runtime:zhufang/client']);
          compare(`${id}/human-design`, input, { result: expected.remote.humanDesign, snapshot: referenceParts[2] },
            { result: observed.remote.humanDesign, snapshot: actualParts[2] },
            ['result:mingother/zhufang/hd', ...optionTargets('hdTrueNode', step.settings.hdTrueNode)]);
          compare(`${id}/spirit-names`, input, { result: expected.remote.spiritNames, snapshot: referenceParts[3] },
            { result: observed.remote.spiritNames, snapshot: actualParts[3] },
            ['result:mingother/zhufang/spirit', ...optionTargets('spiritQuadrant', step.settings.spiritQuadrant)]);
          if (step.change?.label === '玛雅历关联常数') {
            compare(`${id}/calendar`, input, { result: reference.model.local, snapshot: referenceParts.slice(0, 2) },
              { result: actual.local, snapshot: actualParts.slice(0, 2) }, optionTargets('mayanCorrelation', step.settings.mayanCorrelation));
          }
        }
        info.zhufangPage = { path: pageModelEvidence, cases: observedCases.length };
      } catch (error) { info.zhufangPage = { path: pageModelEvidence, reason: error.message }; }
    }
    info.candidateFiles = target.sources;
    for (const [id, evidence] of outcomes) {
      const row = rows.get(id);
      if (row.status === 'blocked') continue;
      row.evidence = [...(row.evidence ?? []), ...evidence];
      row.status = row.evidence.every(sample => sample.equal) ? 'verified' : 'failed';
    }
  } catch (error) { info.reason = error.message; }
  return info;
}
