// Synthetic inputs against the installed reference Java /ziwei/birth endpoint.
// Generates a compact, reproducible fixture; it never touches user profiles.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const src = process.env.HOROSA_ORIGINAL_SRC || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const constants = readFileSync(path.join(src, 'utils/constants.js'), 'utf8');
const bundle = await build({ stdin: { contents: `export { decryptRSA } from ${JSON.stringify(path.join(src, 'utils/rsahelper'))};\nexport { SiHuaTables } from ${JSON.stringify(path.join(src, 'constants/ZWConst'))};`,
  resolveDir: src, sourcefile: 'ziwei-compat-rsa.js' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const mod = new Module(path.join(root, 'ziwei-compat-rsa.cjs'));
mod.filename = path.join(root, 'ziwei-compat-rsa.cjs'); mod.paths = Module._nodeModulePaths(root);
mod._compile(bundle.outputFiles[0].text, mod.filename);
const setting = name => {
  const value = new RegExp(`export const ${name} = '([^']*)'`).exec(constants)?.[1];
  if (!value) throw Error(`Missing reference request setting ${name}`);
  return value;
};
const base = { zone: '+08:00', lat: '31n12', lon: '121e30', gender: 1, ad: 1,
  timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1 };
const custom = { ...mod.exports.SiHuaTables.beipai, 庚: ['紫微', '武曲', '天府', '天同'] };
const lateCustom = { ...mod.exports.SiHuaTables.beipai, 戊: ['贪狼', '太阴', '右弼', '巨门'] };
const inputs = [
  { id: 'ordinary', date: '1990-05-18', time: '10:00:00' },
  { id: 'late-next', date: '1988-05-20', time: '23:30:00', gender: 0 },
  { id: 'late-today', date: '1988-05-20', time: '23:30:00', gender: 0, after23NewDay: 0, lateZiHourUseNextDay: 0 },
  { id: 'late-split', date: '1988-05-20', time: '23:30:00', gender: 0, after23NewDay: 0, lateZiHourUseNextDay: 1 },
  { id: 'late-custom-pattern', date: '1988-05-20', time: '23:30:00', gender: 0, sihua: lateCustom },
  { id: 'leap-first-half', date: '2023-03-30', time: '10:00:00' },
  { id: 'leap-second-half', date: '2023-04-08', time: '10:00:00' },
  { id: 'solar-cross-day', date: '2023-03-22', time: '00:10:00', lon: '100e00', timeAlg: 0 },
  { id: 'quanshu', date: '1990-05-18', time: '10:00:00', sihua: mod.exports.SiHuaTables.quanshu },
  { id: 'zhongzhou', date: '1990-05-18', time: '10:00:00', sihua: mod.exports.SiHuaTables.zhongzhou },
  { id: 'beixiang', date: '1990-05-18', time: '10:00:00', sihua: mod.exports.SiHuaTables.beixiang },
  { id: 'custom', date: '1990-05-18', time: '10:00:00', sihua: custom },
];
const cases = [];
const rawCases = [];
for (const { id, ...extra } of inputs) {
  const request = { ...base, ...extra };
  const body = JSON.stringify(request);
  const headers = { 'Content-Type': 'application/json; charset=UTF-8', Token: '', ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
  headers.Signature = createHash('sha256').update(setting('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + body).digest('hex');
  const response = await fetch(`${process.env.HOROSA_REFERENCE_JAVA || 'http://127.0.0.1:9999'}/ziwei/birth`, { method: 'POST', headers, body, signal: AbortSignal.timeout(60000) });
  const raw = await response.text();
  const envelope = JSON.parse(response.headers.get('Encrypted') === '1' ? mod.exports.decryptRSA(raw) : raw);
  if (!response.ok || envelope.ResultCode !== 0 || envelope.Result?.chart?.houses?.length !== 12)
    throw Error(`${id}: reference Java chart unavailable (${response.status}, ${envelope.ResultCode})`);
  if (!Array.isArray(envelope.Result.patterns)) throw Error(`${id}: reference Java patterns missing`);
  rawCases.push({ id, request, response: envelope });
  const { chart, patterns } = envelope.Result;
  const pillars = chart.bazi?.bazi || {};
  cases.push({ id, request, expected: {
    nongli: chart.nongli,
    lifeHouseIndex: chart.lifeHouseIndex, bodyHouseIndex: chart.bodyHouseIndex,
    ziweiIndex: chart.ziweiIndex, wuxingJu: chart.wuxingJu,
    pillars: Object.fromEntries(['year', 'month', 'day', 'time'].map(k => [k, pillars[k]?.ganzi])),
    patterns: patterns.map(pattern => ({ name: pattern.name, broken: pattern.broken })),
    mySihua: chart.mySihua,
    houses: chart.houses.map(house => ({ name: house.name, ganzi: house.ganzi,
      starsMain: house.starsMain.map(star => star.name), starsAssist: house.starsAssist.map(star => star.name),
      yearSihua: [...house.starsMain, ...house.starsAssist, ...house.starsEvil,
        ...house.starsOthersGood, ...house.starsOthersBad, ...house.starsSmall]
        .filter(star => star.sihua).map(star => ({ name: star.name, sihua: star.sihua })),
      reverseSihua: [...house.starsMain, ...house.starsAssist, ...house.starsEvil,
        ...house.starsOthersGood, ...house.starsOthersBad, ...house.starsSmall]
        .filter(star => star.sihuaGan).map(star => ({ name: star.name, sihuaGan: star.sihuaGan })),
      starsOthersGood: house.starsOthersGood.map(star => star.name), starsOthersBad: house.starsOthersBad.map(star => star.name) })),
  } });
}
const output = path.join(root, 'web/tests/fixtures/ai-ziwei-java-compat-v313.json');
if (!process.argv.includes('--raw-only')) {
  writeFileSync(output, JSON.stringify({ source: 'Installed Starque reference Java /ziwei/birth; synthetic inputs', cases }, null, 2) + '\n');
  console.log(`Captured ${cases.length} reference Java chart summaries in ${output}`);
}
const rawOutput = path.join(root, 'web/tests/fixtures/ai-ziwei-java-raw-v313.json');
writeFileSync(rawOutput, JSON.stringify({
  source: 'Installed Starque reference Java /ziwei/birth; complete decoded response envelopes for synthetic inputs',
  generation: 'node scripts/ai-oracle/gen-ziwei-compat-v313.mjs --raw-only',
  sourceSha256: { sihuaTables: createHash('sha256').update(readFileSync(path.join(src, 'constants/ZWConst.js'))).digest('hex') },
  cases: rawCases,
}, null, 2) + '\n');
console.log(`Captured ${rawCases.length} complete reference Java responses in ${rawOutput}`);
