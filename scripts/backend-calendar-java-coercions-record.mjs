// Record Java calendar wire coercion without starting or reconfiguring services.
// The existing HTTP client serializes JS integral numbers without a decimal
// point. Raw-number sentinels preserve 3.0/0.0 in the signed request body so
// Jackson supplies Double values to ConvertUtility, as a real client would.
import { createHash, createDecipheriv } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const extraCases = args.includes('--extended');
const unicodeCases = args.includes('--unicode');
const additionalCases = extraCases || unicodeCases;
if (args.length > 1 || args.some(arg => arg !== '--extended' && arg !== '--unicode')) throw Error('Usage: node scripts/backend-calendar-java-coercions-record.mjs [--extended|--unicode]');
const reference = process.env.HOROSA_CALENDAR_REFERENCE_ROOT || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const java = process.env.HOROSA_CALENDAR_REFERENCE_JAVA || 'http://127.0.0.1:9999';
const jars = process.env.HOROSA_CALENDAR_REFERENCE_JAR_DIR || String.raw`C:\Users\mi\AppData\Local\HorosaDesktop\embedded-runtime\89b68dde9e3daaf4a90e12d1de049a94311cf225\rt\bundle\astrostudyboot-exploded\BOOT-INF\lib`;
const output = process.env.HOROSA_CALENDAR_COERCION_OUTPUT || path.join(root, `rust/horosa-contract/test-data/calendar-java-coercions${extraCases ? '-extra' : unicodeCases ? '-unicode' : ''}-candidate.json.gz`);
const sourcePaths = [
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/JieQiController.java',
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/NongliController.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/AstroHelper.java',
  'astrostudysrv/boundless/src/main/java/boundless/utility/ConvertUtility.java',
  'astrostudysrv/boundless/src/main/java/boundless/utility/ByteUtility.java',
  'astrostudysrv/boundless/src/main/java/boundless/spring/help/interceptor/TransData.java',
  'astropy/websrv/webjieqisrv.py',
  'astropy/astrostudy/jieqi/YearJieQi.py',
  'astropy/astrostudy/jieqi/jieqiconst.py',
  'astropy/astrostudy/perchart.py',
  'flatlib-ctrad2/flatlib/datetime.py',
  'flatlib-ctrad2/flatlib/ephem/swe.py',
];
if (additionalCases) sourcePaths.push(
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/constants/PhaseType.java',
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/constants/TimeZiAlg.java',
);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const sourceHashes = Object.fromEntries(await Promise.all(sourcePaths.map(async file => [file, sha(await readFile(path.join(reference, file)))])));
const runtimeJars = Object.fromEntries(await Promise.all(['astrostudycn-1.0.0.jar', 'astrostudy-1.0.0.jar', 'boundless-1.2.1.2.jar'].map(async file => [file, sha(await readFile(path.join(jars, file)))])));
const constants = await readFile(path.join(reference, 'astrostudyui/src/utils/constants.js'), 'utf8');
const constant = key => {
  const result = constants.match(new RegExp(`export const ${key} = ['"]([^'"]+)`))?.[1];
  if (!result) throw Error(`Missing reference protocol constant ${key}`);
  return result;
};
const rsaSource = await readFile(path.join(reference, 'astrostudyui/src/utils/rsahelper.js'), 'utf8');
const modulus = rsaSource.match(/let modulus="([A-Fa-f0-9]+)"/)?.[1];
if (!modulus) throw Error('Reference RSA modulus missing');
const require = createRequire(path.join(reference, 'astrostudyui/package.json'));
const RSA = require('js-rsa');
const pair = new RSA.RSAKeyPair('10001', '10001', modulus, 2048);
const headers = { ClientChannel: constant('ClientChannel'), ClientApp: constant('ClientApp'), ClientVer: constant('ClientVer') };
const signatureKey = constant('SignatureKey');
const rawNumber = literal => ({ $number: literal });
function bodyOf(params) {
  const body = JSON.stringify(params).replace(/\{"\$number":"(-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)"\}/g, '$1');
  if (body.includes('"$number"')) throw Error('Invalid raw number sentinel');
  JSON.parse(body);
  return body;
}
async function call(endpoint, body) {
  const signature = sha(signatureKey + headers.ClientChannel + headers.ClientApp + headers.ClientVer + body);
  const response = await fetch(java + endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers, Signature: signature }, body,
    signal: AbortSignal.timeout(120000),
  });
  let text = await response.text();
  if (response.headers.get('Encrypted') === '1') {
    const [data, key] = text.split(',');
    if (!data || !key) throw Error(`${endpoint}: invalid encrypted response`);
    const decoded = RSA.decryptedString(pair, Buffer.from(key, 'base64').toString('hex'));
    const aesKey = Buffer.from(decoded.slice(0, 16).split('').reverse().join(''));
    const decipher = createDecipheriv('aes-128-ecb', aesKey, null);
    text = Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
  }
  return { http: response.status, response: JSON.parse(text) };
}

