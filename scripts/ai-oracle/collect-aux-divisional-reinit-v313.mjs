// Capture independent installed 3.13 responses for divisional reinitialization.
import { writeFile } from 'node:fs/promises';
const build = await (await fetch('http://127.0.0.1:8004/build-info.json')).json();
if (build.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference build');
const base = { date: '1990/01/01', time: '12:04:00', zone: '+08:00', lat: '30n00', lon: '120e00', hsys: 1, zodiacal: 0, ad: 1 };
const inputs = [
  { id: 'default-day', params: base },
  { id: 'default-night', params: { ...base, time: '22:04:00' } },
  { id: 'ptolemy-day', params: { ...base, hsys: 9, termsVariant: 1, triplicity: 'Ptolemaic', lotReversal: 0, sectBuffer: 'ptolemy5', lotsDocReverse: 1, orbs: { Venus: 7 } } },
  { id: 'ptolemy-night', params: { ...base, time: '22:04:00', hsys: 9, termsVariant: 1, triplicity: 'Ptolemaic', lotReversal: 0, sectBuffer: 'ptolemy5', lotsDocReverse: 1, orbs: { Venus: 7 } } },
  { id: 'scaled-orbs', params: { ...base, orbScale: 0.8, orbs: { Sun: 14, Venus: 0 } } },
  { id: 'topocentric-moon', params: { ...base, topocentricMoon: 1 } },
  { id: 'moon-above-night', params: { ...base, lotFortuneVariant: 'moonAboveNight' } },
  { id: 'sign-projection', params: { ...base, lotProjection: 'sign' } },
  { id: 'hermetic-night', params: { ...base, time: '22:04:00', hermeticLotsReversal: 0 } },
  { id: 'valens-night', params: { ...base, time: '22:04:00', erosConstruction: 'valens' } },
  { id: 'father-alt', params: { ...base, lotFatherCombustAlt: 1, underBeamsOrb: 180 } },
  { id: 'combined', params: { ...base, topocentricMoon: 1, lotReversal: 0, lotProjection: 'sign', erosConstruction: 'valens' } },
];
const cases = [];
for (const input of inputs) for (const method of ['chart13', 'chart12', 'harmonic', 'draconic']) {
  const isExtra = ['harmonic', 'draconic'].includes(method);
  const endpoint = isExtra ? `astroextra/${method}` : method;
  const response = await fetch(`http://127.0.0.1:8899/${endpoint}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input.params), signal: AbortSignal.timeout(120000) });
  const result = await response.json();
  const chart = isExtra ? result.chart : result;
  if (!response.ok || !Array.isArray(chart?.chart?.objects) || !Array.isArray(chart.lots)) throw Error(`${input.id}/${method}: invalid reference result`);
  if (!isExtra && (!chart.surround || !chart.guoStarSect)) throw Error(`${input.id}/${method}: missing auxiliary tables`);
  cases.push({ id: `${input.id}-${method}`, method, params: input.params,
    objects: chart.chart.objects.map(({ id, lon, house, _orbOverride, _orbScale }) => ({ id, lon, house, ...(_orbOverride === undefined ? {} : { _orbOverride }), ...(_orbScale === undefined ? {} : { _orbScale }) })),
    lots: chart.lots.map(({ id, lon, house }) => ({ id, lon, house })),
    ...(isExtra ? { positions: result.positions } : {}),
    surround: chart.surround, guoStarSect: chart.guoStarSect });
}
await writeFile('rust/horosa-western/test-data/aux-divisional-reinit-v313.json', JSON.stringify({ sourceCommit: build.commit, cases }, null, 2) + '\n');
console.log(`Saved ${cases.length} real reference cases`);
