// Capture complete responses from the already-running, read-only reference
// Java and Python services. Production resources are never used as expected
// values. Synthetic requests cover every Gua key and parameter branches.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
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
  if (!value) throw Error(`Missing reference setting ${name}`);
  return value;
};
const bundle = await build({ stdin: { contents: `export { decryptRSA } from ${JSON.stringify(path.join(ui, 'utils/rsahelper'))};`, resolveDir: ui, sourcefile: 'reference-catalogues-rsa.js' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const mod = new Module(path.join(root, 'reference-catalogues-rsa.cjs'));
mod.filename = path.join(root, 'reference-catalogues-rsa.cjs');
mod.paths = Module._nodeModulePaths(root);
mod._compile(bundle.outputFiles[0].text, mod.filename);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const source = relative => readFileSync(path.join(reference, relative));
const javaBase = process.env.HOROSA_REFERENCE_JAVA || 'http://127.0.0.1:9999';
const pythonBase = process.env.HOROSA_REFERENCE_PYTHON || 'http://127.0.0.1:8899';

const cases = [];
const add = (id, runtime, endpoint, request) => cases.push({ id, runtime, endpoint, request });
add('pithy', 'java', 'common/pithy', {});
add('naying', 'java', 'common/naying', {});
for (const [endpoint, folder, width, aliases] of [
  ['gua/desc', 'gua', 6, ['name', 'guaname', 'abrname']],
  ['gua/meiyi', 'meihuayi', 3, ['name', 'abrname']],
]) {
  const keys = [];
  for (let n = 0; n < 2 ** width; n++) {
    const code = n.toString(2).padStart(width, '0');
    const data = JSON.parse(source(`astrostudysrv/astrostudycn/src/main/resources/${folder}/${code}.json`).toString('utf8'));
    keys.push(code, ...aliases.map(key => data[key]));
  }
  const distinct = [...new Set(keys)];
  // Smaller calls preserve diagnostic context if a single Gua differs.
  for (let i = 0; i < distinct.length; i += 8) add(`${folder}-keys-${i}`, 'java', endpoint, { name: distinct.slice(i, i + 8) });
  add(`${folder}-empty-unknown-duplicate`, 'java', endpoint, { name: ['', '  ', 'not-a-gua', distinct[0], distinct[0]] });
  add(`${folder}-empty-list`, 'java', endpoint, { name: [] });
  add(`${folder}-missing`, 'java', endpoint, {});
  add(`${folder}-null`, 'java', endpoint, { name: null });
  add(`${folder}-wrong-type`, 'java', endpoint, { name: '乾' });
  add(`${folder}-bad-element`, 'java', endpoint, { name: [1] });
  for (const [label, value] of [['boolean', false], ['object', {}], ['integer', 3], ['float', 1.25], ['array', []]]) {
    add(`${folder}-wrong-${label}`, 'java', endpoint, { name: value });
    if (label !== 'array') add(`${folder}-element-${label}`, 'java', endpoint, { name: [value] });
  }
  add(`${folder}-element-array`, 'java', endpoint, { name: [[]] });
}
for (const key of ['huangji_jingshi_shu', 'xinyi_fawei', 'guanwu_yanyi', 'unknown', '', ' xinyi_fawei ']) add(`classic-${key || 'empty'}`, 'python', 'wangji/classic', { classicKey: key });
add('classic-default', 'python', 'wangji/classic', {});
add('classic-null', 'python', 'wangji/classic', { classicKey: null });
const xinyi = [
  {}, { method: 'number', upperNum: 1, lowerNum: 8 },
  { method: 'number', upperNum: 0, lowerNum: -5 },
  { method: 'number', upperNum: '17', lowerNum: '22' },
  { method: 'number', upperNum: 'bad', lowerNum: 4.9 },
  { method: 'character', upperStrokes: 5, lowerStrokes: 8 },
  { method: 'character', upperStrokes: 0, lowerStrokes: -1 },
  { method: 'direction' },
  ...['北', '西南', '東', '東南', '南', '中', '西北', '西', '東北'].map(direction => ({ method: 'direction', objectGua: '離', direction, hour: 14 })),
  { method: 'direction', objectGua: 'bad', direction: '北', hour: 0 },
  { method: 'direction', objectGua: '乾', direction: 'bad', hour: 0 },
  { method: 'direction', hour: 24 },
  { method: 'direction', hour: -1 },
  { method: 'datetime', year: 2025, month: 6, day: 15, hour: 10 },
  { method: 'datetime', year: 2024, month: 2, day: 10, hour: 23 },
  { method: 'datetime', year: 2024, month: 2, day: 30, hour: 0 },
  { method: 'datetime', year: 1582, month: 10, day: 10, hour: 0 },
  { method: 'datetime', year: 0, month: 1, day: 1, hour: 0 },
  { method: 'datetime', year: 2025, month: 1, day: 1, hour: 24 },
  { method: 'bad', upperNum: 5, lowerNum: 10 },
  { method: 'number', upperNum: true, lowerNum: false },
  { method: 'number', upperNum: '1_234_567_890_123', lowerNum: '123456789012345678901234567890' },
  { method: 'character', upperStrokes: ' 12 ', lowerStrokes: null },
  { method: 'direction', objectGua: null, direction: null, hour: ' 2 ' },
  { method: 'datetime', year: '2024', month: '02', day: '10', hour: '23' },
];
// Each pair of trigram numbers at three different moving-line residues.
for (let upper = 1; upper <= 8; upper++) for (let lower = 1; lower <= 8; lower++) for (let repeat = 0; repeat < 3; repeat++)
  xinyi.push({ method: 'number', upperNum: upper + repeat * 8, lowerNum: lower });
for (const objectGua of ['乾', '兌', '離', '震', '巽', '坎', '艮', '坤'])
  for (const direction of ['北', '西南', '東', '東南', '南', '中', '西北', '西', '東北'])
    xinyi.push({ method: 'direction', objectGua, direction, hour: 9 });
for (let hour = 0; hour < 24; hour++) xinyi.push({ method: 'direction', objectGua: '乾', direction: '東', hour });
for (const [year, month, day] of [[1900, 1, 31], [1950, 6, 15], [2000, 2, 29], [2012, 5, 21], [2023, 3, 22], [2033, 12, 22], [2100, 3, 1], [1500, 2, 29], [1582, 10, 4], [1582, 10, 15], [-300, 7, 5]])
  xinyi.push({ method: 'datetime', year, month, day, hour: 9 });
xinyi.forEach((request, i) => add(`xinyi-${i}`, 'python', 'wangji/xinyi', request));
const geo = [
  {}, ...['european_classical', 'european_planetary', 'european_modern', 'arabic_raml', 'india_ramal', 'sikidy', 'hakata', 'ifa', 'greek', 'unknown'].map(tradition => ({ tradition })),
  { profile: 'greek' }, { tradition: '', profile: 'arabic_raml' },
  ...['classical', 'planetary', 'planetary_alt', 'unknown'].map(zodiacSystem => ({ zodiacSystem })),
  ...['points', 'planetary', 'abjad', 'binary', 'unknown'].map(numberSystem => ({ numberSystem })),
  ...['latin', 'arabic', 'greek', 'hebrew', 'malagasy', 'yoruba', 'unknown'].map(namesSystem => ({ namesSystem })),
  { tradition: 'greek', zodiacSystem: 'planetary_alt', numberSystem: 'binary', namesSystem: 'hebrew' },
  { tradition: null, zodiacSystem: '  ', numberSystem: null, namesSystem: '' },
];
geo.forEach((request, i) => add(`catalog-${i}`, 'python', 'geomancy/catalog', request));

for (const item of cases) {
  const body = JSON.stringify(item.request);
  const headers = { 'Content-Type': 'application/json; charset=UTF-8' };
  if (item.runtime === 'java') {
    Object.assign(headers, { Token: '', ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') });
    headers.Signature = sha(setting('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + body);
  }
  const response = await fetch(`${item.runtime === 'java' ? javaBase : pythonBase}/${item.endpoint}`, { method: 'POST', headers, body, signal: AbortSignal.timeout(90000) });
  const raw = await response.text();
  const responseJson = response.headers.get('Encrypted') === '1' ? mod.exports.decryptRSA(raw) : raw;
  const decoded = JSON.parse(responseJson);
  if (typeof decoded.ResultCode !== 'number') throw Error(`${item.id}: invalid response ${response.status}`);
  item.http = response.status;
  item.code = decoded.ResultCode;
  // Keep the decoded wire text intact. Parsing and reserializing JS objects
  // moves integer-looking keys ahead of other keys (e.g. Gua "100001"),
  // silently changing the reference's insertion order.
  item.responseJson = responseJson;
  console.log(`${item.id}: HTTP ${response.status}, code ${decoded.ResultCode}`);
}
const sources = [
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/CommController.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/constants/StemBranch.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/BaZiPithyHelper.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/bazipithy.json',
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/GuaController.java',
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/GuaHelper.java',
  ...['gua', 'meihuayi'].flatMap(folder => Array.from({ length: folder === 'gua' ? 64 : 8 }, (_, i) => `astrostudysrv/astrostudycn/src/main/resources/${folder}/${i.toString(2).padStart(folder === 'gua' ? 6 : 3, '0')}.json`)),
  'astropy/websrv/webwangjisrv.py', 'astropy/websrv/webgeomancysrv.py',
  'vendor/kinwangji/kinwangji/classics.py', 'vendor/kinwangji/kinwangji/xinyi.py',
  ...['huangji_jingshi_shu', 'xinyi_fawei', 'guanwu_yanyi'].map(key => `vendor/kinwangji/kinwangji/data/classics/${key}.md`),
  ...['figures', 'profiles', 'figure_meanings', 'names_greek', 'names_hebrew', 'vedic_overlay'].map(key => `astropy/astrostudy/geomancy/data/${key}.json`),
];
const sourceHashes = Object.fromEntries(sources.map(file => [file, sha(source(file))]));
const artifacts = [process.env.HOROSA_REFERENCE_JAVA_ARTIFACT, process.env.HOROSA_REFERENCE_JAVA_CN_ARTIFACT].filter(Boolean);
const runtimeArtifacts = artifacts.map(file => ({ file: path.basename(file), sha256: sha(readFileSync(file)) }));
const runtimeRoot = process.env.HOROSA_REFERENCE_RUNTIME_ROOT;
const runtimeSources = runtimeRoot ? Object.fromEntries(sources.filter(file => file.startsWith('astropy/') || file.startsWith('vendor/')).map(file => [file, sha(readFileSync(path.join(runtimeRoot, file)))])) : {};
const output = path.join(root, 'rust/horosa-contract/test-data/backend-reference-catalogues-original.json.gz');
const json = JSON.stringify({ source: 'Running reference Java and Python endpoints; complete decoded Result payloads', reference: path.basename(reference), runtimeArtifacts, runtimeSources, sourceHashes, cases }) + '\n';
writeFileSync(output, gzipSync(Buffer.from(json), { level: 9 }));
console.log(`Recorded ${cases.length} requests to ${output}`);
