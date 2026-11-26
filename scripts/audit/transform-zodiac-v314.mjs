// Full synthetic reference payloads through the actual Rust and gateway ports.
// Usage: node scripts/audit/transform-zodiac-v314.mjs [rust-origin] [gateway-origin]
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const root = new URL('../../', import.meta.url);
const referenceRoot = process.env.HOROSA_REFERENCE_ROOT ||
  'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const origins = process.argv.slice(2).length ? process.argv.slice(2) :
  ['http://127.0.0.1:18091', 'http://127.0.0.1:18092'];
const transform = JSON.parse(await readFile(new URL('rust/horosa-western/test-data/transform-v314.json', root)));
const zodiac = JSON.parse(await readFile(new URL('rust/horosa-western/test-data/zodiac-systems-v314.json', root)));
for (const [file, expected] of Object.entries(transform.sourceSha256)) {
  const digest = createHash('sha256').update(await readFile(path.join(referenceRoot, file))).digest('hex');
  if (digest !== expected || zodiac.sourceSha256[file] !== expected) throw Error(`Reference source changed: ${file}`);
}
const transformNames = ['north-inverted', 'south-nodeHouses', 'sidereal-novien-classic',
  'sunshine-17-geodeticLong', 'fortune-houses-geodeticLong', 'calibrated-persona', 'bce-persona', 'polar-epoch'];
const zodiacNames = ['z14', 'sidereal', 'modern', 'bce'];
const cases = [...transform.cases.filter(c => transformNames.includes(c.name)).map(c => ({...c, method:'transformchart'})),
  ...zodiac.cases.filter(c => zodiacNames.includes(c.name)).map(c => ({...c, method:'zodiacsystems'}))];
function compare(expected, actual, pointer = '') {
  if (typeof expected === 'number') {
    if (typeof actual !== 'number' || Math.abs(expected - actual) >= 1e-6)
      throw Error(`${pointer}: ${actual} != ${expected}`);
  } else if (Array.isArray(expected)) {
    if (!Array.isArray(actual) || actual.length !== expected.length) throw Error(`${pointer}: row count`);
    const ids = expected.map(row => row?.id);
    const unique = ids.length > 0 && ids.every(id => typeof id === 'string') && new Set(ids).size === ids.length;
    for (const [i, row] of expected.entries()) {
      const current = unique && !['/positions','/rows','/around','/year'].includes(pointer)
        ? actual.find(value => value?.id === row.id) : actual[i];
      compare(row, current, `${pointer}/${i}`);
    }
  } else if (expected && typeof expected === 'object') {
    if (!actual || typeof actual !== 'object') throw Error(`${pointer}: missing object`);
    for (const [key, value] of Object.entries(expected)) compare(value, actual[key], `${pointer}/${key}`);
  } else if (expected !== actual) throw Error(`${pointer}: ${JSON.stringify(actual)} != ${JSON.stringify(expected)}`);
}

const rows = [];
for (const origin of origins) {
  for (const item of cases) {
    const started = performance.now();
    const response = await fetch(`${origin}/api/v1/predict/native`, {method:'POST',
      headers:{'content-type':'application/json'},
      body:JSON.stringify({endpoint:'astro_predictive_native',method:item.method,params:item.params}),
      signal:AbortSignal.timeout(120000)});
    const body = await response.json();
    if (!response.ok || body.ResultCode !== 0) throw Error(`${origin} ${item.name}: ${JSON.stringify(body)}`);
    compare(item.result,body.Result);
    if (item.result.momentFailed && ('chart' in body.Result || 'positions' in body.Result || 'moment' in body.Result))
      throw Error(`${item.name}: placeholder result on unavailable moment`);
    const row = {origin,name:item.name,method:item.method,status:response.status,
      milliseconds:Math.round(performance.now()-started),referenceMatched:true};
    rows.push(row); console.log(JSON.stringify(row));
  }
}
const output = new URL('target/.v314-ui-preview/transform-zodiac-http-report.json',root);
await mkdir(new URL('.',output),{recursive:true});
await writeFile(output,JSON.stringify({source:transform.source,sourceSha256:transform.sourceSha256,rows},null,2)+'\n');
