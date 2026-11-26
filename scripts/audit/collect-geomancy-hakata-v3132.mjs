#!/usr/bin/env node
// Collect synthetic, deterministic Hakata casts from the local 3.13.2 oracle.
// Usage: node scripts/audit/collect-geomancy-hakata-v3132.mjs <reference-root> <new-output-file>
import { writeFile } from 'node:fs/promises';
import { createReferenceClient } from './lib/reference-client.mjs';

const [root, output] = process.argv.slice(2);
if (!root || !output) throw Error('Expected reference root and a new output path');
const client = await createReferenceClient(root);
const base = { date:'1990-01-01', time:'12:00:00', zone:'+08:00', lat:'31n14', lon:'121e28',
  year:1990, month:1, day:1, hour:12, minute:0, second:0, gender:true, hsys:0, zodiacal:0,
  ad:1, question:'audit', castMethod:'manual' };
const collected = [];
async function collect(id, options) {
  // Reference's `seed || manualSeed` drops numeric zero from `seed`.
  // Supply both so non-manual casts with seed 0 remain reproducible.
  const payload = {...base, ...options, manualSeed:options.seed, tradition:'hakata'};
  if (options.castMethod === 'numbers') payload.castNumbers = options.castNumbers.split(' ').map(Number);
  const {status, data} = await client('/geomancy/reading', payload, true);
  const r = data?.Result?.reading;
  if (status !== 200 || Number(data?.ResultCode) !== 0 || !r?.hakata || r.seed !== options.seed)
    throw Error(`${id}: invalid reference response or seed, HTTP ${status}`);
  return {id, options:{...options, tradition:'hakata'}, expected:{hakata:r.hakata,
    settings:{chart_mode:r.settings.chart_mode, mark_style:r.settings.mark_style},
    figures16:r.figures16.map(({nameEn,dots}) => ({nameEn,dots}))}};
}
// Cover every possible four-tablet result with actual reference requests.
const seen = new Set();
for (let seed = 0; seed < 300 && seen.size < 16; seed++) {
  const item = await collect(`seed-${seed}`, {seed,castMethod:'manual'});
  if (!seen.has(item.expected.hakata.int)) { seen.add(item.expected.hakata.int); collected.push(item); }
}
if (seen.size !== 16) throw Error(`Only ${seen.size}/16 tablet patterns observed`);
for (const seed of [0,42,2147483647]) for (const projection of ['sequential','astro_bytwelves']) {
  for (const planetaryChart of [false,true]) {
    collected.push(await collect(`options-${seed}-${projection}-${planetaryChart}`, {seed,castMethod:'manual',
      houseProjection:projection, ascSource:'fresh_points', planetaryChart}));
  }
}
for (const seed of [0,42]) collected.push(await collect(`numbers-${seed}`, {seed,castMethod:'numbers',
  castNumbers:Array.from({length:16},(_,i)=>i+1).join(' '),houseProjection:'astro_bytwelves',planetaryChart:true}));
await writeFile(output, JSON.stringify({reference:'星阙 3.13.2 /geomancy/reading',cases:collected},null,2)+'\n',{flag:'wx'});
console.log(`${collected.length} cases, all 16 tablet patterns`);
