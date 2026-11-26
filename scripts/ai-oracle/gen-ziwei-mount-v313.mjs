// Synthetic births: reference Java /ziwei/birth plus installed Starque formatter
// and local engine for the same non-default options as its headless builder.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sourceRoot = process.env.HOROSA_ORIGINAL_SRC || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const original = file => readFileSync(path.join(sourceRoot, file), 'utf8');
const main = original('components/ziwei/ZiWeiMain.js');
const luck = original('components/ziwei/ZWLuckPanel.js');
const constants = original('utils/constants.js');
const imp = (names, file) => `import ${names} from ${JSON.stringify(path.join(sourceRoot, file))};`;
const entry = [
  imp('* as ZWConst', 'constants/ZWConst'), imp('* as ZWText', 'constants/ZWText'),
  imp('* as ZiWeiHelper', 'components/ziwei/ZiWeiHelper'),
  imp('{ ZWEngineOptions, collectEngineOpts }', 'components/ziwei/ziweiOptions'),
  imp('{ ZWBrightnessCustom, normalizeBrightnessCustomTable, starLightOf, XIAOXIAN_START }', 'components/ziwei/data/ziweiTables'),
  imp('{ taiSuiRuGua, qiShuWei, allBorrowedStars }', 'components/ziwei/ziweiOverlays'),
  imp('{ isLaiyinPalace }', 'components/ziwei/ziweiSchools'),
  imp('{ zhongxianOf, childLimits, isYangGan }', 'components/ziwei/ziweiCore'),
  imp('{ julianDayIndex }', 'utils/julianDayIndex'),
  imp('{ parseYearFromDateStr }', 'utils/dateStrSafe'),
  imp('{ leapPrefix }', 'utils/lunarText'),
  imp('{ ganzhiYearBase }', 'utils/ganzhiYearBase'),
  imp('{ Lunar, LunarMonth }', '../node_modules/lunar-javascript'),
  imp('{ calcZiwei, deriveSanPan }', 'components/ziwei/ZiweiCalc'),
  imp('{ detectPatterns }', 'components/ziwei/ziweiPatterns'),
  luck.slice(luck.indexOf('const DIZI ='), luck.indexOf('class ZWLuckPanel extends')),
  'const luckHouseName = houseName, luckHouseIdxByBranch = houseIdxByBranch;',
  main.slice(main.indexOf('function normalizeGan'), main.indexOf('// —— R4-B3:')),
  'export { buildZiWeiSnapshotText, ZWConst, ZiWeiHelper, ZWEngineOptions, collectEngineOpts, ZWBrightnessCustom, normalizeBrightnessCustomTable, calcZiwei, deriveSanPan, detectPatterns, isYangGan };',
].join('\n');
async function bundle(contents, sourcefile, loader = 'js') {
  const result = await build({ stdin: { contents, resolveDir: sourceRoot, sourcefile, loader },
    bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent', loader: { '.js': 'jsx' } });
  const filename = path.join(root, sourcefile + '.cjs');
  const mod = new Module(filename); mod.filename = filename; mod.paths = Module._nodeModulePaths(root);
  mod._compile(result.outputFiles[0].text, filename);
  return mod.exports;
}
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const ref = await bundle(entry, 'ziwei-reference.js', 'jsx');
const { decryptRSA } = await bundle(`export { decryptRSA } from ${JSON.stringify(path.join(sourceRoot, 'utils/rsahelper'))};`, 'ziwei-rsa.js');
const getConst = name => {
  const value = new RegExp(`export const ${name} = '([^']*)'`).exec(constants)?.[1];
  if (!value) throw Error(`Missing reference request setting ${name}`);
  return value;
};
const base = { date: '1990-05-18', time: '10:00:00', zone: '+08:00', lat: 31.2, lon: 121.5, gender: 1,
  timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1 };
const cases = [
  { id: 'baseline', params: base, options: {} },
  ...['zhongzhou', 'quanshu', 'beixiang'].map(sihuaSchool => ({ id: sihuaSchool, params: base, options: { sihuaSchool } })),
  ...['di', 'ren'].map(sanPan => ({ id: `pan-${sanPan}`, params: base, options: { sanPan } })),
  ...['zi_chu', 'midnight_split', 'zi_zheng', 'dual'].map(lateZi => ({ id: `late-${lateZi}`,
    params: { ...base, date: '1988-05-20', time: '23:30:00', gender: 0 }, options: { lateZi } })),
  { id: 'custom-sihua', params: base, options: { sihuaSchool: 'custom', sihuaCustomTable: { 庚: ['紫微', '武曲', '天府', '天同'] } } },
  { id: 'custom-brightness', params: base, options: { brightnessSource: 'custom', brightnessCustomTable: { 紫微: { 巳: '陷' } } } },
  { id: 'relatives', params: base, options: { taiSuiRuGua: true, taiSuiRelatives: '午 子' } },
];
const defaults = { ...ref.ZWEngineOptions };
for (const item of cases) {
  const p = { ...item.params, ...item.options };
  ref.ZWConst.ZWSchool.school = p.sihuaSchool || 'beipai';
  ref.ZWConst.ZWSihuaCustom.override = ref.ZWConst.normalizeSihuaCustomTable(p.sihuaCustomTable);
  ref.ZWBrightnessCustom.override = ref.normalizeBrightnessCustomTable(p.brightnessCustomTable);
  Object.assign(ref.ZWEngineOptions, defaults);
  for (const key of Object.keys(defaults)) if (p[key] != null) ref.ZWEngineOptions[key] = p[key];
  if (typeof p.taiSuiRelatives === 'string' && p.taiSuiRelatives.trim()) {
    ref.ZWEngineOptions.taiSuiRelatives = p.taiSuiRelatives.trim().split(/[,，\s]+/).map(branch => ({ branch }));
  }
  ref.ZWConst.refreshActiveSiHua(); ref.ZiWeiHelper.resetHuaMap();
  const request = { ...item.params, ad: 1, lat: '31n12', lon: '121e30' };
  if (p.sihuaSchool && p.sihuaSchool !== 'beipai') request.sihua = ref.ZWConst.getActiveSiHuaGan();
  const body = JSON.stringify(request);
  const headers = { 'Content-Type': 'application/json; charset=UTF-8', Token: '', ClientChannel: getConst('ClientChannel'), ClientApp: getConst('ClientApp'), ClientVer: getConst('ClientVer') };
  headers.Signature = createHash('sha256').update(getConst('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + body).digest('hex');
  const response = await fetch(`${process.env.HOROSA_REFERENCE_JAVA || 'http://127.0.0.1:9999'}/ziwei/birth`, { method: 'POST', headers, body, signal: AbortSignal.timeout(60000) });
  const raw = await response.text();
  const decoded = JSON.parse(response.headers.get('Encrypted') === '1' ? decryptRSA(raw) : raw);
  if (!response.ok || decoded.ResultCode !== 0 || !decoded.Result?.chart?.houses?.length) throw Error(`${item.id}: reference /ziwei/birth unavailable ${JSON.stringify({ status: response.status, code: decoded.ResultCode, result: decoded.Result, message: decoded.ResultMsg })}`);
  const result = decoded.Result;
  if (['di', 'ren'].includes(p.sanPan) || (p.lateZi && p.lateZi !== 'global')) {
    const opts = { timeAlg: p.timeAlg, after23NewDay: p.after23NewDay, lateZiHourUseNextDay: p.lateZiHourUseNextDay,
      lateZi: ref.ZWEngineOptions.lateZi, yearBoundary: ref.ZWEngineOptions.yearBoundary,
      ...ref.collectEngineOpts(ref.ZWEngineOptions), lifeMasterBy: ref.ZWEngineOptions.lifeMasterBy || 'year_branch' };
    let chart = ref.calcZiwei(item.params, opts);
    if (['di', 'ren'].includes(p.sanPan)) chart = ref.deriveSanPan(chart, p.sanPan);
    result.chart = { ...result.chart, ...chart };
    result.chart.yearPolar = ref.isYangGan(chart.yearGan) ? 'Positive' : 'Negative';
    result.patterns = ref.detectPatterns(result.chart);
  }
  item.expected = ref.buildZiWeiSnapshotText(p, result).trim();
}
const sha = text => createHash('sha256').update(text).digest('hex');
writeFileSync(path.join(root, 'web/tests/fixtures/ai-ziwei-mount-v313-oracle.json'), JSON.stringify({
  source: 'Starque reference Java /ziwei/birth and installed ZiWeiMain formatter/local engine; synthetic births',
  sourceSha256: { main: sha(main), luck: sha(luck), calc: sha(original('components/ziwei/ZiweiCalc.js')) }, cases,
}, null, 2) + '\n');
console.log(`Captured ${cases.length} reference Ziwei snapshots`);
