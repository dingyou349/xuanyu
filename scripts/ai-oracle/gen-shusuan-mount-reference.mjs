/** Capture synthetic mount snapshots by executing the installed reference wrappers. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.TZ = 'Asia/Shanghai';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const requireWeb = createRequire(path.join(root, 'web/package.json'));
const { build } = requireWeb('esbuild');
const source = process.env.HOROSA_ORIGINAL_SRC || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const utils = path.join(source, 'utils');
const wrapperSource = readFileSync(path.join(utils, 'aiAnalysisContext/chartParams.js'), 'utf8');
const pageSource = readFileSync(path.join(source, 'components/shusuan/CanPingMain.js'), 'utf8').replace(/\r\n/g, '\n');
function sourceBetween(start, end) {
  const from = wrapperSource.indexOf(start);
  const to = wrapperSource.indexOf(end, from);
  if (from < 0 || to < 0) throw Error(`Reference wrapper boundaries not found: ${start}`);
  return wrapperSource.slice(from, to);
}
// Pre-normalized record parameters stand in for buildChartBaziParams. The
// reference helper and snapshot wrappers below are otherwise copied verbatim
// at generation time, not reimplemented by the test or production code.
const entry = `
  import { buildLocalBaziResult as originalBazi } from './baziLunarLocal';
  import { parseYearFromDateStr } from './dateStrSafe';
  import { ganzhiYearBase } from './ganzhiYearBase';
  import { calculate as canpingCalculate, buildSnapshotText as buildCanpingSnapshotText,
    liunianSeries as canpingLiunianSeries } from './canpingLocal';
  const liunianSeries = canpingLiunianSeries;
  import { lunarByDayBoundary } from './dayBoundary';
  import { calculate as heluoCalc, daYun as heluoDaYun, judge as heluoJudge,
    buildSnapshotText as buildHeluoSnapshotText, heluoSolarTermOfDate } from './heluoLocal';
  const buildChartBaziParams = record => Object.fromEntries(
    ['date','time','zone','lon','lat','gender','timeAlg','after23NewDay','lateZiHourUseNextDay','phaseType']
      .map(key => [key, record[key]]));
  const baziCache = new Map();
  function buildLocalBaziResult(params) {
    const key = JSON.stringify(params);
    if (!baziCache.has(key)) baziCache.set(key, originalBazi(params));
    return baziCache.get(key);
  }
  ${sourceBetween('function buildChartShusuanBazi(record){', '// AI 挂载抽屉渲染')}
  ${sourceBetween('export async function buildCanpingSnapshotForRecord(record, opts){', '// 河洛真实节气化工')}
  ${sourceBetween('export function heluoSolarTermForDate(dateStr, quHuaGong, zone){', '// 一掌经（其他/命）')}
  export function referenceCanpingPage(params, opts) {
    const bazi = buildLocalBaziResult(buildChartBaziParams(params)).bazi;
    const dateStr = params.date;
    const method = opts.method || 'ming';
    const cache = value => value;
    const pageModel = function() {
      ${(() => {
        const from = pageSource.indexOf('const fc = (bazi && bazi.fourColumns) || {};');
        const to = pageSource.indexOf('\n\t}\n\n\tsaveSnap()', from);
        if (from < 0 || to < 0) throw Error('Reference CanPingMain.getModel boundaries not found');
        return pageSource.slice(from, to);
      })()}
    }.call({ props: { opts } });
    if (!pageModel?.series?.rows?.length) throw Error('Reference page calculation did not produce its annual series');
    return buildCanpingSnapshotText(pageModel.r, { liunianRows: pageModel.series.rows });
  }
`;
const bundle = await build({ stdin: { contents: entry, resolveDir: utils, loader: 'js', sourcefile: 'reference-shusuan.js' },
  bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'silent',
  nodePaths: [path.join(root, 'web/node_modules')] });
const ref = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);
const base = { date: '1985-06-20', time: '09:30:00', zone: '+08:00', lon: 120, lat: 30,
  gender: 1, timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1, phaseType: 0 };
const canping = [];
for (const method of ['ming', 'gu']) {
  for (const dayunRule of ['mingGongQiyun', 'mingGongOne', 'baziStyle']) {
    canping.push({ id: `${method}-${dayunRule}`, params: base, opts: { method, dayunRule } });
  }
}
canping.push(
  { id: 'latezi-before-lichun-next-day', params: { ...base, date: '2026-01-15', time: '23:30:00', gender: 0 }, opts: { method: 'gu', dayunRule: 'mingGongQiyun' } },
  { id: 'latezi-before-lichun-today', params: { ...base, date: '2026-01-15', time: '23:30:00', gender: 0, after23NewDay: 0, lateZiHourUseNextDay: 0 }, opts: { method: 'gu', dayunRule: 'mingGongQiyun' } },
  { id: 'lunar-month-boundary', params: { ...base, date: '2024-02-09', time: '23:30:00', gender: 0 }, opts: { method: 'ming', dayunRule: 'mingGongQiyun' } },
  { id: 'leap-day-foreign-zone', params: { ...base, date: '2000-02-29', time: '00:10:00', zone: '+09:00', lon: 135, gender: 0, timeAlg: 0 }, opts: { method: 'gu', dayunRule: 'baziStyle' } },
);
for (const item of canping) {
  item.expected = await ref.buildCanpingSnapshotForRecord(item.params, item.opts);
  if (!item.expected) throw Error(`Empty reference Canping snapshot: ${item.id}`);
  if (['latezi-before-lichun-next-day', 'latezi-before-lichun-today', 'lunar-month-boundary'].includes(item.id)) {
    item.pageExpected = ref.referenceCanpingPage(item.params, item.opts);
    if (!item.pageExpected) throw Error(`Empty reference Canping page snapshot: ${item.id}`);
    console.log(`${item.id} reference page ${item.pageExpected === item.expected ? 'matches' : 'differs from'} reference mount`);
  }
}

const heluo = [
  { id: 'default', params: base, opts: {} },
  { id: 'calendar-before-lichun', params: { ...base, date: '2026-01-15', time: '23:30:00', gender: 0, after23NewDay: 0, lateZiHourUseNextDay: 0 }, opts: {} },
  { id: 'leap-day-foreign-zone', params: { ...base, date: '2000-02-29', time: '00:10:00', zone: '+09:00', lon: 135, gender: 0, timeAlg: 0 }, opts: {} },
];
const variants = [
  ['quHuaGong', 'siFangBoOnly'], ['ziShuMode', 'single'], ['jiGongMode', 'legacy'],
  ['pureGanKunVariant', 'alt'], ['zhiZunEnabled', false], ['liunianStep2', 'sequential'], ['huangdiOffset', 2698],
];
// Select an independently demonstrative case for every option: if the option
// is dropped by the mount, the complete reference text must differ.
for (const [key, value] of variants) {
  let picked = null;
  for (let i = 0; i < 320 && !picked; i++) {
    // 1984–2043 is 下元, where the two five-centre rules can differ.
    const date = new Date(Date.UTC(1985, 0, 1 + i * 37)).toISOString().slice(0, 10);
    const hour = String((i % 12) * 2).padStart(2, '0');
    const params = { ...base, date, gender: Math.floor(i / 12) % 2, time: `${hour}:30:00` };
    const opts = { [key]: value };
    const record = { ...params, ...opts };
    const a = await ref.buildHeluoSnapshotForRecord(params, {});
    const b = await ref.buildHeluoSnapshotForRecord(record, { quHuaGong: opts.quHuaGong });
    if (a && b && a !== b) picked = { id: `${key}-${value}`, params, opts, expected: b };
  }
  if (!picked) throw Error(`No discriminating reference case for ${key}=${value}`);
  heluo.push(picked);
  console.log(`Found ${key}=${value} on ${picked.params.date}`);
}
for (const item of heluo) {
  if (!item.expected) item.expected = await ref.buildHeluoSnapshotForRecord({ ...item.params, ...item.opts }, { quHuaGong: item.opts.quHuaGong });
  if (!item.expected) throw Error(`Empty reference Heluo snapshot: ${item.id}`);
}
const sourceFiles = ['aiAnalysisContext/chartParams.js', 'baziLunarLocal.js', 'dateStrSafe.js', 'ganzhiYearBase.js', 'canpingLocal.js', 'heluoLocal.js'];
const sha256 = Object.fromEntries(sourceFiles.map(name => [name, createHash('sha256').update(readFileSync(path.join(utils, name))).digest('hex')]));
sha256['components/shusuan/CanPingMain.js'] = createHash('sha256').update(readFileSync(path.join(source, 'components/shusuan/CanPingMain.js'))).digest('hex');
const target = path.join(root, 'web/tests/fixtures/ai-shusuan-mount-reference-expanded.json');
writeFileSync(target, JSON.stringify({ generation: 'node scripts/ai-oracle/gen-shusuan-mount-reference.mjs',
  source: 'Installed reference Shusuan mount wrappers and engines; pre-normalized explicit birth parameters', sha256, canping, heluo }, null, 2) + '\n');
console.log(`Captured ${canping.length} Canping and ${heluo.length} Heluo reference snapshots: ${target}`);
for (const item of heluo) console.log(`${item.id}: ${item.params.date} ${item.params.gender ? '男' : '女'}`);
