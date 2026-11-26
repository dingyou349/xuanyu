// Record the already-running Java controller; this script never starts it.
// The runtime jar and source are independently fingerprinted. The jar's
// relationship to the checked-out source is not asserted.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createReferenceClient } from './audit/lib/reference-client.mjs';

const root = process.env.HOROSA_PLANETARIUM_REFERENCE_ROOT || String.raw`C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c`;
const jar = process.env.HOROSA_PLANETARIUM_REFERENCE_JAR;
if (!jar) throw Error('Set HOROSA_PLANETARIUM_REFERENCE_JAR to the jar of the running Java service');
const java = process.env.HOROSA_PLANETARIUM_REFERENCE_JAVA || 'http://127.0.0.1:9999';
const output = process.env.HOROSA_PLANETARIUM_REFERENCE_OUTPUT || 'rust/horosa-western/test-data/backend-planetarium-state-java-candidate.json';
const hash = async file => createHash('sha256').update(await readFile(file)).digest('hex');
const sources = [
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/PlanetariumController.java',
  'astrostudysrv/boundless/src/main/java/boundless/spring/help/interceptor/TransData.java',
  'astrostudysrv/boundless/src/main/java/boundless/utility/ConvertUtility.java',
  'astropy/websrv/webplanetariumsrv.py',
];
const sourceSha256 = Object.fromEntries(await Promise.all(sources.map(async source => [source, await hash(path.join(root, source))])));
const jarSha256 = await hash(jar);
const call = await createReferenceClient(root, java);
const base = { date:'2026/10/17', time:'12:00:00', zone:'+08:00', lat:39.9, lon:116.4 };
const light = { starLimit:0, includeOverlays:false, includeTraditions:false };
const cases = [
  ['default-full-catalog', base, true],
  ['light', { ...base, ...light }, true],
  ['select-catalog-and-location', { ...base, starLimit:3, gpsLat:39.91, gpsLon:116.41, name:'北京', pos:'观测点' }, true],
  ['forced-sidereal-and-hsys', { ...base, ...light, zodiacal:1, siderealAyanamsa:'Lahiri', doubingSu28:3, hsys:0 }, true],
  ['south-and-coercions', { ...base, ...light, southchart:'YES', hsys:'3.8', ad:'invalid' }, true],
  ['bce-prefix', { ...base, ...light, date:'0044/03/15', time:'05:10:15', ad:-1 }, true],
  ['bce-already-negative', { ...base, ...light, date:'-0044/03/15', time:'05:10:15', ad:0 }, true],
  ['unlisted-python-options', { ...base, ...light, objlists:['Mars','Venus'], westNodeType:'true', trails:1, riseSet:1, includeOuter:0, trailDays:1, trailStep:3 }, true],
  ['controller-trail-defaults', { ...base, ...light, includeTrails:1, trailDays:1, trailStep:3 }, true],
  ['controller-rise-set', { ...base, ...light, includeRiseSet:'1' }, true],
  ['false-and-zero-layers', { ...base, starLimit:'2.9', includeOverlays:'false', includeTraditions:'0', includeTrails:'false', includeRiseSet:false }, true],
  ['unrecognized-booleans-use-default', { ...base, ...light, includeOverlays:'unknown', includeTraditions:'unknown', southchart:'unknown' }, true],
  ['lowercase-names', { ...base, starlimit:0, includeoverlays:false, includetraditions:false, includeset:1 }, true],
  ['missing-date', { time:base.time, zone:base.zone, lat:base.lat, lon:base.lon }, false],
  ['missing-time', { date:base.date, zone:base.zone, lat:base.lat, lon:base.lon }, false],
  ['missing-zone', { date:base.date, time:base.time, lat:base.lat, lon:base.lon }, false],
  ['missing-lat', { date:base.date, time:base.time, zone:base.zone, lon:base.lon }, false],
  ['missing-lon', { date:base.date, time:base.time, zone:base.zone, lat:base.lat }, false],
  ['null-required-date', { ...base, ...light, date:null }, false],
];
const recorded = [];
for (const [id, params, shouldSucceed] of cases) {
  const response = await call('/planetarium/state', params);
  const body = response.data;
  const ok = response.status === 200 && body?.ResultCode === 0 && body?.Result && !body.Result.err;
  if (Boolean(ok) !== shouldSucceed) throw Error(`${id}: unexpected reference result ${response.status} ${JSON.stringify(body).slice(0,1000)}`);
  if (ok && (body.Result.version !== 'planetarium-v1' || !body.Result.observer)) throw Error(`${id}: missing full planetarium state`);
  recorded.push({ id, params, httpStatus:response.status, ok:Boolean(ok), ...(ok ? { expected:body.Result } : { error:body }) });
  console.log(`${id}: ${ok ? 'success' : 'error'} (HTTP ${response.status})`);
}
await writeFile(output, JSON.stringify({ meta:{ root, java, jar, jarSha256, sourceSha256, sourceBuildVerified:false, volatileFields:['meta.timingMs.total'] }, cases:recorded }) + '\n', { flag:'wx' });
console.log(`Recorded ${recorded.length} Java cases to ${output}`);
