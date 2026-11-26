import { mkdir, readFile, writeFile } from 'node:fs/promises';

const build = await (await fetch('http://127.0.0.1:8004/build-info.json')).json();
if (build.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw new Error('Unexpected reference build');
const fixtures = JSON.parse(await readFile('rust/horosa-western/test-data/relative-compare-options-v313.json', 'utf8')).results;
const cases = fixtures.map(({ name, params }) => ({ name, params }));
const original = cases[0].params;
cases.push({ name: 'reversed', params: { ...original, inner: original.outer, outer: original.inner } });
cases.push({ name: 'different-places', params: {
  hsys: 3, zodiacal: 0,
  inner: { date: '2000/01/01', time: '12:00:00', zone: '+08:00', lat: '39n54', lon: '116e24' },
  outer: { date: '2000/08/12', time: '06:30:00', zone: '+08:00', lat: '31n14', lon: '121e28' },
} });
async function post(url, body) {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
  const data = await response.json();
  if (!response.ok || data.err || (data.ResultCode !== undefined && Number(data.ResultCode) !== 0)) throw new Error(`${url}: ${response.status} ${JSON.stringify(data).slice(0, 300)}`);
  return data.Result ?? data;
}
function compare(reference, actual) {
  const differences = [];
  if (reference.score !== actual.score) differences.push(`score ${reference.score}/${actual.score}`);
  for (const key of ['highlights', 'challenges', 'aspects']) {
    const a = reference[key], b = actual[key];
    if (!Array.isArray(a) || !Array.isArray(b)) { differences.push(`${key} missing`); continue; }
    if (a.length !== b.length) differences.push(`${key} length ${a.length}/${b.length}`);
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      for (const field of ['a', 'b', 'aspect', 'direction']) if (a[i][field] !== b[i][field]) differences.push(`${key}[${i}].${field} ${a[i][field]}/${b[i][field]}`);
      for (const field of ['orb', 'impact']) if (!Number.isFinite(a[i][field]) || !Number.isFinite(b[i][field]) || Math.abs(a[i][field] - b[i][field]) > 0.0003) differences.push(`${key}[${i}].${field} ${a[i][field]}/${b[i][field]}`);
    }
  }
  return differences;
}
const rows = [];
for (const { name, params } of cases) {
  const [reference, local] = await Promise.all([
    post('http://127.0.0.1:8899/astroextra/relative', params),
    post('http://127.0.0.1:8090/api/v1/predict/native', { endpoint: 'astro_predictive_native', method: 'relative_score_auto', params }),
  ]);
  const errors = compare(reference, local);
  const row = { name, score: reference.score, counts: Object.fromEntries(['highlights', 'challenges', 'aspects'].map(k => [k, reference[k].length])), differences: errors.length, examples: errors.slice(0, 12) };
  rows.push(row); console.log(JSON.stringify(row));
}
await mkdir('.artifacts/relative-score-fields-v313', { recursive: true });
await writeFile('.artifacts/relative-score-fields-v313/report.json', JSON.stringify({ referenceCommit: build.commit, rows }, null, 2) + '\n');
if (rows.some(row => row.differences)) process.exitCode = 1;
