// Compare the actual seven-planet Babylonian chart base with the installed 3.13 service.
import { mkdir, writeFile } from 'node:fs/promises';
import { createReferenceClient } from './lib/reference-client.mjs';

const root = 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const build = await (await fetch('http://127.0.0.1:8004/build-info.json')).json();
if (build.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference build');
const reference = await createReferenceClient(root);
const base = { date: '1989/12/31', time: '12:00:00', zone: '+08:00', lat: '26n04', lon: '119e19', ad: 1, hsys: 0,
  zodiacal: 1, siderealAyanamsa: 'aldebaran_15tau', tradition: 1, predictive: 0 };
const cases = [
  { id: 'reference-sample', params: base },
  { id: 'modern-west', params: { ...base, date: '2026/11/03', time: '06:45:21', zone: '-05:00', lat: '40n43', lon: '74w00' } },
  { id: 'southern', params: { ...base, date: '1950/05/22', time: '23:14:10', zone: '+10:00', lat: '33s52', lon: '151e12', hsys: 1 } },
  { id: 'historical-bce', params: { ...base, date: '0300/04/09', ad: -1, time: '05:40:00', zone: '+03:00', lat: '32n33', lon: '44e25' } },
];
const planets = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
const rows = [];
for (const { id, params } of cases) {
  const expected = await reference('/chart', params);
  const res = await fetch('http://127.0.0.1:8090/api/v1/pc/operations', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ version: 1, operation: 'astro.chart', params }), signal: AbortSignal.timeout(120000) });
  const actual = await res.json();
  const a = expected.data?.Result, b = actual?.response?.Result;
  if (!a?.chart?.objects || !b?.chart?.objects) throw Error(`${id}: missing chart ${expected.status}/${res.status} ${JSON.stringify(actual).slice(0, 500)}`);
  const objects = result => Object.fromEntries(result.chart.objects.filter(o => planets.includes(o.id)).map(o => [o.id, o]));
  const left = objects(a), right = objects(b), differences = [];
  for (const planet of planets) {
    for (const field of ['lon', 'lat', 'lonspeed']) {
      const x = left[planet]?.[field], y = right[planet]?.[field];
      if (typeof x !== 'number' || typeof y !== 'number' || Math.abs(x - y) > 1e-8) differences.push({ planet, field, expected: x, actual: y });
    }
  }
  const row = { id, expectedStatus: expected.status, actualStatus: res.status, differences };
  rows.push(row); console.log(JSON.stringify(row));
}
await mkdir('.artifacts/aux-babylon-v313', { recursive: true });
await writeFile('.artifacts/aux-babylon-v313/report.json', JSON.stringify(rows, null, 2));
if (rows.some(row => row.expectedStatus !== 200 || row.actualStatus !== 200 || row.differences.length)) process.exitCode = 1;
