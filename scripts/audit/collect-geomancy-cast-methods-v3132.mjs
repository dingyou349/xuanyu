#!/usr/bin/env node
// Collect reproducible synthetic casts from the local 3.13.2 reference.
// Usage: node scripts/audit/collect-geomancy-cast-methods-v3132.mjs <reference-root> <new-output-file>
import { writeFile } from 'node:fs/promises';
import { createReferenceClient } from './lib/reference-client.mjs';

const [referenceRoot, output] = process.argv.slice(2);
if (!referenceRoot || !output) throw Error('Expected reference root and a new output path');
const client = await createReferenceClient(referenceRoot);
const numbers = Array.from({length: 16}, (_, index) => index + 1);
const cases = [
  ...['rng', 'dice', 'coins', 'sand', 'tablets', 'manual', 'time'].map(castMethod => ({id: castMethod, castMethod, seed: 20261106})),
  {id: 'manual_zero', castMethod: 'manual', seed: 0},
  {id: 'time_zero', castMethod: 'time', seed: 0},
  {id: 'numbers', castMethod: 'numbers', seed: 20261106, castNumbers: numbers},
];
const base = {date:'1990-01-01', time:'12:00:00', zone:'+08:00', lat:'31n14', lon:'121e28',
  year:1990, month:1, day:1, hour:12, minute:0, second:0, gender:true, hsys:0, zodiacal:0,
  ad:1, question:'audit', ascSource:'fresh_points'};
const collected = [];
for (const item of cases) {
  const {id, seed, castMethod, castNumbers} = item;
  const payload = {...base, castMethod, ...(castMethod === 'time' ? {timeSeed:seed} : {seed}),
    ...(castNumbers ? {castNumbers} : {})};
  const {status, data} = await client('/geomancy/reading', payload, true);
  if (status !== 200 || Number(data?.ResultCode) !== 0 || !data?.Result?.reading)
    throw Error(`${id}: reference request failed (HTTP ${status})`);
  const r = data.Result.reading;
  const expected = {seed:r.seed, castMethod:r.settings.cast_method, castNumbers:r.settings.cast_numbers,
    figures16:r.figures16.map(({nameEn,dots})=>({nameEn,dots})),
    ascendantFigure:r.ascendantFigure?.nameEn ?? null, ascendantSign:r.ascendantSign};
  collected.push({id, options:{seed, castMethod, ascSource:'fresh_points', ...(castNumbers ? {castNumbers:castNumbers.join(' ')} : {})}, expected});
  console.log(`${id}: ${r.seed} / ${r.settings.cast_method}`);
}
await writeFile(output, JSON.stringify({reference:'星阙 3.13.2 /geomancy/reading',cases:collected},null,2)+'\n',{flag:'wx'});
