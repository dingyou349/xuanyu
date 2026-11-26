// Record selected requests from the already-running reference Java HTTP
// service. No service is started, restarted or configured by this script.
// Credentials, headers and signatures are never written to the output.
import { createHash } from 'node:crypto';
import { existsSync, openSync, closeSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const root = realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const usage = 'Usage: node scripts/audit/record-reference-final-bff.mjs --output rust/horosa-contract/test-data/NEW-NAME.json.gz';
const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== '--output' || !args[1]) throw Error(usage);
const output = path.resolve(root, args[1]);
const allowedDir = realpathSync(path.join(root, 'rust/horosa-contract/test-data'));
if (realpathSync(path.dirname(output)) !== allowedDir || !output.endsWith('.json.gz')) {
  throw Error('Output must be a new .json.gz directly in rust/horosa-contract/test-data');
}
if (existsSync(output)) throw Error('Output already exists; choose a new name');

const reference = realpathSync(process.env.HOROSA_REFERENCE_ROOT || path.resolve(root,
  '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c'));
const origin = new URL(process.env.HOROSA_REFERENCE_JAVA || 'http://127.0.0.1:9999');
if (origin.protocol !== 'http:' || !/^(127(?:\.\d{1,3}){3}|\[::1\])$/.test(origin.hostname)
    || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
  throw Error('Reference Java must be an HTTP literal loopback origin without credentials or path');
}
const jar = process.env.HOROSA_REFERENCE_JAVA_ARTIFACT || String.raw`C:\Users\mi\AppData\Local\HorosaDesktop\embedded-runtime\89b68dde9e3daaf4a90e12d1de049a94311cf225\rt\bundle\astrostudyboot-exploded\BOOT-INF\lib\astrostudy-1.0.0.jar`;
const jars = path.dirname(jar);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hashFile = file => sha(readFileSync(file));
const sourcePaths = [
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/JdnController.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/JdnHelper.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/AstroExtraController.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/AstroHelper.java',
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/CalendarController.java',
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/CalendarHelper.java',
  'astrostudysrv/boundless/src/main/java/boundless/utility/DateTimeUtility.java',
  'astrostudysrv/boundless/src/main/java/boundless/utility/ConvertUtility.java',
  'astrostudysrv/boundless/src/main/java/boundless/utility/StringUtility.java',
  'astrostudysrv/boundless/src/main/java/boundless/spring/help/interceptor/TransData.java',
  'astropy/websrv/webjdn.py', 'astropy/websrv/webastroextrasrv.py',
  'flatlib-ctrad2/flatlib/datetime.py',
];
const sourceHashes = Object.fromEntries(sourcePaths.map(file => [file, hashFile(path.join(reference, file))]));
const runtimeJars = Object.fromEntries(['astrostudy-1.0.0.jar', 'astrostudycn-1.0.0.jar', 'boundless-1.2.1.2.jar']
  .map(file => [file, hashFile(path.join(jars, file))]));
if (path.basename(jar) !== 'astrostudy-1.0.0.jar' || hashFile(jar) !== runtimeJars['astrostudy-1.0.0.jar']) {
  throw Error('HOROSA_REFERENCE_JAVA_ARTIFACT must identify astrostudy-1.0.0.jar');
}

