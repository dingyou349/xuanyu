// Compare full responses for the harmonic and draconic auxiliary charts.
import { mkdir, writeFile } from 'node:fs/promises';

const build = await (await fetch('http://127.0.0.1:8004/build-info.json')).json();
if (build.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference build');
const base = { date: '1990/01/01', time: '12:04:00', zone: '+08:00', lat: '30n00', lon: '120e00', hsys: 1, zodiacal: 0, ad: 1, orb: 2 };
const cases = [
  { id: 'default', params: base },
  { id: 'classical', params: { ...base, hsys: 9, termsVariant: 1, triplicity: 'Ptolemaic', lotReversal: 0, sectBuffer: 'ptolemy5', orbs: { Venus: 7 }, orbScale: 0.75 } },
  { id: 'sidereal', params: { ...base, date: '1992/07/01', time: '08:35:12', zone: '-04:00', lat: '40n43', lon: '74w00', zodiacal: 1, siderealAyanamsa: 'lahiri' } },
  { id: 'topocentric', params: { ...base, topocentricMoon: true, westNodeType: 'true', hsys: 3 } },
];
async function post(url, params) {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(params), signal: AbortSignal.timeout(120000) });
  const body = await response.json();
  if (!response.ok) throw Error(`${url}: ${response.status} ${JSON.stringify(body)}`);
  return body;
}
function compare(expected, actual, path, differences) {
  if (typeof expected === 'number' && typeof actual === 'number') {
    if (!Number.isFinite(expected) || !Number.isFinite(actual) || Math.abs(expected - actual) > 0.0003) differences.push({ path, expected, actual });
  } else if (Array.isArray(expected) && Array.isArray(actual)) {
    if (expected.length !== actual.length) differences.push({ path: `${path}.length`, expected: expected.length, actual: actual.length });
    for (let i = 0; i < Math.min(expected.length, actual.length); i++) compare(expected[i], actual[i], `${path}[${i}]`, differences);
  } else if (expected && actual && typeof expected === 'object' && typeof actual === 'object' && !Array.isArray(expected) && !Array.isArray(actual)) {
    for (const [key, value] of Object.entries(expected)) {
      if (!(key in actual)) differences.push({ path: `${path}.${key}`, expected: 'present', actual: 'missing' });
      else compare(value, actual[key], `${path}.${key}`, differences);
    }
  } else if (JSON.stringify(expected) !== JSON.stringify(actual)) differences.push({ path, expected, actual });
}
const results = [];
for (const item of cases) for (const method of ['harmonic', 'draconic']) {
  const params = method === 'harmonic' ? { ...item.params, harmonic: 9 } : item.params;
  const expected = await post(`http://127.0.0.1:8899/astroextra/${method}`, params);
  const envelope = await post('http://127.0.0.1:8090/api/v1/predict/native', { endpoint: 'astro_predictive_native', method, params });
  if (!expected?.chart?.chart || !envelope.Result?.chart?.chart) throw Error(`Missing ${method} chart for ${item.id}`);
  const differences = [];
  compare(expected, envelope.Result, 'result', differences);
  const groups = {};
  for (const difference of differences) {
    const group = difference.path.replace(/^result\./, '').split(/[.[]/).slice(0, 3).join('.');
    groups[group] = (groups[group] || 0) + 1;
  }
  results.push({ id: `${item.id}-${method}`, params, differences });
  console.log(JSON.stringify({ id: `${item.id}-${method}`, groups, count: differences.length, examples: differences.slice(0, 8) }));
}
await mkdir('.artifacts/aux-harmonic-draconic-fields-v313', { recursive: true });
await writeFile('.artifacts/aux-harmonic-draconic-fields-v313/report.json', JSON.stringify({ sourceCommit: build.commit, tolerance: 0.0003, cases: results }, null, 2));
if (results.some(item => item.differences.length)) process.exitCode = 1;
