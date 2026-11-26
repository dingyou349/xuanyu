// Capture responses from the already-running original Java service. Requests
// contain synthetic pillars and are read-only. The fixture stores decoded
// responses, source hashes, and (when supplied) the actual runtime jar hash.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const reference = process.env.HOROSA_REFERENCE_ROOT || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const ui = path.join(reference, 'astrostudyui/src');
const constants = readFileSync(path.join(ui, 'utils/constants.js'), 'utf8');
const setting = name => {
  const value = new RegExp(`export const ${name} = '([^']*)'`).exec(constants)?.[1];
  if (!value) throw Error(`Missing reference request setting ${name}`);
  return value;
};
const bundle = await build({ stdin: { contents: `export { decryptRSA } from ${JSON.stringify(path.join(ui, 'utils/rsahelper'))};`, resolveDir: ui, sourcefile: 'inverse-bazi-oracle.js' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const mod = new Module(path.join(root, 'inverse-bazi-oracle.cjs'));
mod.filename = path.join(root, 'inverse-bazi-oracle.cjs');
mod.paths = Module._nodeModulePaths(root);
mod._compile(bundle.outputFiles[0].text, mod.filename);

const base = { Year: '丙申', Month: '丙申', Date: '丙寅', Time: '丙申', FromYear: 2026 };
const cases = [];
function add(id, changes = {}, omit = []) {
  const request = { ...base, ...changes };
  for (const key of omit) delete request[key];
  cases.push({ id, request });
}
add('default-count-and-desc');
add('descending-three', { Count: 3, Desc: true });
add('ascending-three', { Count: 3, Desc: false });
add('ascending-from-matching-year', { FromYear: 2016, Desc: false, Count: 2 });
add('descending-from-matching-year', { FromYear: 2016, Count: 2 });
add('count-zero', { Count: 0 });
add('count-negative', { Count: -5 });
add('count-cap', { Count: 8 });
add('numeric-strings', { FromYear: '2015', Desc: 'NO', Count: '2.8' });
add('fallback-count-and-desc', { Count: 'invalid', Desc: 'invalid' });
add('ignored-zone-and-location', { Zone: '-05:30', Lon: '74w00', Lat: '40n00' });
add('early-zi', { Time: '戊子', Count: 2 });
add('late-zi', { Time: '庚子', Count: 2 });
add('li-chun-month', { Year: '甲子', Month: '丙寅', Date: '甲子', Time: '甲子', FromYear: 2024, Count: 2 });
add('zi-month', { Year: '甲子', Month: '丙子', Date: '甲子', Time: '甲子', FromYear: 2024, Count: 2 });
add('chou-month', { Year: '甲子', Month: '丁丑', Date: '甲子', Time: '甲子', FromYear: 2024, Count: 2 });
add('before-li-chun-2016', { Year: '乙未', Month: '己丑', Date: '丙辰', Time: '丙申', FromYear: 2016 });
add('after-li-chun-2016', { Year: '丙申', Month: '庚寅', Date: '丁巳', Time: '戊申', FromYear: 2016 });
add('before-jing-zhe-2016', { Year: '丙申', Month: '庚寅', Date: '乙酉', Time: '甲申', FromYear: 2016 });
add('after-jing-zhe-2016', { Year: '丙申', Month: '辛卯', Date: '丙戌', Time: '丙申', FromYear: 2016 });
add('gregorian-reform', { FromYear: 1582, Count: 2 });
add('historical-julian', { FromYear: 1200, Desc: false, Count: 2 });
add('zero-start', { FromYear: 0, Desc: false });
add('negative-start', { FromYear: -44, Desc: true });
add('beyond-9999', { FromYear: 10000, Desc: false });
add('cross-era-windows', { Year: '庚申', Month: '戊寅', Date: '甲子', Time: '甲子', FromYear: -60, Desc: false, Count: 3 });
add('hex-count', { Count: '0x2', FromYear: '2.026e3', Desc: 'off' });
for (const [index, time] of ['戊子', '己丑', '庚寅', '辛卯', '壬辰', '癸巳', '甲午', '乙未', '丙申', '丁酉', '戊戌', '己亥'].entries()) {
  add(`hour-branch-${index}`, { Time: time, FromYear: 2016 });
}
for (const [index, month] of ['庚寅', '辛卯', '壬辰', '癸巳', '甲午', '乙未', '丙申', '丁酉', '戊戌', '己亥', '庚子', '辛丑'].entries()) {
  add(`solar-month-${index}`, { Month: month, FromYear: 2016 });
}
// Exercise every legal year/day pillar with varied month and hour branches.
// These calculations choose inputs only; expected outputs come from Java.
const stems = [...'甲乙丙丁戊己庚辛壬癸'];
const branches = [...'子丑寅卯辰巳午未申酉戌亥'];
for (let index = 0; index < 60; index++) {
  const monthIndex = index % 12;
  const dayIndex = (index * 17 + 7) % 60;
  const hourBranch = (index * 5 + 3) % 12;
  const year = stems[index % 10] + branches[index % 12];
  const month = stems[((index % 10 % 5) * 2 + 2 + monthIndex) % 10] + branches[(monthIndex + 2) % 12];
  const day = stems[dayIndex % 10] + branches[dayIndex % 12];
  const hour = stems[((dayIndex % 10 % 5) * 2 + hourBranch) % 10] + branches[hourBranch];
  add(`sixty-pillar-${String(index).padStart(2, '0')}`, { Year: year, Month: month, Date: day, Time: hour });
}
add('invalid-year-cycle', { Year: '甲丑' });
add('invalid-month-cycle', { Month: '丙酉' });
add('invalid-day-cycle', { Date: '甲丑' });
add('invalid-time-cycle', { Time: '甲丑' });
add('invalid-month-stem', { Month: '甲申' });
add('invalid-hour-stem', { Time: '甲申' });
add('invalid-late-zi-stem', { Time: '壬子' });
add('missing-year', {}, ['Year']);
add('short-pillar', { Date: '甲' });

const endpoint = process.env.HOROSA_REFERENCE_JAVA || 'http://127.0.0.1:9999';
const errorCases = new Set([
  'invalid-year-cycle', 'invalid-month-cycle', 'invalid-day-cycle', 'invalid-time-cycle',
  'invalid-month-stem', 'invalid-hour-stem', 'invalid-late-zi-stem', 'missing-year', 'short-pillar',
]);
for (const item of cases) {
  const body = JSON.stringify(item.request);
  const headers = { 'Content-Type': 'application/json; charset=UTF-8', Token: '', ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
  headers.Signature = createHash('sha256').update(setting('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + body).digest('hex');
  const response = await fetch(`${endpoint}/common/inversebazi`, { method: 'POST', headers, body, signal: AbortSignal.timeout(60000) });
  const raw = await response.text();
  const decoded = JSON.parse(response.headers.get('Encrypted') === '1' ? mod.exports.decryptRSA(raw) : raw);
  if (decoded.ResultCode === 0 && Array.isArray(decoded.Result?.Dates)) {
    if (!response.ok) throw Error(`${item.id}: HTTP ${response.status} with successful body`);
    if (errorCases.has(item.id)) throw Error(`${item.id}: reference unexpectedly accepted invalid pillars`);
    item.expected = decoded.Result;
  } else if (decoded.ResultCode !== 0) {
    if (!errorCases.has(item.id)) throw Error(`${item.id}: reference failed: HTTP ${response.status} ${JSON.stringify(decoded)}`);
    item.httpStatus = response.status;
    item.error = decoded;
  } else {
    throw Error(`${item.id}: unexpected response ${JSON.stringify(decoded)}`);
  }
  console.log(`${item.id}: ${item.expected ? JSON.stringify(item.expected) : JSON.stringify(item.error)}`);
}

const files = [
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/CommController.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/BaZiHelper.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/NongliHelper.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/JdnHelper.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/constants/StemBranch.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/model/RealSunTimeOffset.java',
  'astrostudysrv/boundless/src/main/java/boundless/utility/ConvertUtility.java',
  'astrostudysrv/boundless/src/main/java/boundless/utility/DateTimeUtility.java',
  'astropy/astrostudy/jieqi/NongLi.py',
  'astropy/astrostudy/jieqi/BirthJieQi.py',
  'flatlib-ctrad2/flatlib/datetime.py',
];
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const sourceHashes = Object.fromEntries(files.map(file => [file, digest(path.join(reference, file))]));
const artifact = process.env.HOROSA_REFERENCE_JAVA_ARTIFACT;
const runtimeArtifact = artifact ? { file: path.basename(artifact), sha256: digest(artifact) } : null;
const output = path.join(root, 'rust/horosa-bazi/test-data/backend-inverse-bazi-original.json');
writeFileSync(output, JSON.stringify({ source: 'Running installed reference Java /common/inversebazi; synthetic requests; decoded response', runtimeArtifact, sourceHashes, cases }, null, 2) + '\n');
console.log(`Recorded ${cases.length} Java inverse-bazi responses: ${output}`);