const pcFile = path.join(root, 'rust/server-rs/tests/endpoints/pc-operations.json.gz');
const calendarFile = path.join(root, 'rust/server-rs/tests/goldens/calendar.json.gz');
const mapperFile = path.join(root, 'backend/src/main/java/com/horosa/mobile/ModuleArguments.java');
const pcHash = hashFile(pcFile), calendarHash = hashFile(calendarFile), mapperHash = hashFile(mapperFile);
if (pcHash !== '2bc380ef3334eebc32db9a3f0cd2b7f25f5a1090c376e79699164253ecfde110'
    || calendarHash !== 'f94dd23e08d5b0196803012f3243f637890a03c5ab24a547ea023b02b1ff39c6'
    || mapperHash !== '8da492d0243ca84e4292ad1dfbcc84be768affb3735055f97ce75f6bf17f34f7') {
  throw Error('A frozen input fixture or calendar mapper changed; re-review before recording');
}
const pc = JSON.parse(gunzipSync(readFileSync(pcFile)));
const oldCalendar = JSON.parse(gunzipSync(readFileSync(calendarFile)));
const cases = [
  { id:'D1', endpoint:'/jdn/date', params:{jdn:2451545,zone:'+00:00'} },
  { id:'D2', endpoint:'/jdn/date', params:{jdn:'2451545',zone:'+00:00'} },
  { id:'D3', endpoint:'/jdn/date', params:{JDN:2451545,ZONE:'+00:00'} },
  { id:'D4', endpoint:'/jdn/date', params:{JDN:'2451545',ZONE:'+00:00'} },
  { id:'D5', endpoint:'/jdn/date', params:{jdn:'2299160',zone:'+00:00'} },
  { id:'D6', endpoint:'/jdn/date?JDN=2451545&ZONE=%2B00%3A00', params:{} },
  { id:'N1', endpoint:'/jdn/num', params:{date:'2000-01-01',time:'12:00:00',zone:'+00:00'} },
  { id:'N2', endpoint:'/jdn/num', params:{date:'2000-01-01',zone:'+00:00'} },
  { id:'N3', endpoint:'/jdn/num', params:{date:'2000-01-01 12:00:00',time:'06:00:00',zone:'+00:00'} },
  { id:'N4', endpoint:'/jdn/num', params:{date:'2000/01/01',time:'12:00:00',zone:'+00:00'} },
  { id:'N5', endpoint:'/jdn/num', params:{date:'2000-01-01',time:'12:00:00',zone:'8'} },
  { id:'N6', endpoint:'/jdn/num', params:{date:'2000-01-01',time:'12:00:00',zone:'+08:00:30'} },
  { id:'N7', endpoint:'/jdn/num', params:{date:'-12998-12-29',time:'18:49:00',zone:'+08:00'} },
].map(item => ({ ...item, group:'jdn-synthetic' }));
const analyses = pc.cases.filter(row => row.request?.body?.operation === 'astro.analysis');
if (analyses.length !== 9 || new Set(analyses.map(row => row.id)).size !== 9) throw Error('Expected nine distinct old PC analysis cases');
for (const row of analyses) {
  cases.push({ id:row.id, group:'pc-analysis', endpoint:'/astroextra/analysis',
    params:row.request.body.params, originalRequest:row.request.body,
    provenance:'Old PC params sent unchanged to Java; not an outer PC BFF execution' });
}

function direction(value, latitude) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw Error('Invalid calendar coordinate');
  const minutes = Math.round(Math.abs(value) * 60);
  return `${Math.floor(minutes / 60)}${latitude ? value < 0 ? 's' : 'n' : value < 0 ? 'w' : 'e'}${String(minutes % 60).padStart(2,'0')}`;
}
for (const id of ['b21','b22','b23']) {
  const rows = oldCalendar.cases.filter(row => row.id === id);
  if (rows.length !== 1 || rows[0].request.kind !== 'calendar') throw Error(`Unexpected old calendar case ${id}`);
  const originalRequest = rows[0].request;
  const p = originalRequest.params;
  if (p.options && Object.keys(p.options).length) throw Error(`Calendar options changed for ${id}`);
  // ModuleArguments.common, current source hash fixed above. Calendar has no
  // options; /calendar/month mapping is in cloud-node catalog/modules.ts.
  const params = { date:p.date, time:p.time, zone:p.zone,
    lat:direction(p.latitude,true), lon:direction(p.longitude,false),
    gender:p.gender === 'male', hsys:p.hsys ?? 0, zodiacal:p.zodiacal ?? 0, ad:1 };
  cases.push({ id, group:'calendar-bff-mapped', endpoint:'/calendar/month', params,
    originalRequest, provenance:'Reconstructed ModuleArguments input, then Java HTTP; not outer BFF execution' });
}
if (cases.length !== 25) throw Error(`Expected 25 cases; got ${cases.length}`);

