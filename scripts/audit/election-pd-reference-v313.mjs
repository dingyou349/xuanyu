// Compare the reference chart service and the local predictive endpoint for
// the same synthetic natal input and election-date window.
import { mkdir, writeFile } from 'node:fs/promises';

const referenceWeb = process.env.HOROSA_REFERENCE_WEB || 'http://127.0.0.1:8004';
const referenceChart = process.env.HOROSA_REFERENCE_CHART || 'http://127.0.0.1:8899';
const local = process.env.HOROSA_AUDIT_LOCAL || 'http://127.0.0.1:8096';
const expectedBuild = '7d09acb4b75bd1312a312fbee168497a3f59d70a';
const params = {
  date: '1990/01/01', time: '12:00:00', zone: '+08:00',
  lat: '30n00', lon: '120e00', ad: 1, hsys: 1, zodiacal: 1,
  siderealAyanamsa: 'lahiri', tradition: 1, predictive: 1,
  includePrimaryDirection: true, pdtype: 0, showPdBounds: 0,
  pdMethod: 'core_alchabitius', pdTimeKey: 'Ptolemy', pdDirect: 1,
  pdConverse: 0, pdAntiscia: 0, pdTerms: 0, pdaspects: [0, 60, 90, 120, 180],
};
const electionDate = '2026-11-04';
const windowDays = 240;

async function jsonRequest(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(120000) });
  const result = await response.json();
  if (!response.ok || result?.err || (result?.ResultCode != null && Number(result.ResultCode) !== 0)) {
    throw new Error(`${url}: HTTP ${response.status} ${JSON.stringify(result).slice(0, 300)}`);
  }
  return result;
}
const post = (url, body) => jsonRequest(url, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});
const build = await jsonRequest(`${referenceWeb}/build-info.json`);
if (build.commit !== expectedBuild) throw new Error(`Unexpected reference build: ${build.commit}`);
const [reference, native] = await Promise.all([
  post(`${referenceChart}/`, params),
  post(`${local}/api/v1/predict/native`, { endpoint: 'astro_predictive_native', method: 'primary_direction', params }),
]);
const referenceRows = reference?.predictives?.primaryDirection;
const nativeRows = native?.Result?.pd;
if (!Array.isArray(referenceRows) || !Array.isArray(nativeRows)) throw new Error('Primary-direction rows missing from a response');

const electionMs = Date.parse(`${electionDate}T00:00:00Z`);
function inWindow(row) {
  if (!Array.isArray(row) || row.length < 5 || typeof row[4] !== 'string') throw new Error('Malformed primary-direction row');
  const date = row[4].split(/[ T]/)[0];
  const ms = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(ms)) throw new Error(`Invalid primary-direction date: ${row[4]}`);
  return Math.abs((ms - electionMs) / 86400000) <= windowDays;
}
const expected = referenceRows.filter(inWindow);
const actual = nativeRows.filter(inWindow);
const differences = [];
if (expected.length !== 2 || actual.length !== expected.length) differences.push(`window row counts: ${expected.length}/${actual.length}`);
for (let i = 0; i < Math.min(expected.length, actual.length); i++) {
  if (!Number.isFinite(expected[i][0]) || !Number.isFinite(actual[i][0]) || Math.abs(expected[i][0] - actual[i][0]) > 1e-9) differences.push(`row ${i}: arc differs`);
  for (let field = 1; field < 5; field++) if (expected[i][field] !== actual[i][field]) differences.push(`row ${i}: field ${field} differs`);
}
const report = { referenceBuild: build.commit, params, electionDate, windowDays,
  referenceTotal: referenceRows.length, nativeTotal: nativeRows.length,
  referenceRows: expected, nativeRows: actual, differences };
await mkdir('.artifacts/election-pd-reference-v313', { recursive: true });
await writeFile('.artifacts/election-pd-reference-v313/report.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
if (differences.length) process.exitCode = 1;
