// Synthetic cases rendered by the installed Starque Bazi engine and formatter.
// The tested production engine and formatter are never used to create this oracle.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const requireWeb = createRequire(path.join(root, 'web/package.json'));
const { build } = requireWeb('esbuild');
const src = process.env.HOROSA_ORIGINAL_SRC || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const read = file => readFileSync(path.join(src, file), 'utf8');
const main = read('components/cntradition/BaZi.js');
const begin = main.indexOf('function gzText(');
const end = main.indexOf('// 供 AI 分析无头复算');
if (begin < 0 || end <= begin) throw Error('Reference Bazi formatter boundaries missing');
const entry = [
  `import { buildTimeBasisLine } from ${JSON.stringify(path.join(src, 'utils/timeBasisLine'))};`,
  `import { baziAgeText, baziAgeValue } from ${JSON.stringify(path.join(src, 'components/cntradition/baziAgeText'))};`,
  `import { addDisplayYears, parseDateParts } from ${JSON.stringify(path.join(src, 'utils/dateStrSafe'))};`,
  `import { filterShenShaByGroups } from ${JSON.stringify(path.join(src, 'utils/baziShenShaLocal'))};`,
  `import { leapPrefix } from ${JSON.stringify(path.join(src, 'utils/lunarText'))};`,
  `import { buildLocalBaziResult, buildFlowDays, buildFlowHours, buildFlowMonthsByYear, getSelfZuo, isSouthLatitude } from ${JSON.stringify(path.join(src, 'utils/baziLunarLocal'))};`,
  `import { Solar } from 'lunar-javascript';`,
  main.slice(begin, end),
  'export { buildLocalBaziResult, buildBaziSnapshotText };',
].join('\n');
const out = await build({ stdin: { contents: entry, resolveDir: src, sourcefile: 'bazi-reference.js' },
  bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'silent',
  nodePaths: [path.join(root, 'web/node_modules')] });
const ref = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].contents).toString('base64')}`);
const base = { date: '1990-05-18', time: '10:00:00', zone: '+08:00', lat: 31.63, lon: 118.45,
  gpsLat: 31.63, gpsLon: 118.45, gender: 1, timeAlg: 1, phaseType: 0, godKeyPos: '年',
  after23NewDay: 1, lateZiHourUseNextDay: 1, adjustJieqi: 0 };
const cases = [
  { id: 'default', params: base },
  { id: 'fuyi', params: { ...base, school: 'fuyi' } },
  { id: 'mangpai-real-age', params: { ...base, school: 'mangpai', ageStyle: 'real', minggongMethod: 'shufa', dayunPrecision: 'integer' } },
  { id: 'late-today', params: { ...base, date: '2026-01-15', time: '23:30:00', gender: 0,
    after23NewDay: 0, lateZiHourUseNextDay: 0 } },
  { id: 'period', params: { ...base, period: { liunian: [2020, 2021], liuyue: [1, 6, 12], liuri: [1, 15], liushi: [0, 6] } } },
  { id: 'birth-month', params: { ...base, period: { liunian: [1990], liuyue: [1, 4, 5, 12], liuri: [], liushi: [] } } },
  { id: 'south', params: { ...base, lat: -31.63, gpsLat: -31.63, southMonth: 'chong', fenyeVersion: 'fajue', cangVersion: 'fenye' } },
];
for (const item of cases) {
  try {
    const result = ref.buildLocalBaziResult(item.params);
    item.expected = ref.buildBaziSnapshotText(item.params, result).trim();
    if (!item.expected || /undefined|NaN/.test(item.expected)) throw Error('invalid reference snapshot');
  } catch (error) {
    throw Error(`${item.id}: ${error.message}`);
  }
}
const hash = name => createHash('sha256').update(read(name)).digest('hex');
const target = path.join(root, 'web/tests/fixtures/ai-bazi-mount-v313-oracle.json');
writeFileSync(target, JSON.stringify({ source: 'Installed Starque Bazi local engine and BaZi.js formatter; synthetic cases',
  generation: 'node scripts/ai-oracle/gen-bazi-mount-v313.mjs',
  sourceSha256: { formatter: hash('components/cntradition/BaZi.js'), baziLocal: hash('utils/baziLunarLocal.js'),
    chartParams: hash('utils/aiAnalysisContext/chartParams.js') }, cases }, null, 2) + '\n');
console.log(`Captured ${cases.length} reference Bazi snapshots in ${target}`);
