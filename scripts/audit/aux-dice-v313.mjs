// Compare the auxiliary dice endpoint with the installed 3.13 service.
import { mkdir, writeFile } from 'node:fs/promises';
import { createReferenceClient } from './lib/reference-client.mjs';

const root = 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const build = await (await fetch('http://127.0.0.1:8004/build-info.json')).json();
if (build.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference build');
const reference = await createReferenceClient(root);
const base = { date: '2026-11-03', time: '23:50:00', zone: '+08:00', lat: '30n00', lon: '120e00',
  hsys: 1, zodiacal: 0, tradition: 0, ad: 1, planet: 'South Node', sign: 'Aquarius', house: 6 };
const cases = [
  { id: 'node-default', params: base },
  { id: 'sun-default', params: { ...base, planet: 'Sun', sign: 'Gemini', house: 4 } },
  { id: 'node-virtual', params: { ...base, virtualPointReceiveAsp: true } },
  { id: 'sun-virtual', params: { ...base, planet: 'Sun', sign: 'Gemini', house: 4, virtualPointReceiveAsp: true } },
  { id: 'sidereal', params: { ...base, zodiacal: 1, siderealAyanamsa: 'lahiri', planet: 'Moon', sign: 'Cancer', house: 2 } },
  { id: 'true-node', params: { ...base, westNodeType: 'true' } },
  { id: 'topocentric-moon', params: { ...base, planet: 'Moon', sign: 'Cancer', house: 2, topocentricMoon: 1 } },
  { id: 'no-cusp-advance', params: { ...base, planet: 'Sun', sign: 'Gemini', house: 4, houseCuspAdvance: 0 } },
  { id: 'aspect-orbs', params: { ...base, planet: 'Moon', sign: 'Cancer', house: 2, orbSystem: 'byAspect', luminaryOrbBonus: 20 } },
  { id: 'apparent-day', params: { ...base, planet: 'Sun', sign: 'Gemini', house: 4, sectBuffer: 'apparent' } },
  { id: 'daytime', params: { ...base, time: '12:00:00', planet: 'Mars', sign: 'Virgo', house: 9 } },
];
const report = [];
const chartSummary = result => Object.fromEntries(['chart', 'diceChart'].map(name => {
  const c = result?.[name]?.chart;
  return [name, { isDiurnal: c?.isDiurnal, objects: (c?.objects || []).map(o => ({ id: o.id, lon: o.lon, house: o.house })).sort((a, b) => a.id.localeCompare(b.id)),
    houses: (c?.houses || []).map(h => ({ id: h.id, lon: h.lon, size: h.size })).sort((a, b) => Number(a.id.slice(5)) - Number(b.id.slice(5))) }];
}));
function differences(a, b, path = '') {
  if (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-8) return [];
  if (a === b) return [];
  if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap(key => differences(a[key], b[key], `${path}/${key}`));
  }
  return [{ path, expected: a, actual: b }];
}
for (const { id, params } of cases) {
  const expected = await reference('/predict/dice', params);
  const response = await fetch(`${process.env.HOROSA_AUDIT_LOCAL || 'http://127.0.0.1:8090'}/api/v1/predict/dice`, { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify(params), signal: AbortSignal.timeout(120000) });
  const actual = await response.json();
  const expectedResult = expected.data.Result ?? expected.data;
  const actualResult = actual.Result ?? actual;
  const item = { id, expectedStatus: expected.status, actualStatus: response.status, expected: chartSummary(expectedResult),
    actual: chartSummary(actualResult), expectedNatalAspects: expectedResult?.chart?.aspects?.normalAsp?.[params.planet],
    actualNatalAspects: actualResult?.chart?.aspects?.normalAsp?.[params.planet], actualMessage: actual.message };
  item.differences = [
    ...differences(item.expected, item.actual),
    ...differences(item.expectedNatalAspects, item.actualNatalAspects, '/natalAspects'),
  ];
  report.push(item);
  console.log(JSON.stringify({ id, expectedStatus: expected.status, actualStatus: response.status,
    differenceCount: item.differences.length, examples: item.differences.slice(0, 6), actualMessage: item.actualMessage }));
}
await mkdir('.artifacts/aux-dice-v313', { recursive: true });
await writeFile('.artifacts/aux-dice-v313/report.json', JSON.stringify(report, null, 2));
if (report.some(item => item.expectedStatus !== item.actualStatus || item.differences.length)) {
  throw Error('Dice response differs from the reference; inspect the report');
}
