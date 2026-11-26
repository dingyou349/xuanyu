/** Generate mount fixtures from the installed reference Bazi and Canping engines. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const requireWeb = createRequire(path.join(root, 'web/package.json'));
const { build } = requireWeb('esbuild');
const source = process.env.HOROSA_ORIGINAL_SRC || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const utils = path.join(source, 'utils');
const out = await build({ stdin: { resolveDir: utils, loader: 'js', contents: `
  export { buildLocalBaziResult } from './baziLunarLocal.js';
  export { calculate, liunianSeries, buildSnapshotText } from './canpingLocal.js';
  export { ganzhiYearBase } from './ganzhiYearBase.js';
  export * as heluo from './heluoLocal.js';
` }, bundle: true, platform: 'node', format: 'esm', write: false,
  nodePaths: [path.join(root, 'web/node_modules')], logLevel: 'silent' });
const ref = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].contents).toString('base64')}`);
const cases = [
  { params: { date: '1985-06-20', time: '09:30:00', zone: '+08:00', lon: 120, lat: 30, gender: 1, timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1, phaseType: 0 }, opts: {} },
  { params: { date: '2026-01-15', time: '23:30:00', zone: '+08:00', lon: 116.4, lat: 39.9, gender: 0, timeAlg: 1, after23NewDay: 0, lateZiHourUseNextDay: 0, phaseType: 0 }, opts: { method: 'gu', dayunRule: 'mingGongOne' } },
  { params: { date: '1990-03-15', time: '10:00:00', zone: '+08:00', lon: 120, lat: 30, gender: 1, timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1, phaseType: 0 }, opts: { method: 'ming', dayunRule: 'baziStyle' } },
];
for (const item of cases) {
  const bazi = ref.buildLocalBaziResult(item.params).bazi;
  const gz = p => p?.ganzi || p?.ganZhi || '';
  const fc = bazi.fourColumns;
  const yearGz = gz(fc.year), monthBranch = gz(fc.month)[1], dayBranch = gz(fc.day)[1], hourBranch = gz(fc.time)[1];
  const lunar = bazi.lunar || bazi.nongli || {};
  const dayunRule = item.opts.dayunRule || 'mingGongQiyun';
  const baziYun = dayunRule === 'baziStyle' && Array.isArray(bazi.direction) ? bazi.direction.map(d => {
    const ganzi = d.mainDirect?.ganzi || d.mainDirect?.ganZhi || '';
    return { branch: ganzi[1] || '', ganzi, ageStart: d.age, ageEnd: d.age + 9, startYear: d.startYear, endYear: d.endYear };
  }).filter(d => d.branch) : null;
  const inputs = { yearGz, monthBranch, dayBranch, hourBranch, gender: bazi.gender === 'Female' ? '女' : '男',
    method: item.opts.method === 'gu' ? 'gu' : 'ming', qiyunAge: 1, lunarMonth: Number(lunar.monthNum || lunar.month) || 0,
    lunarDay: Number(lunar.dayNum || lunar.day) || 0, dayunRule, baziYun: baziYun?.length ? baziYun : null };
  const result = ref.calculate(inputs);
  const rows = ref.liunianSeries({ ...inputs, birthYear: ref.ganzhiYearBase(Number(item.params.date.slice(0, 4)), yearGz), startAge: 1, endAge: 120 }).rows;
  item.expected = ref.buildSnapshotText(result, { liunianRows: rows });
}
const hash = name => createHash('sha256').update(readFileSync(path.join(utils, name))).digest('hex');
const target = path.join(root, 'web/tests/fixtures/ai-canping-mount-v313-oracle.json');
writeFileSync(target, JSON.stringify({ sources: { baziLunarLocal: hash('baziLunarLocal.js'), canpingLocal: hash('canpingLocal.js'), chartParams: hash('aiAnalysisContext/chartParams.js') }, cases }, null, 2) + '\n');
console.log(`Wrote ${cases.length} reference cases to ${target}`);

const heluoCases = cases.map((item, index) => ({ params: item.params,
  opts: index === 1 ? { quHuaGong: 'siFangBoOnly' } : index === 2 ? { ziShuMode: 'single', jiGongMode: 'legacy' } : {} }));
for (const item of heluoCases) {
  const bazi = ref.buildLocalBaziResult(item.params).bazi;
  const gz = p => p?.ganzi || p?.ganZhi || '';
  const fc = bazi.fourColumns;
  const fourPillars = { year: gz(fc.year), month: gz(fc.month), day: gz(fc.day), hour: gz(fc.time) };
  const monthZhi = fourPillars.month[1];
  const birthYear = ref.ganzhiYearBase(Number(item.params.date.slice(0, 4)), fourPillars.year);
  const o = item.opts;
  const opts = { ziShuMode: o.ziShuMode || 'pair', jiGongMode: o.jiGongMode || 'manualSanYuan',
    zhiZunEnabled: !(o.zhiZunEnabled === 0 || o.zhiZunEnabled === false || o.zhiZunEnabled === '0'),
    pureGanKunVariant: o.pureGanKunVariant || 'current', liunianStep2: o.liunianStep2 || 'ying',
    liuYueMode: o.liuYueMode || 'ying', huangdiOffset: parseInt(o.huangdiOffset, 10) || 2697 };
  const chart = ref.heluo.calculate({ fourPillars, gender: bazi.gender === 'Female' ? '女' : '男',
    hourZhi: fourPillars.hour[1], birthYear, monthZhi, opts });
  const dy = ref.heluo.daYun(chart.xian, chart.hou, birthYear);
  const st = ref.heluo.heluoSolarTermOfDate(item.params.date, item.params.zone, o.quHuaGong || 'tuWangKunGen');
  const jg = ref.heluo.judge(chart, fourPillars, monthZhi, st);
  const detail = { fourPillars, monthZhi, st, nayin: fc.year.naying || fc.year.nayin || '', birthYear };
  item.expected = ref.heluo.buildSnapshotText(chart, jg, dy, { monthZhi, opts, detail });
}
const heluoTarget = path.join(root, 'web/tests/fixtures/ai-heluo-mount-v313-oracle.json');
writeFileSync(heluoTarget, JSON.stringify({ sources: { baziLunarLocal: hash('baziLunarLocal.js'), heluoLocal: hash('heluoLocal.js'), chartParams: hash('aiAnalysisContext/chartParams.js') }, cases: heluoCases }, null, 2) + '\n');
console.log(`Wrote ${heluoCases.length} reference cases to ${heluoTarget}`);
