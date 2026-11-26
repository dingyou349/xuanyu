// Compare the reference's complete divisional response fields with the native result.
import { mkdir, writeFile } from 'node:fs/promises';

const ref = 'http://127.0.0.1:8899';
const native = 'http://127.0.0.1:8090';
const build = await (await fetch('http://127.0.0.1:8004/build-info.json')).json();
if (build.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference build');
const base = { date: '1990/01/01', time: '12:04:00', zone: '+08:00', lat: '30n00', lon: '120e00', hsys: 1, zodiacal: 0, ad: 1 };
const inputs = [
  { id: 'hangzhou-default', params: base },
  { id: 'hangzhou-ptolemy', params: { ...base, hsys: 9, termsVariant: 1, triplicity: 'Ptolemaic', lotReversal: 0, sectBuffer: 'ptolemy5', lotsDocReverse: 1, orbs: { Venus: 7 } } },
  { id: 'beijing', params: { ...base, date: '1987/03/15', time: '12:00:00', lat: '39n54', lon: '116e24', hsys: 3 } },
  { id: 'new-york-sidereal', params: { ...base, date: '1992/07/01', time: '08:35:12', zone: '-04:00', lat: '40n43', lon: '74w00', zodiacal: 1, siderealAyanamsa: 'lahiri' } },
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
    return;
  }
  if (Array.isArray(expected) && Array.isArray(actual)) {
    if (expected.length !== actual.length) differences.push({ path: `${path}.length`, expected: expected.length, actual: actual.length });
    for (let i = 0; i < Math.min(expected.length, actual.length); i++) compare(expected[i], actual[i], `${path}[${i}]`, differences);
    return;
  }
  if (expected && actual && typeof expected === 'object' && typeof actual === 'object' && !Array.isArray(expected) && !Array.isArray(actual)) {
    for (const [key, value] of Object.entries(expected)) {
      if (!(key in actual)) differences.push({ path: `${path}.${key}`, expected: 'present', actual: 'missing' });
      else compare(value, actual[key], `${path}.${key}`, differences);
    }
    return;
  }
  if (JSON.stringify(expected) !== JSON.stringify(actual)) differences.push({ path, expected, actual });
}
const cases = [];
for (const input of inputs) for (const method of ['chart13', 'chart12']) {
  const expected = await post(`${ref}/${method}`, input.params);
  const envelope = await post(`${native}/api/v1/predict/native`, { endpoint: 'astro_predictive_native', method, params: input.params });
  const actual = envelope.Result?.chart;
  if (!actual?.chart) throw Error(`Missing native ${method} result: ${JSON.stringify(envelope)}`);
  const differences = [];
  compare(expected, actual, 'result', differences);
  const groups = {};
  for (const difference of differences) {
    const group = difference.path.replace(/^result\./, '').split(/[.[]/)[0];
    groups[group] = (groups[group] || 0) + 1;
  }
  cases.push({ id: `${input.id}-${method}`, params: input.params, groups, differences });
  console.log(JSON.stringify({ id: `${input.id}-${method}`, groups, count: differences.length, examples: differences.slice(0, 8) }));
}
await mkdir('.artifacts/aux-divisional-fields-v313', { recursive: true });
await writeFile('.artifacts/aux-divisional-fields-v313/report.json', JSON.stringify({ sourceCommit: build.commit, tolerance: 0.0003, cases }, null, 2));
if (cases.some(item => item.differences.length)) process.exitCode = 1;