const ui = path.join(reference, 'astrostudyui/src');
const constants = readFileSync(path.join(ui, 'utils/constants.js'), 'utf8');
const setting = name => {
  const value = new RegExp(`export const ${name} = ['"]([^'"]+)`).exec(constants)?.[1];
  if (!value) throw Error(`Missing reference setting ${name}`);
  return value;
};
const bundle = await build({ stdin:{ contents:`export { decryptRSA } from ${JSON.stringify(path.join(ui,'utils/rsahelper'))};`,
  resolveDir:ui, sourcefile:'reference-final-recorder.js' }, bundle:true, platform:'node', format:'cjs', write:false, logLevel:'silent' });
const mod = new Module(path.join(root,'reference-final-recorder.cjs'));
mod.filename = path.join(root,'reference-final-recorder.cjs');
mod.paths = Module._nodeModulePaths(root);
mod._compile(bundle.outputFiles[0].text, mod.filename);
const channel = setting('ClientChannel'), app = setting('ClientApp'), version = setting('ClientVer');
const key = setting('SignatureKey');

// Reserve before any request: even a partial or failed run cannot overwrite an
// older observation. Each failure remains in the artifact and yields exit 1.
const fd = openSync(output, 'wx');
let faults = 0;
try {
  for (const item of cases) {
    const requestJson = JSON.stringify(item.params);
    const signature = sha(Buffer.from(key + channel + app + version + requestJson));
    item.requestJson = requestJson;
    try {
      const response = await fetch(origin.origin + item.endpoint, {
        method:'POST', redirect:'manual', signal:AbortSignal.timeout(120000), body:requestJson,
        headers:{ 'Content-Type':'application/json; charset=UTF-8', Token:'',
          ClientChannel:channel, ClientApp:app, ClientVer:version, Signature:signature },
      });
      item.httpStatus = response.status;
      item.encrypted = response.headers.get('Encrypted') === '1';
      item.rawResponse = await response.text();
      try {
        item.decodedJson = item.encrypted ? mod.exports.decryptRSA(item.rawResponse) : item.rawResponse;
        item.decodedResponse = JSON.parse(item.decodedJson);
        item.hasResult = Object.prototype.hasOwnProperty.call(item.decodedResponse, 'Result');
        if (item.hasResult) item.decodedResult = item.decodedResponse.Result;
        if (typeof item.decodedResponse.ResultCode !== 'number') {
          item.protocolError = 'Decoded response lacks numeric ResultCode';
          faults++;
        }
      } catch (error) {
        item.protocolError = `Response decode failed: ${String(error)}`;
        faults++;
      }
      console.log(`${item.group}/${item.id}: HTTP ${item.httpStatus}${item.protocolError ? ' decode-error' : ` ResultCode ${item.decodedResponse.ResultCode}`}`);
    } catch (error) {
      item.transportError = String(error);
      faults++;
      console.log(`${item.group}/${item.id}: transport-error`);
    }
  }
} finally {
  const data = { meta:{
    createdUtc:new Date().toISOString(), endpoint:origin.origin,
    source:'Installed Java HTTP with configured backend; decoded full responses',
    scope:'13 synthetic JDN, 9 original PC analysis params, 3 reconstructed calendar mapper inputs; no outer PC BFF',
    sourceBuildVerified:false,
    note:'Installed Java jars, reference source tree and configured Python service are not proven to be the same build.',
    reference:path.basename(reference), sourceHashes, runtimeJars,
    runtimeArtifact:{file:path.basename(jar),sha256:hashFile(jar)},
    suppliedProcessId:process.env.HOROSA_REFERENCE_JAVA_PID || null,
    recorderSha256:hashFile(fileURLToPath(import.meta.url)),
    inputHashes:{'pc-operations.json.gz':pcHash,'calendar.json.gz':calendarHash,'ModuleArguments.java':mapperHash,
      'modules.ts':hashFile(path.join(root,'backend/cloud-node/src/catalog/modules.ts'))},
    caseCount:cases.length, faults,
  }, cases };
  writeFileSync(fd, gzipSync(Buffer.from(JSON.stringify(data)+'\n'), {level:9,mtime:0}));
  closeSync(fd);
}
console.log(`Recorded ${cases.length} observations, ${faults} transport/protocol faults, to ${output}`);
if (faults) process.exitCode = 1;
