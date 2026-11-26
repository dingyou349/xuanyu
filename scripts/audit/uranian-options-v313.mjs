// Compare representative Uranian dial requests with the installed 3.13 service.
// HOROSA_REFERENCE_ROOT points at the reference source tree containing astrostudyui.
import { createReferenceClient, exactDifferences } from './lib/reference-client.mjs';

const root = process.env.HOROSA_REFERENCE_ROOT;
if (!root) throw Error('Set HOROSA_REFERENCE_ROOT to the reference project directory');
const referenceFrontend = process.env.HOROSA_REFERENCE_FRONTEND || 'http://127.0.0.1:8004';
const referenceJava = process.env.HOROSA_REFERENCE_JAVA || 'http://127.0.0.1:9999';
const referencePython = process.env.HOROSA_REFERENCE_PYTHON || 'http://127.0.0.1:8899';
const localService = process.env.HOROSA_LOCAL_SERVICE || 'http://127.0.0.1:8096';
const expectedCommit = '7d09acb4b75bd1312a312fbee168497a3f59d70a';
const buildResponse = await fetch(`${referenceFrontend}/build-info.json`);
if (!buildResponse.ok || (await buildResponse.json()).commit !== expectedCommit) {
  throw Error('Unexpected reference frontend build');
}
const reference = await createReferenceClient(root, referenceJava, referencePython);
const base = { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00', hsys: 1, zodiacal: 0, gender: true };
const cases = [
  { id: 'classic', school: 'classic', orb: 1, personalOrb: 1, frames: true, declination: true },
  { id: 'pure', school: 'pure', orb: 0.5, personalOrb: 1, frames: false, declination: true },
  { id: 'uranian-strict', school: 'uranian', orb: 1, personalOrb: 1.5, frames: true, declination: true, strictFactors: true },
  { id: 'cosmo', school: 'cosmo', orb: 1.5, personalOrb: 5, frames: false, declination: true },
];
let failed = false;
for (const { id, ...options } of cases) {
  const params = { ...base, ...options };
  const [expected, response] = await Promise.all([
    reference('/germany/midpoint', params),
    fetch(`${localService}/api/v1/pc/operations`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ version: 1, operation: 'astro.germany', params }), signal: AbortSignal.timeout(120000),
    }),
  ]);
  const actual = await response.json();
  if (expected.status !== 200 || expected.data.ResultCode !== 0 || !response.ok || actual.response?.ResultCode !== 0) {
    throw Error(`${id}: request failed`);
  }
  const left = expected.data.Result, right = actual.response.Result;
  const differences = Object.fromEntries(['tnp', 'midpoints', 'declination', 'houseFrames']
    .map(field => [field, exactDifferences(left[field], right[field], 5)]));
  const valid = Array.isArray(right.tnp) && right.tnp.every(point => point && typeof point.id === 'string' && Number.isFinite(point.lon)) &&
    Array.isArray(right.midpoints) && right.declination && right.declination.decls &&
    typeof right.declination.decls === 'object' && !Array.isArray(right.declination.decls) &&
    Object.values(right.declination.decls).every(Number.isFinite) &&
    [right.declination.parallel, right.declination.contraParallel].every(rows => Array.isArray(rows) && rows.every(row =>
      typeof row.a === 'string' && typeof row.b === 'string' && [row.decA, row.decB, row.delta].every(Number.isFinite)));
  if (!valid || Object.values(differences).some(diff => diff.count)) failed = true;
  console.log(JSON.stringify({ id, options, valid, differences }));
}
if (failed) process.exitCode = 1;
