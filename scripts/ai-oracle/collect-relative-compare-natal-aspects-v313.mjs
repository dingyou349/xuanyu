import { writeFile } from 'node:fs/promises';

const pair = {
  inner: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '26n04', lon: '119e19' },
  outer: { date: '1987/03/15', time: '12:00:00', zone: '+08:00', lat: '26n04', lon: '119e19' },
};
const cases = [
  ['default', { hsys: 0, zodiacal: 0 }],
  ['sidereal', { hsys: 3, zodiacal: 1, siderealAyanamsa: 'fagan_bradley', westNodeType: 'true' }],
  ['aspect_orbs', { hsys: 0, zodiacal: 0, orbSystem: 'byAspect', luminaryOrbBonus: 20 }],
  ['whole_sign', { hsys: 0, zodiacal: 0, orbSystem: 'wholeSignMoiety', luminaryOrbBonus: 15 }],
];
const results = [];
for (const [name, options] of cases) {
  const params = { ...pair, ...options };
  const response = await fetch('http://127.0.0.1:8899/modern/relative', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(params), signal: AbortSignal.timeout(120000),
  });
  const result = await response.json();
  if (!response.ok || result.err || !result.inner?.aspects?.normalAsp || !result.outer?.aspects?.normalAsp) {
    throw new Error(`${name}: ${response.status} ${JSON.stringify(result).slice(0, 200)}`);
  }
  results.push({ name, params, expected: { inner: result.inner.aspects, outer: result.outer.aspects } });
}
await writeFile('rust/horosa-western/test-data/relative-compare-natal-aspects-v313.json',
  JSON.stringify({ source: 'Windows 3.13 /modern/relative', cases: results }, null, 2) + '\n');
console.log(`Captured ${results.length} reference cases`);
