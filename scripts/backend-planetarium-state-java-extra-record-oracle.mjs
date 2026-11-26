// Additional boundary cases, recorded separately so the original 19-case
// candidate and its reproducible recorder remain unchanged.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createReferenceClient } from './audit/lib/reference-client.mjs';

const root = process.env.HOROSA_PLANETARIUM_REFERENCE_ROOT || String.raw`C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c`;
const jar = process.env.HOROSA_PLANETARIUM_REFERENCE_JAR;
if (!jar) throw Error('Set HOROSA_PLANETARIUM_REFERENCE_JAR to the jar of the running Java service');
const java = process.env.HOROSA_PLANETARIUM_REFERENCE_JAVA || 'http://127.0.0.1:9999';
const output = process.env.HOROSA_PLANETARIUM_EXTRA_OUTPUT || 'rust/horosa-western/test-data/backend-planetarium-state-java-extra-candidate.json';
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
const base = { date:'2026/10/17', time:'12:00:00', zone:'+10:00', lat:-33.8688, lon:151.2093, starLimit:0, includeOverlays:false, includeTraditions:false };
const cases = [
  ['south-false', { ...base, southchart:false }],
  ['south-true', { ...base, southchart:true }],
  ['south-on', { ...base, southchart:'ON' }],
  ['south-unrecognized-default', { ...base, southchart:'unknown' }],
  ['decimal-integer-gate', { ...base, includeRiseSet:'1.9' }],
  ['boolean-text-is-not-integer', { ...base, includeRiseSet:'true', includeTrails:'true' }],
  ['integer-low-32-bits', { ...base, starLimit:'4294967298', hsys:'4294967297', ad:'4294967297' }],
  ['hex-integer', { ...base, starLimit:'0x03', hsys:'0x03' }],
  ['invalid-integer-and-bool-fallbacks', { ...base, hsys:' invalid ', includeOverlays:'OFF', includeTraditions:'NO' }],
  ['null-optional-uses-default', { ...base, includeOverlays:null, includeTraditions:null }],
];
const recorded = [];
for (const [id, params] of cases) {
  const response = await call('/planetarium/state', params);
  const result = response.data?.Result;
  if (response.status !== 200 || response.data?.ResultCode !== 0 || !result || result.err || result.version !== 'planetarium-v1')
    throw Error(`${id}: unexpected reference result ${response.status} ${JSON.stringify(response.data).slice(0,1000)}`);
  recorded.push({ id, params, httpStatus:response.status, ok:true, expected:result });
  console.log(`${id}: success (HTTP ${response.status})`);
}
await writeFile(output, JSON.stringify({ meta:{ root, java, jar, jarSha256, sourceSha256, sourceBuildVerified:false, volatileFields:['meta.timingMs.total'] }, cases:recorded }) + '\n', { flag:'wx' });
console.log(`Recorded ${recorded.length} additional Java cases to ${output}`);
