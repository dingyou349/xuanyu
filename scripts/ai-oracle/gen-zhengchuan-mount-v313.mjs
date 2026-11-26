/** Generate reference AI mount text from the installed Zhengchuan implementation. */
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
  export * as tieban from './zhengchuanTiebanLocal.js';
  export * as shaozi from './zhengchuanShaoziLocal.js';
  export * as dading from './zhengchuanDadingLocal.js';
  export * as liuqin from './zhengchuanLiuqinLocal.js';
  export * as xinyi from './zhengchuanXinyiLocal.js';
  export { buildZhengChuanSnapshotText } from './zhengchuanSnapshot.js';
` }, bundle: true, platform: 'node', format: 'cjs', write: false,
  nodePaths: [path.join(root, 'web/node_modules')], logLevel: 'silent',
  plugins: [{ name: 'reference-opencc', setup(build) {
    build.onResolve({ filter: /^opencc-js\/dist\/umd\/(cn2t|t2cn)\.js$/ }, args => ({
      path: path.join(source, '../node_modules', args.path),
    }));
  } }] });
const bundled = { exports: {} };
new Function('module', 'exports', 'require', Buffer.from(out.outputFiles[0].contents).toString('utf8'))
  (bundled, bundled.exports, requireWeb);
const ref = bundled.exports;
const chartParams = readFileSync(path.join(utils, 'aiAnalysisContext/chartParams.js'), 'utf8');
const body = chartParams.match(/export async function buildZhengChuanSnapshotForRecord\(record, opts\)\{[\s\S]*?\n\}\r?\n\r?\n\/\/ opts\.method/);
if (!body) throw Error('Could not locate the installed reference wrapper');
const wrapper = body[0].replace(/^export /, '').replace(/\r?\n\r?\n\/\/ opts\.method$/, '');
const mods = { calcTieban: ref.tieban.calcTieban, loadTiebanVerses: ref.tieban.loadTiebanVerses,
  calcShaozi: ref.shaozi.calcShaozi, loadShaoziVerses: ref.shaozi.loadShaoziVerses,
  ...ref.dading, calcLiuqin: ref.liuqin.calcLiuqin, calcXinyi: ref.xinyi.calcXinyi,
  buildText: ref.buildZhengChuanSnapshotText };
const baziForRecord = record => {
  const bazi = ref.buildLocalBaziResult(record).bazi, fc = bazi.fourColumns;
  const gz = p => p?.ganzi || p?.ganZhi || '';
  const fourPillars = { year: gz(fc.year), month: gz(fc.month), day: gz(fc.day), hour: gz(fc.time) };
  const lunar = bazi.lunar || bazi.nongli || {};
  return { fourPillars, gender: bazi.gender === 'Female' ? '女' : '男',
    lunarMonth: Number(lunar.monthNum || lunar.month) || 0, lunarDay: Number(lunar.dayNum || lunar.day) || 0,
    isLeapMonth: !!(lunar.isLeap || lunar.leap), mainDirection: bazi.mainDirection, smallDirection: bazi.smallDirection };
};
const run = new Function('buildChartShusuanBazi', 'loadZhengChuanMods', 'kinGenderOverride', 'ZC_SCHOOLS',
  `${wrapper}\nreturn buildZhengChuanSnapshotForRecord;`)(baziForRecord, async () => mods,
  record => ({ gender: String(record.gender) === '0' ? '0' : '1' }), ['tieban', 'shaozi', 'dading', 'liuqin', 'xinyi']);
const birth = { date: '1985-06-20', time: '09:30:00', zone: '+08:00', lon: 120, lat: 30, gender: 1,
  timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1, phaseType: 0 };
const female = { ...birth, date: '1990-03-15', time: '23:30:00', gender: 0, after23NewDay: 0, lateZiHourUseNextDay: 0 };
const cases = [
  { params: birth, settings: {}, opts: {} },
  { params: female, settings: { zcSchool: 'tieban', zcAskGz: '甲子' }, opts: { school: 'tieban', askGz: '甲子' } },
  { params: birth, settings: { zcSchool: 'shaozi' }, opts: { school: 'shaozi' } },
  { params: female, settings: { zcSchool: 'shaozi', zcFatherAge: 38, zcMotherAge: 34, zcYuan: 'xia' }, opts: { school: 'shaozi', fatherAge: 38, motherAge: 34, yuan: 'xia' } },
  { params: birth, settings: { zcSchool: 'dading', zcDadingYear: 2026 }, opts: { school: 'dading', dadingYear: 2026 } },
  { params: female, settings: { zcSchool: 'dading', zcDayun: '辛巳', zcXiaoyun: '甲子', zcSuijun: '甲辰', zcAge: 45 }, opts: { school: 'dading', dayun: '辛巳', xiaoyun: '甲子', suijun: '甲辰', age: 45 } },
  { params: birth, settings: { zcSchool: 'liuqin' }, opts: { school: 'liuqin' } },
  { params: female, settings: { zcSchool: 'liuqin', zcAskHourZhi: '午', zcEnv: '明' }, opts: { school: 'liuqin', askHourZhi: '午', env: '明' } },
  { params: birth, settings: { zcSchool: 'xinyi' }, opts: { school: 'xinyi', item: '父母', sound: '日', ke: '一刻', gong: '乾', xqZhi: '子' } },
  { params: female, settings: { zcSchool: 'xinyi', zcItem: '兄弟', zcSound: '月', zcKe: '三刻', zcGong: '坤', zcXqZhi: '午', zcXqYushu: 3 },
    opts: { school: 'xinyi', item: '兄弟', sound: '月', ke: '三刻', gong: '坤', xqZhi: '午', xqYushu: 3 } },
];
for (const item of cases) {
  item.expected = await run(item.params, item.opts);
  if (!item.expected) throw Error(`Reference snapshot missing: ${JSON.stringify(item.settings)}`);
  if (!item.opts.school || item.opts.school === 'tieban') {
    const b = baziForRecord(item.params);
    item.pillars = [b.fourPillars.year, b.fourPillars.month, b.fourPillars.day, b.fourPillars.hour];
  }
  if (item.opts.school === 'shaozi') {
    const b = baziForRecord(item.params);
    item.request = { pillars: [b.fourPillars.year, b.fourPillars.month, b.fourPillars.day, b.fourPillars.hour],
      gender: b.gender, lunarMonth: b.lunarMonth, lunarDay: b.lunarDay, isLeapMonth: b.isLeapMonth,
      fatherAge: Number(item.opts.fatherAge) || 27, motherAge: Number(item.opts.motherAge) || 26, yuan: item.opts.yuan || 'zhong' };
    const reading = ref.shaozi.calcShaozi(item.request), verses = await ref.shaozi.loadShaoziVerses();
    item.referenceResult = { reading, verses: Object.fromEntries(['性情', '祖业', '财运', '职业'].map(category => {
      const num = reading?.benming?.[category]?.num ?? null;
      return [category, { num, text: num == null ? null : (verses[String(num)] || null) }];
    })) };
  }
}
const names = ['aiAnalysisContext/chartParams.js', 'aiAnalysisContext/regenChart.js', 'baziLunarLocal.js', 'zhengchuanSnapshot.js',
  'zhengchuanTiebanLocal.js', 'zhengchuanShaoziLocal.js', 'zhengchuanDadingLocal.js', 'zhengchuanLiuqinLocal.js', 'zhengchuanXinyiLocal.js'];
const sources = Object.fromEntries(names.map(name => [name, createHash('sha256').update(readFileSync(path.join(utils, name))).digest('hex')]));
const target = path.join(root, 'web/tests/fixtures/ai-zhengchuan-mount-v313-oracle.json');
writeFileSync(target, JSON.stringify({ sources, cases }, null, 2) + '\n');
console.log(`Wrote ${cases.length} reference cases to ${target}`);
