/** Execute the current StarQue pure-predictive source, original Moment,
 * astronomy-engine, and reference snapshot helpers against shared inputs.
 * Run: node scripts/ai-oracle/gen-pure-predictive-mount-oracle.mjs
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ref = path.resolve(repo, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const read = rel => readFileSync(path.join(ref, rel), 'utf8');
const hash = value => createHash('sha256').update(value).digest('hex');
function between(text, start, end) {
  const a = text.indexOf(start), b = text.indexOf(end, a + start.length);
  if (a < 0 || b < 0) throw Error(`Original source boundaries missing: ${start} / ${end}`);
  return text.slice(a, b);
}
const shared = read('utils/astroAiSnapshot.js');
const helpers = [
  `import * as AstroConst from ${JSON.stringify(path.join(ref, 'constants/AstroConst.js'))};`,
  `import { parseLocalDateTimeMs } from ${JSON.stringify(path.join(ref, 'utils/dateTimeParse.js'))};`,
  `import { polarMcOf, POLAR_MC_NOTE } from ${JSON.stringify(path.join(ref, 'utils/wholeSignRulers.js'))};`,
  between(shared, 'export function buildPredictiveBirthLines(', '\n// [方法说明]'),
  between(shared, 'export const PREDICTIVE_METHOD_NOTES =', '\nexport function buildMethodNoteLines('),
  between(shared, 'export function buildMethodNoteLines(', '\n}') + '\n}',
].join('\n');
const plugins = [{ name: 'original-snapshot-helpers', setup(api) {
  api.onResolve({ filter: /^\.\/astroAiSnapshot$|^reference-snapshot-helpers$/ }, args =>
    args.path === 'reference-snapshot-helpers' || args.importer.startsWith(path.join(ref, 'utils') + path.sep)
      ? { path: 'snapshot', namespace: 'ref' } : undefined);
  api.onLoad({ filter: /.*/, namespace: 'ref' }, () => ({ contents: helpers, resolveDir: ref, loader: 'js' }));
} }];
const persian = read('components/astro/AstroPersianDirected.js');
const entry = [
  `import { buildBalbillusSnapshotText } from ${JSON.stringify(path.join(ref, 'utils/balbillus.js'))};`,
  `import { buildTriplicityRulersSnapshotText } from ${JSON.stringify(path.join(ref, 'utils/triplicityRulers.js'))};`,
  `import { buildKeypointsSnapshotText } from ${JSON.stringify(path.join(ref, 'utils/keypoints120.js'))};`,
  `import { buildLunationPhaseSnapshotText } from ${JSON.stringify(path.join(ref, 'utils/lunationPhase.js'))};`,
  `import moment from 'moment';`,
  `import { momentOfCivilDateTimeStr, civilDateAfterDays } from ${JSON.stringify(path.join(ref, 'utils/civilMoment.js'))};`,
  `import * as AstroConst from ${JSON.stringify(path.join(ref, 'constants/AstroConst.js'))};`,
  `import * as AstroText from ${JSON.stringify(path.join(ref, 'constants/AstroText.js'))};`,
  `import * as astroAiSnapshot from 'reference-snapshot-helpers';`,
  `const birthHeaderLines = c => astroAiSnapshot.buildPredictiveBirthHeaderLines(c);`,
  `const currentMomentLines = (c,x) => astroAiSnapshot.buildCurrentMomentLines(c,x);`,
  `const methodNoteLines = k => astroAiSnapshot.buildMethodNoteLines(k);`,
  // natalParams is in the extracted component segment but the snapshot never
  // calls it. Its UI/network dependency is deliberately not part of the test.
  `const natalClassicalParams = () => ({});`,
  between(persian, 'const RATE = ', '\nclass AstroPersianDirected'),
  `export { buildBalbillusSnapshotText, buildTriplicityRulersSnapshotText, buildKeypointsSnapshotText, buildLunationPhaseSnapshotText };`,
].join('\n');
const specs = [
  ['balbillus', 'day-default', 'day', {}],
  ['balbillus', 'night-cycle-forward', 'night', { startPlanet: 'Moon', yearType: 'sidereal', mode: 'forward', subRule: 'cycle' }],
  ['balbillus', 'leap-fill', 'leap', { startPlanet: 'Mars', yearType: 'hellenistic', mode: 'nearest', subRule: 'fill' }],
  ['triplicityrulers', 'day-default', 'day', {}],
  ['triplicityrulers', 'night-water-variant', 'night', { system: 'PtolemaicWaterVariant', division: 'halves', lifespan: 96 }],
  ['triplicityrulers', 'day-ptolemaic', 'day', { system: 'Ptolemaic', division: 'halves', lifespan: 84 }],
  ['triplicityrulers', 'record-ptolemaic', 'day', {}, { triplicity: 'Ptolemaic' }],
  ['keypoints', 'soul', 'day', {}],
  ['keypoints', 'body', 'night', { mode: 'body' }],
  ['lunationphase', 'day', 'day', {}],
  ['lunationphase', 'leap-other-zone', 'leap', {}],
  ['persiandirected', 'default', 'day', {}],
  ['persiandirected', 'prophected-converse', 'night', { rateKey: 'prophected', direction: 'converse', maxYears: 50 }],
  ['persiandirected', 'naibod-direct', 'leap', { rateKey: 'naibod', direction: 'direct', maxYears: 120 }],
];
const names = { balbillus: 'buildBalbillusSnapshotText', triplicityrulers: 'buildTriplicityRulersSnapshotText',
  keypoints: 'buildKeypointsSnapshotText', lunationphase: 'buildLunationPhaseSnapshotText', persiandirected: 'buildPersianDirectedSnapshotText' };