const yearBase = { year: '2024', date: '2024-01-01', time: '12:00:00', zone: '+08:00', lat: '39n54', lon: '116e28', jieqis: ['立春'] };
const lunarBase = { date: '1990-05-18', time: '23:30:00', zone: '+08:00', lat: '31n38', lon: '118e27', after23NewDay: 0, lateZiHourUseNextDay: 0, timeAlg: 1 };
const specifications = [];
if (unicodeCases) {
  for (const [id, value] of [
    ['fullwidth', '３.０'], ['arabic', '٣.٩'], ['mixed', '1.٥'], ['unicode-exponent', '３e０'],
  ]) specifications.push({ id: `unicode-time-alg-${id}`, group: 'unicode', endpoint: '/nongli/time', request: { ...lunarBase, timeAlg: value } });
  specifications.push({ id: 'unicode-after23-zero', group: 'unicode', endpoint: '/nongli/time', request: { ...lunarBase, timeAlg: 0, after23NewDay: '０.９', lateZiHourUseNextDay: 1 } });
  specifications.push({ id: 'unicode-late-zi-zero', group: 'unicode', endpoint: '/nongli/time', request: { ...lunarBase, timeAlg: 0, after23NewDay: 0, lateZiHourUseNextDay: '０.９' } });
  for (const [id, value] of [['fullwidth', '１.９'], ['arabic', '٣.０']]) {
    specifications.push({ id: `unicode-hsys-${id}`, group: 'unicode-year', endpoint: '/jieqi/year', request: { ...yearBase, seedOnly: false, hsys: value } });
  }
} else if (extraCases) {
  // Jackson produces BigInteger for the integer literals, but Double for
  // decimal/scientific literals, even when their decimal text is similar.
  for (const [id, literal] of [
    ['above-u64-three', '18446744073709551619'],
    ['negative-three', '-18446744073709551613'],
    ['u64-max', '18446744073709551615'],
    ['above-u64-one', '18446744073709551617'],
    ['decimal-double', '18446744073709551619.0'],
    ['exponent-double', '18446744073709551619e0'],
  ]) specifications.push({ id: `time-alg-${id}`, group: 'bigint', endpoint: '/nongli/time', request: { ...lunarBase, timeAlg: rawNumber(literal) } });
  specifications.push({ id: 'switch-after23-above-u64-one', group: 'bigint', endpoint: '/nongli/time', request: { ...lunarBase, timeAlg: 0, after23NewDay: rawNumber('18446744073709551617') } });
  specifications.push({ id: 'switch-late-zi-above-u64-one', group: 'bigint', endpoint: '/nongli/time', request: { ...lunarBase, timeAlg: 0, lateZiHourUseNextDay: rawNumber('18446744073709551617') } });
  for (const [id, value] of [
    ['one-double', rawNumber('1.0')], ['one-text', '1.0'],
    ['fraction-double', rawNumber('1.9')], ['fraction-text', '1.9'], ['named', 'porphyry'],
  ]) specifications.push({ id: `year-hsys-${id}`, group: 'year-integer', endpoint: '/jieqi/year', request: { ...yearBase, seedOnly: false, hsys: value } });
  specifications.push({ id: 'year-mixed-double', group: 'year-integer', endpoint: '/jieqi/year', request: { ...yearBase, seedOnly: false, timeAlg: rawNumber('3.0'), phaseType: rawNumber('1.0'), ad: 4294967297 } });
  specifications.push({ id: 'year-mixed-text', group: 'year-integer', endpoint: '/jieqi/year', request: { ...yearBase, seedOnly: false, timeAlg: '2.9', phaseType: '2.9', ad: '1.9' } });
  // 大雪 falls after 23:00 in this zone, so both integer switches affect the
  // selected chart's lunar data instead of being inert at midday.
  specifications.push({ id: 'year-after23-zero-double', group: 'year-integer', endpoint: '/jieqi/year', request: { ...yearBase, jieqis: ['大雪'], seedOnly: false, after23NewDay: rawNumber('0.0'), lateZiHourUseNextDay: 1 } });
  specifications.push({ id: 'year-late-zi-fraction-text', group: 'year-integer', endpoint: '/jieqi/year', request: { ...yearBase, jieqis: ['大雪'], seedOnly: false, after23NewDay: 0, lateZiHourUseNextDay: '0.9' } });
} else {
for (const [id, value] of [
  ['y', 'Y'], ['yes', 'YES'], ['numeric-two', 2], ['double-two', rawNumber('2.0')],
  ['false-spaced', ' false '], ['one-double', rawNumber('1.0')], ['one-decimal-text', '1.0'],
  ['on', 'on'], ['null', null],
]) specifications.push({ id: `seed-${id}`, group: 'seed', endpoint: '/jieqi/year', request: { ...yearBase, seedOnly: value } });
for (const [id, value] of [
  ['two', 2], ['two-double', rawNumber('2.0')], ['yes', 'YES'], ['y', 'Y'],
  ['one-double', rawNumber('1.0')], ['one-decimal-text', '1.0'], ['spaced', ' 1 '],
  ['true', true], ['false', false],
]) specifications.push({ id: `doubing-${id}`, group: 'doubing', endpoint: '/jieqi/year', request: { ...yearBase, seedOnly: false, doubingSu28: value } });
for (const [id, value] of [
  ['three-double', rawNumber('3.0')], ['three-decimal-text', '3.0'],
  ['fraction', rawNumber('3.9')], ['fraction-text', '3.9'],
  ['bool-true', true], ['hex-three', '0x3'],
  ['wrap-long', rawNumber('4294967299')], ['wrap-double', rawNumber('4294967299.0')],
  ['wrap-decimal-text', '4294967299.9'], ['wrap-scientific-text', '4.2949672999e9'],
]) specifications.push({ id: `time-alg-${id}`, group: 'integer', endpoint: '/nongli/time', request: { ...lunarBase, timeAlg: value } });
for (const [id, first, second] of [
  ['zero-double', rawNumber('0.0'), rawNumber('0.0')], ['zero-text', '0.0', '0.0'],
  ['fraction', rawNumber('0.9'), rawNumber('0.9')], ['fraction-text', '0.9', '0.9'],
  ['first-zero', rawNumber('0.0'), 1], ['second-zero', 0, rawNumber('0.0')],
  ['bool-false', false, false],
]) specifications.push({ id: `switch-${id}`, group: 'integer', endpoint: '/nongli/time', request: { ...lunarBase, after23NewDay: first, lateZiHourUseNextDay: second } });
}

