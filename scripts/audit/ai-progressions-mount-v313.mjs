// Compare the actual native progression facts used by AI mounting with the
// local reference service. All cases are synthetic and no model is called.
const base = { date: '1990/04/12', time: '08:30:00', zone: '+08:00', lat: 39.9, lon: 116.4,
  hsys: 1, zodiacal: 0, targetDate: '2026-10-19', targetTime: '12:00:00',
  minorVariant: 'synodic', orb: 1.5, tradition: false, predictive: false };
const cases = [base, { ...base, zone: '-05:00', lat: 40.71, lon: -74, zodiacal: 1,
  targetDate: '2041-07-22', targetTime: '06:30:00', minorVariant: 'sidereal' }];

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
    return;
  }
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual) || expected.length !== actual.length) {
      differences.push(`${path}: array length ${expected.length} != ${actual?.length}`); return;
    }
    expected.forEach((item, i) => compare(item, actual[i], `${path}[${i}]`, differences));
    return;
  }
  if (expected && typeof expected === 'object') {
    if (!actual || typeof actual !== 'object' || Array.isArray(actual)) { differences.push(`${path}: missing object`); return; }
    for (const key of Object.keys(expected)) compare(expected[key], actual[key], `${path}.${key}`, differences);
    for (const key of Object.keys(actual)) if (!Object.hasOwn(expected, key)) differences.push(`${path}.${key}: extra field`);
    return;
  }
  if (expected !== actual) differences.push(`${path}: ${JSON.stringify(expected)} != ${JSON.stringify(actual)}`);
}

for (const [index, params] of cases.entries()) {
  const expected = await post('http://127.0.0.1:8899/astroextra/progressions', params);
  const envelope = await post('http://127.0.0.1:8090/api/v1/predict/native',
    { endpoint: 'astro_predictive_native', method: 'progressions', params });
  if (Number(envelope.ResultCode) !== 0 || !envelope.Result) throw Error('Native calculation failed');
  const differences = [];
  compare(expected, envelope.Result, 'result', differences);
  if (differences.length) {
    console.error(`case ${index + 1}: ${differences.length} differences\n${differences.slice(0, 20).join('\n')}`);
    process.exitCode = 1;
  } else console.log(`case ${index + 1}: complete response matched (numeric tolerance 1e-8)`);
}
