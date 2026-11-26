#!/usr/bin/env node
// Collect deterministic synthetic planetary geomancy cases from local 3.13.2.
// Usage: node scripts/audit/collect-geomancy-planetary-v3132.mjs <reference-root> <new-output-file>
import { writeFile } from 'node:fs/promises';
import { createReferenceClient } from './lib/reference-client.mjs';
const [root, output] = process.argv.slice(2);
if (!root || !output) throw Error('Expected reference root and a new output path');
const client = await createReferenceClient(root);
const base = {date:'1990-01-01', time:'12:00:00', zone:'+08:00', lat:'31n14', lon:'121e28',
  year:1990, month:1, day:1, hour:12, minute:0, second:0, gender:true, hsys:0, zodiacal:0,
  ad:1, question:'audit', castMethod:'manual'};
const cases=[];
for (const seed of [0,1,42,2147483647]) for (const table of ['classical','planetary_alt'])
  for (const nodes of [false,true]) for (const extras of [false,true])
    cases.push({id:`${seed}-${table}-${nodes}-${extras}`,options:{seed,castMethod:'manual',
      planetaryChart:true,planetaryChartZodiac:table,planetaryChartNodes:nodes,planetaryChartExtras:extras}});
for (const table of ['classical','planetary_alt']) for (const seed of [7,20261106]) {
  cases.push({id:`numbers-${seed}-${table}`, options:{seed,castMethod:'numbers',castNumbers:Array.from({length:16},(_,i)=>i+1).join(' '),
    ascSource:'fresh_points',planetaryChart:true,planetaryChartZodiac:table,planetaryChartNodes:true,planetaryChartExtras:true}});
}
for (const seed of [0,42]) cases.push({id:`off-${seed}`,options:{seed,castMethod:'manual',
  planetaryChart:false,planetaryChartZodiac:'planetary_alt',planetaryChartNodes:true,planetaryChartExtras:true}});
const collected=[];
for (const {id,options} of cases) {
  const payload={...base,...options};
  if (options.castMethod === 'numbers') payload.castNumbers=options.castNumbers.split(' ').map(Number);
  const {status,data}=await client('/geomancy/reading',payload,true);
  if(status!==200 || Number(data?.ResultCode)!==0 || !data?.Result?.reading) throw Error(`${id}: HTTP ${status}`);
  const r=data.Result.reading;
  collected.push({id,options,expected:{planetaryChart:r.planetaryChart ?? null,
    settings:Object.fromEntries(['planetary_chart','planetary_chart_zodiac','planetary_chart_nodes','planetary_chart_extras'].map(k=>[k,r.settings[k]])),
    figures16:r.figures16.map(({nameEn,dots})=>({nameEn,dots}))}});
  console.log(id);
}
await writeFile(output,JSON.stringify({reference:'星阙 3.13.2 /geomancy/reading',cases:collected},null,2)+'\n',{flag:'wx'});
