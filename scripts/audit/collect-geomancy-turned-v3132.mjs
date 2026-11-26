#!/usr/bin/env node
// Collect synthetic turned-house cases from the 3.13.2 reference service.
// Usage: node scripts/audit/collect-geomancy-turned-v3132.mjs <reference-root> <new-output-file>
import { writeFile } from 'node:fs/promises';
import { createReferenceClient } from './lib/reference-client.mjs';

const [referenceRoot, output] = process.argv.slice(2);
if (!referenceRoot || !output) throw Error('Expected reference root and a new output path');
const client = await createReferenceClient(referenceRoot);
const base = {date:'1990-01-01', time:'12:00:00', zone:'+08:00', lat:'31n14', lon:'121e28',
  year:1990, month:1, day:1, hour:12, minute:0, second:0, gender:true, hsys:0, zodiacal:0,
  ad:1, question:'audit', castMethod:'manual'};
const cases = [], inputs = [];
for (let turn = 1; turn <= 12; turn++) for (const reconcilerMode of ['judge_first_mother', 'judge_querent_significator']) {
  inputs.push({id:`turn_${turn}_${reconcilerMode}`, options:{seed:20261106 + (turn % 3), turnTo:turn,
    quesitedHouse:((turn * 4) % 12) + 1, reconcilerMode,
    housePlacement:['sequential','angular','golden_dawn'][turn % 3], wrapHouses:turn % 2 === 0}});
}
for (let house = 1; house <= 12; house++) inputs.push({id:`topic_${house}`,options:{seed:42,turnTo:7,quesitedHouse:house,reconcilerMode:'judge_querent_significator'}});
inputs.push({id:'no_reconciler',options:{seed:42,turnTo:12,quesitedHouse:6,reconciler:false}});
inputs.push({id:'alternate_names',options:{seed:7,turnTo:3,quesitedHouse:8,namesSystem:'arabic',numberSystem:'abjad',zodiacSystem:'planetary'}});
for (const {id,options} of inputs) {
  const {status, data} = await client('/geomancy/reading', {...base, ...options}, true);
  if (status !== 200 || Number(data?.ResultCode) !== 0 || !data?.Result?.reading?.derived)
    throw Error(`${id}: reference request failed (HTTP ${status})`);
  const r = data.Result.reading;
  const expected = { derived:r.derived, reconciler:r.reconciler, reconHouse:r.settings.reconciler_house,
    reconCoincides:r.settings.reconciler_modes_coincide, reconParity:r.technique.reconciler_parity,
    tenancy:r.technique.tenancy };
  cases.push({id,options,expected});
  console.log(`${id}: ${r.derived.derived_quesited_house}`);
}
await writeFile(output, JSON.stringify({reference:'星阙 3.13.2 /geomancy/reading',cases},null,2)+'\n',{flag:'wx'});
