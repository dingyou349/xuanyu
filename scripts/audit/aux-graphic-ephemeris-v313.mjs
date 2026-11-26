// Compare the daily data used by the graphic ephemeris with the installed 3.13 service.
import { mkdir, writeFile } from 'node:fs/promises';
import { createReferenceClient, exactDifferences } from './lib/reference-client.mjs';

const root = 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const build = await (await fetch('http://127.0.0.1:8004/build-info.json')).json();
if (build.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference build');
const reference = await createReferenceClient(root, 'http://127.0.0.1:9999', 'http://127.0.0.1:8899');
const base = { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00',
  hsys: 1, zodiacal: 0, startTime: '00:00:00', endTime: '00:00:00', includeTransits: false };
const planets = ['Sun', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'];
const cases = [
  { id: 'default-year', params: { ...base, startDate: '2026/11/03', endDate: '2027/11/02', planets } },
  { id: 'moon-leap', params: { ...base, startDate: '2024/02/25', endDate: '2024/03/03', planets: ['Moon', ...planets] } },
  { id: 'sidereal', params: { ...base, zodiacal: 1, siderealAyanamsa: 'lahiri',
    startDate: '2025/01/01', endDate: '2025/01/15', planets } },
];
const report = [];
for (const { id, params } of cases) {
  const expected = await reference('/astroextra/ephemeris', params);
  const response = await fetch('http://127.0.0.1:8090/api/v1/predict/native', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ endpoint: 'astroextra/ephemeris', params }), signal: AbortSignal.timeout(120000),
  });
  const actual = await response.json();
  const rows = (expected.data.Result ?? expected.data)?.dailyPositions;
  if (expected.status !== 200 || !response.ok || actual.ResultCode !== 0 || !Array.isArray(rows) || !Array.isArray(actual.Result?.dailyPositions)) {
    throw Error(`${id}: missing daily positions`);
  }
  const diff = exactDifferences(rows, actual.Result.dailyPositions);
  report.push({ id, days: rows.length, diff });
  console.log(JSON.stringify(report.at(-1)));
}
await mkdir('.artifacts/aux-graphic-ephemeris', { recursive: true });
await writeFile('.artifacts/aux-graphic-ephemeris/report.json', JSON.stringify(report, null, 2));
if (report.some(item => item.diff.count)) process.exitCode = 1;
