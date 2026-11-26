import { createReferenceClient, exactDifferences } from './lib/reference-client.mjs';
import { runHorary } from '../../web/src/platform/horary/horaryEngine.js';
import { HORARY_CATEGORIES } from '../../web/src/platform/horary/horaryCore.js';
import { HORARY_SCHOOL_ORDER, HORARY_PARAM_SPEC, horaryJudgeOpts } from '../../web/src/platform/horary/horarySchools.js';
import { mkdir, writeFile } from 'node:fs/promises';

const root = 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const build = await (await fetch('http://127.0.0.1:8004/build-info.json')).json();
if (build.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference build');
const ref = await createReferenceClient(root);
const base = { date: '2026/11/03', time: '21:23:45', zone: '+08:00', lat: '26n04', lon: '119e19', ad: 1, hsys: 2, zodiacal: 0, tradition: 1, predictive: 0, pdaspects: [0, 60, 90, 120, 180] };
const charts = [
  ['night', base],
  ['day', { ...base, time: '09:00:00' }],
  ['sidereal', { ...base, zodiacal: 1, siderealAyanamsa: 'lahiri' }],
];
const selections = [
  ...HORARY_SCHOOL_ORDER.map(school => ({ school, overrides: {} })),
  ...HORARY_PARAM_SPEC.filter(s => s.scope === 'horary').flatMap(s =>
    (s.type === 'switch' ? [false, true] : (s.options || []).map(o => o.value))
      .map(value => ({ school: 'classical', overrides: { [s.key]: value } }))),
];
// Compare calculated judgment and its evidence; raw chart facts are separately covered
// by the full-response audits, and sub-display-only backend tables are excluded here.
const select = x => ({ significators: x?.significators, radicality: x?.radicality, moon: x?.moon,
  perfection: x?.perfection, thirds: x?.thirds, conditions: x?.conditions, queries: x?.queries,
  timing: x?.timing, verdict: x?.verdict, describe: x?.describe, theft: x?.theft,
  almuten: x?.almuten, moonPromotion: x?.moonPromotion, moonPerfection: x?.moonPerfection,
  allAspects: x?.allAspects, moonStory: x?.moonStory, hourRuler: x?.hourRuler,
  fixedStars: x?.fixedStars, hourAgreement: x?.hourAgreement, lots: x?.lots, topic: x?.topic });
let count = 0;
const differences = [];
for (const [name, params] of charts) {
  const a = (await ref('/chart', params)).data?.Result;
  const response = await fetch(`${process.env.HOROSA_AUDIT_LOCAL || 'http://127.0.0.1:8090'}/api/v1/pc/operations`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ version: 1, operation: 'astro.chart', params }), signal: AbortSignal.timeout(120000),
  });
  const b = (await response.json()).response?.Result;
  if (!a?.chart?.objects || !b?.chart?.objects) throw Error(`${name}: missing chart`);
  for (const category of HORARY_CATEGORIES) for (const choice of selections) {
    const opts = horaryJudgeOpts(choice.school, choice.overrides, {});
    const expected = runHorary(a, category.value, opts), actual = runHorary(b, category.value, opts);
    const diff = exactDifferences(select(expected), select(actual), 4);
    count++;
    if (diff.count) differences.push({ chart: name, category: category.value, ...choice, ...diff });
  }
  console.log(name, 'completed', count, 'combinations, differences', differences.length);
}
const output = new URL('../../.artifacts/aux-horary-choices-v313/', import.meta.url);
await mkdir(output, { recursive: true });
await writeFile(new URL('report.json', output), JSON.stringify({ referenceCommit: build.commit,
  categoryCount: HORARY_CATEGORIES.length, selectionCount: selections.length, count, differences }, null, 2));
if (differences.length) { console.log(JSON.stringify(differences.slice(0, 8))); process.exitCode = 1; }