const oldTz = process.env.TZ;
try {
  process.env.TZ = 'UTC';
  const bundled = await build({ stdin: { contents: entry, resolveDir: ref, sourcefile: 'pure-source.mjs' }, plugins,
    write: false, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
  const original = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].contents).toString('base64')}`);
  const natal = JSON.parse(readFileSync(path.join(repo, 'pc-contract/fixtures/complete-natal.json'), 'utf8')).result.primary.response.Result;
  const ids = new Set(['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Asc', 'MC', 'North Node', 'South Node']);
  const objects = natal.chart.objects.filter(x => ids.has(x.id)).map(({ id, lon, sign, signlon, house, ruleHouses }) => ({ id, lon, sign, signlon, house, ruleHouses }));
  const houses = natal.chart.houses.map(({ id, lon, sign, signlon }) => ({ id, lon, sign, signlon }));
  const definitions = {
    day: { date: '2000-01-01', time: '12:34:56', zone: '+08:00', isDiurnal: true },
    night: { date: '1987-09-04', time: '23:48:51', zone: '+05:30', isDiurnal: false },
    leap: { date: '2000-02-29', time: '12:22:02', zone: '+05:45', isDiurnal: true },
  };
  const frozenLocal = '2026-10-19 12:00:00';
  const RealDate = globalThis.Date;
  const fixed = RealDate.parse(frozenLocal.replace(' ', 'T') + 'Z');
  const cases = specs.map(([key, name, kind, opts, record = {}]) => {
    const spec = definitions[kind];
    const source = { id: `${key}-${name}`, params: { date: spec.date, time: spec.time, zone: spec.zone, latitude: 26 + 4 / 60, longitude: 119 + 19 / 60, ...record }, settings: { [key]: opts } };
    const chart = { params: { birth: `${spec.date} ${spec.time}`, ad: 1, lon: '119e19', lat: '26n04', zone: spec.zone, hsys: 1, zodiacal: 'Tropical', ...record },
      chart: { geo: natal.chart.geo, objects, houses, isDiurnal: spec.isDiurnal, zodiacal: 'Tropical', hsys: 'Alcabitus' } };
    globalThis.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [fixed])); } static now() { return fixed; } };
    let expected;
    try { expected = original[names[key]](chart, opts); } finally { globalThis.Date = RealDate; }
    if (!expected) throw Error(`Reference returned empty text for ${key}/${name}`);
    return { key, name, source, chart, opts, frozenLocal, expected, expectedSha256: hash(expected) };
  });
  const files = ['utils/balbillus.js', 'utils/triplicityRulers.js', 'utils/keypoints120.js', 'utils/lunationPhase.js',
    'components/astro/AstroPersianDirected.js', 'utils/astroAiSnapshot.js', 'utils/civilMoment.js',
    'utils/civilCalendar.js', 'utils/dateTimeParse.js', 'utils/timeLordYears.js', 'utils/wholeSignRulers.js',
    'constants/AstroConst.js', 'constants/AstroText.js', 'divination/data/hellenisticData.js'];
  const fixture = { meta: { generator: 'scripts/ai-oracle/gen-pure-predictive-mount-oracle.mjs', timezone: 'UTC',
    note: '原版各技法源码与真实 moment、astronomy-engine；共享正文助手从原版抽取；盘面是合成数据，参数及设置与挂载侧相同。',
    sourceSha256: Object.fromEntries(files.map(file => [file, hash(readFileSync(path.join(ref, file)))])),
    momentSha256: hash(readFileSync(path.join(ref, '../node_modules/moment/moment.js'))),
  }, cases };
  const out = path.join(repo, 'web/tests/fixtures/ai-pure-predictive-automatic-v3132-oracle.json');
  writeFileSync(out, JSON.stringify(fixture, null, 2) + '\n');
  console.log(`wrote ${cases.length} complete source goldens to ${path.relative(repo, out)}`);
} finally {
  if (oldTz === undefined) delete process.env.TZ; else process.env.TZ = oldTz;
}
