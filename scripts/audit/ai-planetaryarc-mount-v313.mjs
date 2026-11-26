// Compare the actual native planetary-arc data used by AI mounting with the
// reference service. Inputs are synthetic; no model or user chart is involved.
import { createReferenceClient } from './lib/reference-client.mjs';
const reference = await createReferenceClient('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const base = { date: '1990/04/12', time: '08:30:00', zone: '+08:00', dirZone: '+08:00',
  lat: 39.9, lon: 116.4, hsys: 1, zodiacal: 0, datetime: '2026-10-19 12:00:00',
  arcSource: 'Moon', asporb: 1, nodeRetrograde: false };
// The reference chart form sends minute-formatted `lat`/`lon` and retains the
// original decimal GPS values separately. Use the same source on both sides.
const cases = [base, { ...base, zone: '-05:00', dirZone: '-05:00', lat: '40n43', lon: '74w00', gpsLat: 40.71, gpsLon: -74,
  zodiacal: 1, siderealAyanamsa: 'lahiri', datetime: '2041-07-22 06:30:00', arcSource: 'Mars', asporb: 2,
  nodeRetrograde: true }];

async function post(url, body) {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(45000) });
  if (!response.ok) throw Error(`${url}: HTTP ${response.status}`);
  return response.json();
}
function compare(expected, actual, path, differences) {
  if (typeof expected === 'number' && typeof actual === 'number') {
    if (!Number.isFinite(expected) || !Number.isFinite(actual) || Math.abs(expected - actual) > 1e-8)
      differences.push(`${path}: ${expected} != ${actual}`);
  } else if (Array.isArray(expected)) {
    if (!Array.isArray(actual) || expected.length !== actual.length) {
      differences.push(`${path}: array length ${expected.length} != ${actual?.length}`); return;
    }
    expected.forEach((item, i) => compare(item, actual[i], `${path}[${i}]`, differences));
  } else if (expected && typeof expected === 'object') {
    if (!actual || typeof actual !== 'object' || Array.isArray(actual)) { differences.push(`${path}: missing object`); return; }
    for (const key of Object.keys(expected)) compare(expected[key], actual[key], `${path}.${key}`, differences);
    for (const key of Object.keys(actual)) if (!Object.hasOwn(expected, key)) differences.push(`${path}.${key}: extra field`);
  } else if (expected !== actual) differences.push(`${path}: ${JSON.stringify(expected)} != ${JSON.stringify(actual)}`);
}
for (const [index, params] of cases.entries()) {
  const { status, data: expected } = await reference('/predict/planetaryarc', params);
  const envelope = await post('http://127.0.0.1:8090/api/v1/predict/native',
    { endpoint: 'astro_predictive_native', method: 'planetary_arc', params });
  const referenceResult = expected.Result || expected;
  if (status !== 200 || !referenceResult.chart || Number(envelope.ResultCode) !== 0 || !envelope.Result)
    throw Error(`case ${index + 1}: calculation failed: ${JSON.stringify({ referenceKeys: Object.keys(expected), native: envelope.ResultCode })}`);
  const differences = [];
  compare(referenceResult, envelope.Result, 'result', differences);
  if (differences.length) {
    console.error(`case ${index + 1}: ${differences.length} differences\n${differences.slice(0, 25).join('\n')}`);
    process.exitCode = 1;
  } else console.log(`case ${index + 1}: complete response matched (numeric tolerance 1e-8)`);
}
