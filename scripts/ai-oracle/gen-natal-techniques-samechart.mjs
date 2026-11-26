// Independent reference-source/service oracles for one synthetic natal chart.
// The running reference Python service supplies 演禽 and 策天; the remaining
// pure frontend engines and the 演禽 formatter are from the reference source.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = process.env.HOROSA_ORIGINAL_SRC || path.resolve(root,
  '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const revision = execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const requireWeb = createRequire(path.join(root, 'web/package.json'));
const { build } = requireWeb('esbuild');
const fixture = kind => path.join(root, 'web/tests/fixtures', `ai-${kind}-samechart-reference.json`);
const birth = { date: '1990-05-18', time: '16:30:00', zone: '+08:00', lat: 39.9, lon: 116.4,
  gpsLat: 39.9, gpsLon: 116.4, gender: 1, timeAlg: 0, phaseType: 0, godKeyPos: '年',
  after23NewDay: 1, lateZiHourUseNextDay: 1, adjustJieqi: 0 };
process.env.TZ = 'Asia/Shanghai';

// Reuse the existing independent source generators without touching their
// established fixture files. Replacements are checked so drift fails closed.
async function derive(file, transforms) {
  let text = readFileSync(path.join(root, 'scripts/ai-oracle', file), 'utf8');
  for (const [pattern, value] of transforms) {
    if (!pattern.test(text)) throw Error(`${file}: replacement missing: ${pattern}`);
    text = text.replace(pattern, value);
  }
  await import(`data:text/javascript;base64,${Buffer.from(text).toString('base64')}`);
}
const rootReplacement = [/const root = path\.resolve\(path\.dirname\(fileURLToPath\(import\.meta\.url\)\), '\.\.\/\.\.'\);/,
  `const root = ${JSON.stringify(root)};`];
await derive('gen-canping-mount-v313.mjs', [rootReplacement,
  [/const cases = \[[\s\S]*?\r?\n\];\r?\nfor \(const item of cases\)/,
    `const cases = [{ params: ${JSON.stringify(birth)}, opts: {} }];\nfor (const item of cases)`],
  [/ai-canping-mount-v313-oracle\.json/g, 'ai-canping-samechart-reference.json'],
  [/ai-heluo-mount-v313-oracle\.json/g, 'ai-heluo-samechart-reference.json'],
]);
await derive('gen-zhengchuan-mount-v313.mjs', [rootReplacement,
  [/const birth = \{[\s\S]*?\};\r?\nconst female = [\s\S]*?;\r?\nconst cases = \[[\s\S]*?\r?\n\];/,
    `const birth = ${JSON.stringify(birth)};\nconst cases = [{ params: birth, settings: {}, opts: {} }];`],
  [/ai-zhengchuan-mount-v313-oracle\.json/g, 'ai-zhengchuan-samechart-reference.json'],
]);

const yizhangBundle = await build({ stdin: { resolveDir: path.join(source, 'utils'), loader: 'js', contents: `
  export { buildLocalBaziResult } from './baziLunarLocal.js';
  export { buildYizhangjingModel, buildYizhangjingSnapshotText } from './yizhangjingReport.js';
` }, bundle: true, platform: 'node', format: 'cjs', write: false,
  nodePaths: [path.join(root, 'web/node_modules')], logLevel: 'silent' });
const yi = { exports: {} };
new Function('module', 'exports', 'require', yizhangBundle.outputFiles[0].text)(yi, yi.exports, requireWeb);
const model = yi.exports.buildYizhangjingModel(yi.exports.buildLocalBaziResult(birth).bazi, {});
const yiText = yi.exports.buildYizhangjingSnapshotText(model);
if (!yiText) throw Error('Reference Yizhangjing returned no text');
const hashes = Object.fromEntries(['utils/yizhangjingReport.js', 'utils/yizhangjingLocal.js', 'utils/baziLunarLocal.js']
  .map(name => [name, createHash('sha256').update(readFileSync(path.join(source, name))).digest('hex')]));
writeFileSync(fixture('yizhangjing'), JSON.stringify({ sources: hashes, cases: [{ params: birth, opts: {}, expected: yiText }] }, null, 2) + '\n');

// Live reference service responses are accompanied by its reference-source
// 演法 formatter. This never writes to the reference service or user archive.
const yanqin = await build({ entryPoints: [path.join(source, 'components/yanqin/yanqinSnapshot.js')],
  bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const yq = { exports: {} };
new Function('module', 'exports', 'require', yanqin.outputFiles[0].text)(yq, yq.exports, requireWeb);
async function referencePost(endpoint, params) {
  const response = await fetch(`http://127.0.0.1:8899/${endpoint}/pan`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(params), signal: AbortSignal.timeout(60000),
  });
  const value = await response.json();
  if (!response.ok || value.ResultCode !== 0 || !value.Result) throw Error(`${endpoint}: ${JSON.stringify(value)}`);
  return value.Result;
}
const xin = { date: birth.date, time: birth.time, zone: birth.zone, gender: '1' };
const xianqin = await referencePost('xianqin', xin);
const yanfa = yq.exports.buildYanqinYanfaSnapshot({ year: 1990, month: 5, day: 18,
  hour: 16, minute: 30, second: 0, lunarMonth: xianqin.lunar.month });
writeFileSync(fixture('xianqin'), JSON.stringify({ source: 'Reference 8899 /xianqin/pan and reference source 演法',
  cases: [{ params: { ...xin, gender: 'male' }, expected: xianqin, yanfa }] }, null, 2) + '\n');
const ct = { date: birth.date, time: birth.time, zone: birth.zone, latitude: birth.lat, longitude: birth.lon,
  gender: '1', method: 'book', liunianYear: 2026 };
const cetian = await referencePost('cetian', ct);
writeFileSync(fixture('cetian'), JSON.stringify({ source: 'Reference 8899 /cetian/pan',
  cases: [{ params: { ...ct, gender: 'male' }, expected: cetian }] }, null, 2) + '\n');

for (const kind of ['canping', 'heluo', 'zhengchuan', 'yizhangjing', 'xianqin', 'cetian']) {
  const file = fixture(kind);
  const value = JSON.parse(readFileSync(file, 'utf8'));
  value.referenceRevision = revision;
  value.referenceUi = 'Source/service oracle; independent from the separately built reference webpage';
  value.generatedBy = 'scripts/ai-oracle/gen-natal-techniques-samechart.mjs';
  writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
  console.log(`${kind}: captured Beijing same-chart oracle`);
}
