// Record complete responses from the already-running installed Java
// PredictiveController and its configured Python engine. Synthetic requests
// are sent serially, and no service is started or configured by this script.
import { createHash, createDecipheriv } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (args.length !== 0 && (args.length !== 2 || args[0] !== '--output')) {
  throw Error('Usage: node scripts/backend-predictive-java-record-oracle.mjs [--output path]');
}
const output = path.resolve(args[1] || path.join(root, 'rust/horosa-contract/test-data/backend-predictive-java-original.json.gz'));
const relativeOutput = path.relative(root, output);
if (!relativeOutput || relativeOutput.startsWith('..') || path.isAbsolute(relativeOutput)) {
  throw Error('Output must be inside this workspace');
}
if (existsSync(output)) throw Error(`Output already exists: ${output}`);

const reference = process.env.HOROSA_REFERENCE_ROOT || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const endpoint = process.env.HOROSA_REFERENCE_JAVA || 'http://127.0.0.1:9999';
const jars = process.env.HOROSA_REFERENCE_JAR_DIR || String.raw`C:\Users\mi\AppData\Local\HorosaDesktop\embedded-runtime\89b68dde9e3daaf4a90e12d1de049a94311cf225\rt\bundle\astrostudyboot-exploded\BOOT-INF\lib`;
const sourcePaths = [
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/PredictiveController.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/AstroHelper.java',
  'astrostudysrv/basecomm/src/main/java/spacex/basecomm/constants/PdWire.java',
  'astrostudysrv/basecomm/src/main/java/spacex/basecomm/constants/RuntimeWire.java',
  'astrostudysrv/boundless/src/main/java/boundless/utility/JsonUtility.java',
  'astrostudysrv/boundless/src/main/java/boundless/utility/ConvertUtility.java',
  'astrostudysrv/boundless/src/main/java/boundless/utility/ByteUtility.java',
  'astrostudysrv/boundless/src/main/java/boundless/spring/help/interceptor/TransData.java',
  'astropy/websrv/webpredictsrv.py',
  'astropy/astrostudy/perpredict.py',
  'astropy/astrostudy/solararc.py',
  'astropy/astrostudy/perchart.py',
  'flatlib-ctrad2/flatlib/datetime.py',
  'flatlib-ctrad2/flatlib/ephem/swe.py',
];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const sourceHashes = Object.fromEntries(sourcePaths.map(file => [file, sha(readFileSync(path.join(reference, file)))]));
const runtimeJars = Object.fromEntries(['astrostudy-1.0.0.jar', 'basecomm-1.1.1.jar', 'boundless-1.2.1.2.jar']
  .map(file => [file, sha(readFileSync(path.join(jars, file)))]));
const constants = readFileSync(path.join(reference, 'astrostudyui/src/utils/constants.js'), 'utf8');
const constant = key => {
  const result = constants.match(new RegExp(`export const ${key} = ['"]([^'"]+)`))?.[1];
  if (!result) throw Error(`Missing reference protocol constant ${key}`);
  return result;
};
const rsaSource = readFileSync(path.join(reference, 'astrostudyui/src/utils/rsahelper.js'), 'utf8');
const modulus = rsaSource.match(/let modulus="([A-Fa-f0-9]+)"/)?.[1];
if (!modulus) throw Error('Reference RSA modulus missing');
const require = createRequire(path.join(reference, 'astrostudyui/package.json'));
const RSA = require('js-rsa');
const pair = new RSA.RSAKeyPair('10001', '10001', modulus, 2048);
const headers = { ClientChannel: constant('ClientChannel'), ClientApp: constant('ClientApp'), ClientVer: constant('ClientVer') };
const signatureKey = constant('SignatureKey');

const base = { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' };
const cases = [];
function add(method, id, changes = {}, omitted = []) {
  const request = { ...base, ...changes };
  for (const key of omitted) delete request[key];
  cases.push({ method, id: `${method}-${id}`, request });
}
for (const method of ['profection', 'solararc']) {
  add(method, 'missing-datetime');
  add(method, 'null-datetime', { datetime: null });
  add(method, 'empty-datetime', { datetime: '' });
  add(method, 'date-only', { datetime: '2026-10-29' });
  add(method, 'full-datetime', { datetime: '2026-10-29 12:34:56', dirZone: '-05:30' });
  add(method, 'java-coercions', { datetime: '2026-10-29 12:34:56', hsys: '1.9', asporb: '2.5', nodeRetrograde: 'YES' });
  add(method, 'coercion-defaults', { datetime: '2026-10-29', hsys: 'porphyry', asporb: 'invalid', nodeRetrograde: 2, dirZone: '' });
  add(method, 'ignored-gps', { datetime: '2026-10-29', gpsLat: 91, gpsLon: 181, unknownSetting: 'ignored' });
  add(method, 'bce-era', { date: '0044/03/15', ad: 0, datetime: '0020/03/15 12:00:00' });
  add(method, 'sidereal-classical', { datetime: '2026-10-29 10:11:12', zodiacal: 1, siderealAyanamsa: 'lahiri',
    termsVariant: 1, triplicity: 'Ptolemaic', orbSystem: 'wholeSign', luminaryOrbBonus: 20, southchart: 'YES' });
}
for (const key of ['date', 'time', 'zone', 'lat', 'lon']) {
  add('profection', `missing-${key}`, { datetime: '2026-10-29' }, [key]);
}

for (const item of cases) {
  const requestJson = JSON.stringify(item.request);
  const signature = sha(signatureKey + headers.ClientChannel + headers.ClientApp + headers.ClientVer + requestJson);
  const response = await fetch(`${endpoint}/predict/${item.method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers, Signature: signature }, body: requestJson,
    signal: AbortSignal.timeout(120000),
  });
  let responseJson = await response.text();
  if (response.headers.get('Encrypted') === '1') {
    const [data, key] = responseJson.split(',');
    if (!data || !key) throw Error(`${item.id}: invalid encrypted response`);
    const decoded = RSA.decryptedString(pair, Buffer.from(key, 'base64').toString('hex'));
    const aesKey = Buffer.from(decoded.slice(0, 16).split('').reverse().join(''));
    const decipher = createDecipheriv('aes-128-ecb', aesKey, null);
    responseJson = Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
  }
  const decoded = JSON.parse(responseJson);
  if (typeof decoded.ResultCode !== 'number') throw Error(`${item.id}: missing Java ResultCode`);
  const ok = response.ok && decoded.ResultCode === 0;
  if (ok && !Object.hasOwn(decoded, 'Result')) throw Error(`${item.id}: source success lacks Result`);
  Object.assign(item, { requestJson, httpStatus: response.status, ok, response: decoded });
  delete item.request;
  console.log(`${item.id}: HTTP ${response.status} / ResultCode ${decoded.ResultCode}`);
}

const fixture = { meta: {
  source: 'Installed Java PredictiveController and its configured Python engine; complete decoded responses',
  reference: path.basename(reference), endpoint, sourceHashes, runtimeJars,
  recorderSha256: sha(readFileSync(fileURLToPath(import.meta.url))), sourceBuildVerified: false,
  note: 'The installed jars, source tree, and configured Python engine are not proven to be the same build.',
}, cases };
writeFileSync(output, gzipSync(Buffer.from(JSON.stringify(fixture) + '\n'), { level: 9, mtime: 0 }), { flag: 'wx' });
console.log(`Recorded ${cases.length} predictive cases to ${output}`);
