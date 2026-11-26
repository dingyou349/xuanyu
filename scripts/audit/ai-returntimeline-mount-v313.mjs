// Compare the complete twelve-year automatic-mount backend response.
const base = { date: '1990/04/12', time: '08:30:00', zone: '+08:00', lat: 39.9, lon: 116.4,
  hsys: 1, zodiacal: 0, startYear: 2026, count: 12 };
const cases = [base, { ...base, zone: '-05:00', lat: 40.71666666666667, lon: -74,
  zodiacal: 1, siderealAyanamsa: 'lahiri', westNodeType: 'true' }];
async function post(url, body) {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(180000) });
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
  const reference = await post('http://127.0.0.1:8899/astroextra/returns', params);
  const envelope = await post('http://127.0.0.1:8090/api/v1/predict/native',
    { endpoint: 'astro_predictive_native', method: 'returns', params });
  if (Number(envelope.ResultCode) !== 0 || !envelope.Result) throw Error(`Native case ${index + 1} failed`);
  const differences = [];
  compare(reference, envelope.Result, 'result', differences);
  if (differences.length) {
    console.error(`case ${index + 1}: ${differences.length} differences\n${differences.slice(0, 15).join('\n')}`);
    process.exitCode = 1;
  } else console.log(`case ${index + 1}: ${reference.rows?.length} complete rows matched (numeric tolerance 1e-8)`);
}
