// Decimal location overrides in the reference dial retain seconds of arc.
import { createReferenceClient, exactDifferences } from './lib/reference-client.mjs';
const root = 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const reference = await createReferenceClient(root);
const cases = [
  { latitude: 0, longitude: -73.985, lat: '0n00:00', lon: '73w59:06' },
  { latitude: 40.75, longitude: -73.985, lat: '40n45:00', lon: '73w59:06' },
  { latitude: -33.8688, longitude: 151.2093, lat: '33s52:07.68', lon: '151e12:33.48' },
];
for (const item of cases) {
  const base = { date: '2024/01/02', time: '12:34:00', zone: '+08:00', hsys: 1, zodiacal: 0, gender: true,
    guolaoLifeMode: 'asc', gpsLat: item.latitude, gpsLon: item.longitude };
  const refParams = { ...base, lat: item.latitude, lon: item.longitude };
  const localParams = { ...base, lat: item.lat, lon: item.lon };
  for (const [endpoint, operation, fields] of [
    ['/chart', 'astro.chart', ['chart.objects', 'chart.houses']],
    ['/germany/midpoint', 'astro.germany', ['tnp', 'midpoints']],
  ]) {
    const [expected, actual] = await Promise.all([
      reference(endpoint, refParams),
      fetch('http://127.0.0.1:8090/api/v1/pc/operations', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ version: 1, operation, params: localParams }) }).then(async response => {
          if (!response.ok) throw Error(`Local ${operation}: HTTP ${response.status}`);
          return response.json();
        }),
    ]);
    if (expected.status !== 200 || expected.data.ResultCode !== 0 || actual.response?.ResultCode !== 0)
      throw Error(`Missing result for ${endpoint}`);
    for (const field of fields) {
      const pick = value => field.split('.').reduce((value, key) => value?.[key], value);
      const left = pick(expected.data.Result), right = pick(actual.response.Result);
      if (!Array.isArray(left) || !Array.isArray(right)) throw Error(`Missing ${field} for ${endpoint}`);
      const differences = exactDifferences(left, right);
      console.log(JSON.stringify({ coordinates: [item.latitude, item.longitude], endpoint, field, differences }));
      if (differences.count) process.exitCode = 1;
    }
  }
}
