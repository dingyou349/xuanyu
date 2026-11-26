#!/usr/bin/env node
// Collect deterministic Sikidy results from the local 3.13.2 reference.
// Usage: node scripts/audit/collect-geomancy-sikidy-v3132.mjs <reference-root> <new-output-file>
import { writeFile } from 'node:fs/promises';
import { createReferenceClient } from './lib/reference-client.mjs';

const [root, output] = process.argv.slice(2);
if (!root || !output) throw Error('Expected reference root and a new output path');
const client = await createReferenceClient(root);
const base = { date:'1990-01-01', time:'12:00:00', zone:'+08:00', lat:'31n14', lon:'121e28',
  year:1990, month:1, day:1, hour:12, minute:0, second:0, gender:true, hsys:0, zodiacal:0,
  ad:1, question:'audit', castMethod:'manual' };
const cases = [];
async function collect(id, options) {
  // The reference uses `seed || manualSeed`; supply both to retain zero.
  const payload = {...base, ...options, manualSeed:options.seed, tradition:'sikidy'};
  if (options.castMethod === 'numbers') payload.castNumbers = options.castNumbers.split(' ').map(Number);
  const {status, data} = await client('/geomancy/reading', payload, true);
  const reading = data?.Result?.reading;
  if (status !== 200 || Number(data?.ResultCode) !== 0 || !reading?.sikidy || reading.seed !== options.seed)
    throw Error(`${id}: invalid reference response or seed, HTTP ${status}`);
  return {id, options:{...options,tradition:'sikidy'}, expected:{sikidy:reading.sikidy,
    settings:{chart_mode:reading.settings.chart_mode,mark_style:reading.settings.mark_style},
    figures16:reading.figures16.map(({nameEn,dots}) => ({nameEn,dots}))}};
}
for (const seed of [0,1,2,42,100200,19900101,2147483647]) {
  cases.push(await collect(`seed-${seed}`,{seed,castMethod:'manual'}));
}
for (const seed of [0,42]) for (const houseProjection of ['sequential','astro_bytwelves']) {
  for (const planetaryChart of [false,true]) {
    cases.push(await collect(`options-${seed}-${houseProjection}-${planetaryChart}`,{seed,castMethod:'manual',
      houseProjection,ascSource:'fresh_points',planetaryChart}));
  }
}
for (const seed of [0,42]) cases.push(await collect(`numbers-${seed}`,{seed,castMethod:'numbers',
  castNumbers:Array.from({length:16},(_,i)=>i+1).join(' '),houseProjection:'astro_bytwelves',planetaryChart:true}));
if (!cases.some(item => item.expected.sikidy.red_sikidy)) throw Error('Missing red Sikidy reference case');
await writeFile(output, JSON.stringify({reference:'Starque 3.13.2 /geomancy/reading',cases},null,2)+'\n',{flag:'wx'});
console.log(`${cases.length} cases, including red Sikidy`);
