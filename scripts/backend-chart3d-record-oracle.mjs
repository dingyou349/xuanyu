// Record an already-running Java Chart3DController without starting a service.
// The jar fingerprint identifies the runtime but does not by itself prove that
// the installed classes were compiled from the separately hashed source file.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createReferenceClient } from './audit/lib/reference-client.mjs';

const root = process.env.HOROSA_CHART3D_REFERENCE_ROOT || String.raw`C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c`;
const jar = process.env.HOROSA_CHART3D_REFERENCE_JAR;
if (!jar) throw Error('Set HOROSA_CHART3D_REFERENCE_JAR to the jar used by the already-running Java service');
const java = process.env.HOROSA_CHART3D_REFERENCE_JAVA || 'http://127.0.0.1:9999';
const call = await createReferenceClient(root, java);
const source = 'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/Chart3DController.java';
const hash = async file => createHash('sha256').update(await readFile(file)).digest('hex');
const base = { date:'2000-01-01', time:'12:00:00', zone:'+00:00', lat:'0n00', lon:'0e00' };
const inputs = [
  ['java-default', base],
  ['java-normalized-helio', { ...base, center:'  HELIO  ', includeMoon:'false', orbitSamples:'8.5' }],
  ['java-aspects', { ...base, orbitSamples:8, asporb:'8', aspects:['15','45','135'] }],
  ['java-aspects-json', { ...base, orbitSamples:8, asporb:0, aspects:'["0","90"]' }],
  ['java-aspects-json-null', { ...base, orbitSamples:8, aspects:'null' }],
  ['java-aspects-false', { ...base, orbitSamples:8, aspects:false }],
  ['java-aspects-zero', { ...base, orbitSamples:8, aspects:0 }],
  ['java-aspects-empty-object', { ...base, orbitSamples:8, aspects:{} }],
  ['java-aspects-object-keys', { ...base, orbitSamples:8, aspects:{'60':1,'90':1}, asporb:8 }],
  ['java-bce-ad', { ...base, date:'0044/03/15', zone:'+08:00', ad:-1, orbitSamples:8 }],
];
const cases = [];
for (const [id, params] of inputs) {
  const response = await call('/chart3d/state', params);
  if (response.status !== 200 || response.data.ResultCode !== 0 || !response.data.Result)
    throw Error(`${id}: reference failed ${response.status} ${JSON.stringify(response.data)}`);
  cases.push({ id, params, expected: response.data.Result });
  console.log(id);
}
const output = process.env.HOROSA_CHART3D_REFERENCE_OUTPUT || 'rust/horosa-western/test-data/backend-chart3d-java-candidate.json';
await writeFile(output, JSON.stringify({meta:{root,java,jar,jarSha256:await hash(jar),source,
  sourceSha256:await hash(path.join(root,source)),sourceBuildVerified:false},cases}) + '\n');
console.log('recorded',cases.length,'Java cases to',output);
