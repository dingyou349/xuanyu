/**
 * Build independent Firdaria mount goldens from the current StarQue source.
 * Input rows are the existing Python Firdaria oracle; the natal positions are
 * synthetic and shared by both implementations. No mobile formatter is used.
 * Run: node scripts/ai-oracle/gen-firdaria-mount-oracle.mjs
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

const direct = read('components/direction/AstroDirectMain.js');
const astro = read('utils/astroAiSnapshot.js');
const sourceFiles = [
  'components/direction/AstroDirectMain.js', 'utils/astroAiSnapshot.js',
  'utils/dateTimeParse.js', 'utils/planetHouseInfo.js', 'utils/firdariaInterp.js',
  'constants/AstroConst.js', 'constants/AstroText.js',
];
const entry = [
  `import * as AstroConst from ${JSON.stringify(path.join(ref, 'constants/AstroConst.js'))};`,
  `import * as AstroText from ${JSON.stringify(path.join(ref, 'constants/AstroText.js'))};`,
  `import { appendPlanetHouseInfoById } from ${JSON.stringify(path.join(ref, 'utils/planetHouseInfo.js'))};`,
  `import { getFirdariaInterp } from ${JSON.stringify(path.join(ref, 'utils/firdariaInterp.js'))};`,
  `import { parseLocalDateTimeMs } from ${JSON.stringify(path.join(ref, 'utils/dateTimeParse.js'))};`,
  between(direct, 'const safeHelperLines =', '\n'),
  between(direct, 'const AI_EXPORT_PLANET_INFO =', '\nconst CORE_PD_SUPPORTED_BASE_IDS'),
  between(direct, 'function msg(id){', '\nfunction degreeText('),
  between(direct, 'function appendBirthAndChartInfo(', '\nfunction buildPrimaryDirectSnapshotText('),
  between(direct, 'function buildFirdariaSnapshotText(', '\nfunction normalizePdYears('),
  between(astro, 'function birthInstantMsInZone(', '\n// [方法说明]'),
  between(astro, 'export const PREDICTIVE_METHOD_NOTES =', '\nexport function buildMethodNoteLines('),
  between(astro, 'export function buildMethodNoteLines(', '\n}',) + '\n}',
  'export { buildFirdariaSnapshotText };',
].join('\n');

const originalTZ = process.env.TZ;
try {
  process.env.TZ = 'UTC';
  const bundled = await build({ stdin: { contents: entry, resolveDir: ref, sourcefile: 'firdaria-source.mjs' }, write: false, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
  const original = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].contents).toString('base64')}`);
  const periods = JSON.parse(readFileSync(path.join(repo, 'rust/horosa-western/test-data/western-time-lords-source-oracle.json'), 'utf8'));
  const natal = JSON.parse(readFileSync(path.join(repo, 'pc-contract/fixtures/complete-natal.json'), 'utf8')).result.primary.response.Result;
  const ids = new Set(['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Asc', 'MC', 'North Node', 'South Node']);
  const objects = natal.chart.objects.filter(x => ids.has(x.id)).map(({ id, lon, house, ruleHouses }) => ({ id, lon, house, ruleHouses }));
  const houses = natal.chart.houses.map(({ id, lon }) => ({ id, lon }));
  const clocks = [
    '2026-05-22T23:59:00Z', '2026-05-23T00:01:00Z',
    '2000-01-01T00:00:00Z', '1999-12-31T23:57:00Z',
    '2026-04-01T12:00:00Z', '2026-04-01T12:01:00Z',
    '2004-06-12T00:00:00Z', '2004-06-11T23:59:00Z',
  ];
  const RealDate = globalThis.Date;
  const cases = periods.cases.filter(x => x.method === 'firdaria').map((row, index) => {
    const m = /^([+-])(\d\d):(\d\d)$/.exec(row.params.zone);
    const offsetMinutes = (Number(m[2]) * 60 + Number(m[3])) * (m[1] === '-' ? -1 : 1);
    const localMs = Math.round(((row.params.jd - 2440587.5) * 86400000 + offsetMinutes * 60000) / 1000) * 1000;
    const birth = new RealDate(localMs).toISOString().slice(0, 19).replace('T', ' ');
    const [date, time] = birth.split(' ');
    const source = { id: row.id, params: { date, time, zone: row.params.zone, latitude: 26 + 4 / 60, longitude: 119 + 19 / 60 } };
    const chart = {
      params: { birth, ad: 1, lat: '26n04', lon: '119e19', hsys: 1, zone: row.params.zone, zodiacal: 'Tropical' },
      chart: { geo: natal.chart.geo, objects, houses, zodiacal: 'Tropical', hsys: 'Alcabitus', isDiurnal: row.params.diurnal },
      predictives: { firdaria: row.expected },
    };
    const now = RealDate.parse(clocks[index]);
    globalThis.Date = class extends RealDate {
      constructor(...args) { super(...(args.length ? args : [now])); }
      static now() { return now; }
    };
    let expected;
    try { expected = original.buildFirdariaSnapshotText(chart); } finally { globalThis.Date = RealDate; }
    return { id: row.id, source, chart, frozenNow: clocks[index], expected, expectedSha256: hash(expected) };
  });
  const fixture = {
    meta: {
      generator: 'scripts/ai-oracle/gen-firdaria-mount-oracle.mjs', timezone: 'UTC',
      note: '原版 JS 快照 builder 和全部直接依赖来自星阙源码；法达时期来自原版 Python 金标；其他命盘位置为合成数据。',
      reference: 'Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src',
      sourceSha256: Object.fromEntries(sourceFiles.map(file => [file, hash(readFileSync(path.join(ref, file)))])),
      timingOracleSha256: hash(readFileSync(path.join(repo, 'rust/horosa-western/test-data/western-time-lords-source-oracle.json'))),
    }, cases,
  };
  const out = path.join(repo, 'web/tests/fixtures/ai-firdaria-mount-v3132-oracle.json');
  writeFileSync(out, JSON.stringify(fixture, null, 2) + '\n');
  console.log(`wrote ${cases.length} complete Firdaria source goldens to ${path.relative(repo, out)}`);
} finally {
  if (originalTZ === undefined) delete process.env.TZ; else process.env.TZ = originalTZ;
}
