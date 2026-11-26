// Recheck the small synthetic fixture used by the actual Uranian dial UI test.
// HOROSA_REFERENCE_ROOT must point to the reference source tree containing astrostudyui.
import { readFile } from 'node:fs/promises';
import { createReferenceClient } from './lib/reference-client.mjs';

const root = process.env.HOROSA_REFERENCE_ROOT;
if (!root) throw Error('Set HOROSA_REFERENCE_ROOT to the reference project directory');
const referenceFrontend = process.env.HOROSA_REFERENCE_FRONTEND || 'http://127.0.0.1:8004';
const localService = process.env.HOROSA_LOCAL_SERVICE || 'http://127.0.0.1:8096';
const buildResponse = await fetch(`${referenceFrontend}/build-info.json`);
if (!buildResponse.ok || (await buildResponse.json()).commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a')
  throw Error('Unexpected reference frontend build');
const reference = await createReferenceClient(root, process.env.HOROSA_REFERENCE_JAVA || 'http://127.0.0.1:9999',
  process.env.HOROSA_REFERENCE_PYTHON || 'http://127.0.0.1:8899');
const fixture = JSON.parse(await readFile(new URL('../../web/tests/uranian-overlay-reference-v313.json', import.meta.url), 'utf8'));
const tolerance = 1e-9;
let compared = 0, maxDelta = 0;

function sameValue(label, expected, actual) {
  if (typeof expected === 'number') {
    if (typeof actual !== 'number' || !Number.isFinite(actual)) throw Error(`${label}: missing numeric value`);
    const delta = Math.abs(expected - actual);
    if (delta > tolerance) throw Error(`${label}: ${expected} != ${actual} (difference ${delta})`);
    maxDelta = Math.max(maxDelta, delta); compared++;
  } else if (expected !== actual) throw Error(`${label}: ${String(expected)} != ${String(actual)}`);
}

function samePoints(label, expected, actual) {
  if (!Array.isArray(actual)) throw Error(`${label}: points missing`);
  const selected = new Set(expected.map(row => row.id));
  const found = actual.filter(row => selected.has(row.id));
  if (found.length !== expected.length || new Set(found.map(row => row.id)).size !== expected.length)
    throw Error(`${label}: point IDs missing or duplicated`);
  const byId = new Map(found.map(row => [row.id, row]));
  for (const row of expected) {
    const other = byId.get(row.id);
    sameValue(`${label}/${row.id}/lon`, row.lon, other.lon);
    if ('lonspeed' in row) sameValue(`${label}/${row.id}/lonspeed`, row.lonspeed, other.lonspeed);
  }
}

async function calculate(endpoint, operation, params) {
  const [expected, response] = await Promise.all([
    reference(endpoint, params),
    fetch(`${localService}/api/v1/pc/operations`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ version: 1, operation, params }), signal: AbortSignal.timeout(120000),
    }),
  ]);
  const local = await response.json();
  if (expected.status !== 200 || expected.data.ResultCode !== 0 || !response.ok || local.response?.ResultCode !== 0)
    throw Error(`${endpoint}: request failed`);
  return [expected.data.Result, local.response.Result];
}

for (const [name, sample] of Object.entries(fixture.people)) {
  const [referenceChart, localChart] = await calculate('/chart', 'astro.chart', { ...sample.params, guolaoLifeMode: 'asc' });
  const [referenceQuant, localQuant] = await calculate('/germany/midpoint', 'astro.germany', { ...sample.params, ...fixture.metadata.options });
  for (const [side, chart, quant] of [['reference', referenceChart, referenceQuant], ['local', localChart, localQuant]]) {
    samePoints(`${name}/${side}/chart`, sample.chart, chart.chart.objects);
    samePoints(`${name}/${side}/tnp`, sample.tnp, quant.tnp);
  }
}
for (const [name, sample] of Object.entries(fixture.davison)) {
  const params = { ...fixture.people.beijing.params, ...fixture.metadata.options, davison: fixture.people[name].params };
  const [referenceQuant, localQuant] = await calculate('/germany/midpoint', 'astro.germany', params);
  for (const [side, result] of [['reference', referenceQuant], ['local', localQuant]]) {
    const davison = result.davison;
    if (!davison) throw Error(`${name}/${side}: Davison missing`);
    for (const key of ['jd', 'utc', 'lat', 'lon']) sameValue(`${name}/${side}/${key}`, sample[key], davison[key]);
    for (const [id, value] of Object.entries(sample.angles)) sameValue(`${name}/${side}/angles/${id}`, value, davison.angles?.[id]);
    samePoints(`${name}/${side}/points`, sample.points, davison.points);
  }
}
console.log(JSON.stringify({ reference: '7d09acb4b75bd1312a312fbee168497a3f59d70a', tolerance, compared, maxDelta,
  davison: Object.fromEntries(Object.entries(fixture.davison).map(([name, d]) => [name, { utc: d.utc, lat: d.lat, lon: d.lon }])) }));