const cases = [];
let errors = 0;
for (const spec of specifications) {
  const requestJson = bodyOf(spec.request);
  const result = await call(spec.endpoint, requestJson);
  if (result.http !== 200 || result.response.ResultCode !== 0 || !result.response.Result) {
    if (!additionalCases) throw Error(`${spec.id}: unexpected HTTP ${result.http} / ResultCode ${result.response.ResultCode}: ${JSON.stringify(result.response).slice(0, 500)}`);
    errors += 1;
  }
  cases.push(additionalCases
    ? { id: spec.id, group: spec.group, endpoint: spec.endpoint, requestJson, httpStatus: result.http, resultCode: result.response.ResultCode ?? null, response: result.response, expected: result.response.Result ?? null }
    : { id: spec.id, group: spec.group, endpoint: spec.endpoint, requestJson, expected: result.response.Result });
  console.log(`${spec.id}: HTTP ${result.http} / ResultCode ${result.response.ResultCode}`);
}
await writeFile(output, gzipSync(Buffer.from(JSON.stringify({
  meta: { reference: path.basename(reference), java, sourceHashes, runtimeJars,
    sourceBuildVerified: false, note: 'Installed Java and upstream Python source are fingerprinted separately; the running binary was not proven built from these source files.' },
  cases,
}) + '\n'), { level: 9, mtime: 0 }), { flag: 'wx' });
console.log(`Recorded ${cases.length} complete calendar coercion cases to ${output}`);
if (errors) process.exitCode = 1;
