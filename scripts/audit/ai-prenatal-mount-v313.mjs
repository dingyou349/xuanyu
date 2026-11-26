// Compare prenatal event and the independently recalculated chart's objects.
import { createReferenceClient } from './lib/reference-client.mjs';
const root = 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const reference = await createReferenceClient(root, 'http://127.0.0.1:9999', 'http://127.0.0.1:8899');
const base = { date: '1990/04/12', time: '08:30:00', zone: '+08:00', lat: '39n54', lon: '116e24',
  ad: 1, hsys: 1, zodiacal: 0 };
const cases = [base, { ...base, zone: '-05:00', lat: '40n43', lon: '74w00', zodiacal: 1,
  siderealAyanamsa: 'lahiri', westNodeType: 'true' }];
async function post(url, body) {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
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
  const refEvent = await reference('/astroextra/prenatal_syzygy', params, true);
  const localEvent = await post('http://127.0.0.1:8090/api/v1/predict/native',
    { endpoint: 'astro_predictive_native', method: 'prenatal_syzygy', params });
  if (refEvent.status !== 200 || Number(localEvent.ResultCode) !== 0) throw Error(`Case ${index + 1}: event failed`);
  const event = refEvent.data.Result ?? refEvent.data;
  const chartParams = { ...params, date: event.date.replace(/-/g, '/'), time: event.time, tradition: false, predictive: false };
  const refChart = await reference('/chart', chartParams);
  const localChart = await post('http://127.0.0.1:8090/api/v1/pc/operations',
    { version: 1, operation: 'astro.chart', params: chartParams });
  if (refChart.status !== 200 || Number(refChart.data.ResultCode) !== 0 || Number(localChart.response?.ResultCode) !== 0)
    throw Error(`Case ${index + 1}: derived chart failed`);
  const differences = [];
  compare(event, localEvent.Result, 'event', differences);
  compare(refChart.data.Result.chart.objects, localChart.response.Result.chart.objects, 'chart.objects', differences);
  if (differences.length) {
    console.error(`case ${index + 1}: ${differences.length} differences\n${differences.slice(0, 15).join('\n')}`);
    process.exitCode = 1;
  } else console.log(`case ${index + 1}: complete event and ${refChart.data.Result.chart.objects.length} derived objects matched (numeric tolerance 1e-8)`);
}
