/** Generate independent complete snapshots from StarQue's real planetaryAges.js,
 * civilMoment.js, installed moment package, constants, and source helpers.
 * Run: node scripts/ai-oracle/gen-planetary-ages-mount-oracle.mjs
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
const source = read('utils/astroAiSnapshot.js');
const helperSource = [
  `import * as AstroConst from ${JSON.stringify(path.join(ref, 'constants/AstroConst.js'))};`,
  `import { parseLocalDateTimeMs } from ${JSON.stringify(path.join(ref, 'utils/dateTimeParse.js'))};`,
  `import { polarMcOf, POLAR_MC_NOTE } from ${JSON.stringify(path.join(ref, 'utils/wholeSignRulers.js'))};`,
  between(source, 'export function buildPredictiveBirthLines(', '\n// [方法说明]'),
  between(source, 'export const PREDICTIVE_METHOD_NOTES =', '\nexport function buildMethodNoteLines('),
  between(source, 'export function buildMethodNoteLines(', '\n}') + '\n}',
].join('\n');
const helperPlugin = {
  name: 'original-astro-helpers',
  setup(api) {
    api.onResolve({ filter: /^\.\/astroAiSnapshot$/ }, args =>
      args.importer === path.join(ref, 'utils/planetaryAges.js') ? { path: 'astro-source-helpers', namespace: 'reference' } : undefined);
    api.onLoad({ filter: /.*/, namespace: 'reference' }, () => ({ contents: helperSource, resolveDir: ref, loader: 'js' }));
  },
};
const originalTZ = process.env.TZ;
try {
  process.env.TZ = 'UTC';
  const bundled = await build({ entryPoints: [path.join(ref, 'utils/planetaryAges.js')], plugins: [helperPlugin],
    write: false, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
  const original = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].contents).toString('base64')}`);
  const natal = JSON.parse(readFileSync(path.join(repo, 'pc-contract/fixtures/complete-natal.json'), 'utf8')).result.primary.response.Result;
  const objects = natal.chart.objects.filter(x => ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].includes(x.id))
    .map(({ id, lon, sign, signlon }) => ({ id, lon, sign, signlon }));
  const definitions = [
    ['before-four', '2000-06-15', '2004-06-15 11:59:00'],
    ['at-four', '2000-06-15', '2004-06-15 12:00:00'],
    ['before-fourteen', '2000-06-15', '2014-06-15 11:59:00'],
    ['at-fourteen', '2000-06-15', '2014-06-15 12:00:00'],
    ['at-twenty-two', '2000-06-15', '2022-06-15 12:00:00'],
    ['at-forty-one', '1985-06-15', '2026-06-15 12:00:00'],
    ['at-fifty-six', '1970-06-15', '2026-06-15 12:00:00'],
    ['at-sixty-eight', '1958-06-15', '2026-06-15 12:00:00'],
    ['leap-eve', '2000-02-29', '2004-02-28 12:00:00'],
    ['leap-birthday', '2000-02-29', '2004-02-29 12:00:00'],
    ['leap-common-year', '2000-02-29', '2022-02-28 12:00:00'],
    ['chart-zone-differs-from-host', '1985-06-15', '2026-06-15 12:00:00', '-05:00'],
  ];
  const RealDate = globalThis.Date;
  const cases = definitions.map(([id, date, frozenLocal, zone = '+08:00']) => {
    const time = '12:00:00';
    const birth = `${date} ${time}`;
    const source = { id, params: { date, time, zone, latitude: 26 + 4 / 60, longitude: 119 + 19 / 60 } };
    const chart = { chart: { objects, isDiurnal: true, zodiacal: 'Tropical', hsys: 'Alcabitus' },
      params: { birth, ad: 1, lon: '119e19', lat: '26n04', zone, hsys: 1, zodiacal: 'Tropical' } };
    const now = RealDate.parse(frozenLocal.replace(' ', 'T') + 'Z');
    globalThis.Date = class extends RealDate {
      constructor(...args) { super(...(args.length ? args : [now])); }
      static now() { return now; }
    };
    let expected;
    try { expected = original.buildPlanetaryAgesSnapshotText(chart); } finally { globalThis.Date = RealDate; }
    return { id, source, chart, frozenLocal, expected, expectedSha256: hash(expected) };
  });
  const files = ['utils/planetaryAges.js', 'utils/civilMoment.js', 'utils/civilCalendar.js', 'utils/dateTimeParse.js',
    'utils/astroAiSnapshot.js', 'utils/wholeSignRulers.js', 'constants/AstroConst.js', 'constants/AstroText.js',
    'divination/data/hellenisticData.js'];
  const fixture = { meta: { generator: 'scripts/ai-oracle/gen-planetary-ages-mount-oracle.mjs', timezone: 'UTC',
    note: '直接执行星阙当前 planetaryAges、civilMoment 和原版 moment；仅抽取星阙共享快照助手以避开无关 UI。命盘位置为合成数据。',
    reference: 'Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src',
    sourceSha256: Object.fromEntries(files.map(file => [file, hash(readFileSync(path.join(ref, file)))])),
    momentSha256: hash(readFileSync(path.join(ref, '../node_modules/moment/moment.js'))),
  }, cases };
  const out = path.join(repo, 'web/tests/fixtures/ai-planetary-ages-automatic-v3132-oracle.json');
  writeFileSync(out, JSON.stringify(fixture, null, 2) + '\n');
  console.log(`wrote ${cases.length} complete source goldens to ${path.relative(repo, out)}`);
} finally {
  if (originalTZ === undefined) delete process.env.TZ; else process.env.TZ = originalTZ;
}
