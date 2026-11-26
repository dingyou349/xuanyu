#!/usr/bin/env node
// Collect the six-line chart's calendar inputs from the local 3.13.2 reference.
// Usage: node scripts/audit/collect-liuyao-time-v3132.mjs <reference-root> <new-output-file>
import { writeFile } from 'node:fs/promises';
import { createReferenceClient } from './lib/reference-client.mjs';

const [root, output] = process.argv.slice(2);
if (!root || !output) throw Error('Expected reference root and a new output path');
const client = await createReferenceClient(root);
const samples = [
  {id:'far-from-zone-meridian', date:'2026-11-06',time:'12:10:00',zone:'+08:00',lon:'0e00'},
  {id:'late-zi-boundary', date:'2026-11-06',time:'23:05:00',zone:'+08:00',lon:'116e24'},
  {id:'half-hour-zone-cross-midnight', date:'1990-05-18',time:'00:05:00',zone:'+05:30',lon:'73e30'},
  {id:'west-longitude-year-boundary', date:'2025-01-01',time:'00:10:00',zone:'-05:00',lon:'74w00'},
];
const cases = [];
async function collect(id, fields) {
  const input = {lat:'30n00',gender:1,ad:1,after23NewDay:1,lateZiHourUseNextDay:1,...fields};
  const {status,data} = await client('/nongli/time', input);
  const result = data?.Result;
  const keys = ['year','yearJieqi','monthGanZi','dayGanZi','time','monthInt','dayInt','leap','birth'];
  if (status !== 200 || Number(data?.ResultCode) !== 0 || !result || keys.some(k=>result[k] === undefined))
    throw Error(`${id}: invalid reference response`);
  const expected = Object.fromEntries(keys.map(k=>[k,result[k]]));
  for (const key of ['solarTime','clockTime']) if (result[key] !== undefined) expected[key] = result[key];
  cases.push({id,input,expected});
}
for (const {id,...fields} of samples) for (const timeAlg of [0,1,2,3])
  await collect(`${id}-alg-${timeAlg}`,{...fields,timeAlg});
for (const after23NewDay of [0,1]) for (const lateZiHourUseNextDay of [0,1])
  await collect(`late-zi-direct-${after23NewDay}-${lateZiHourUseNextDay}`,{
    date:'2026-11-06',time:'23:05:00',zone:'+08:00',lon:'120e00',timeAlg:1,
    after23NewDay,lateZiHourUseNextDay});
await writeFile(output,JSON.stringify({reference:'Starque 3.13.2 /nongli/time',cases},null,2)+'\n',{flag:'wx'});
console.log(`${cases.length} calendar cases collected`);
