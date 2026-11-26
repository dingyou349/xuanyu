#!/usr/bin/env node
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';
const client=await createReferenceClient(path.resolve('.data/reference-v312/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c'));
const out=path.resolve(process.argv[2]||'.artifacts/v312-india-edges');
await mkdir(out,{recursive:true});
const base={date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:39.9,longitude:116.4,gender:'male',hsys:0,zodiacal:0};
const date='2026-10-29';
const cases=[
  ['d1-default',{}], ...[2,5,7,8,9,11,12,30,60].map(chartnum=>[`D${chartnum}`,{options:{chartnum}}]),
  ['kp-frame',{options:{chartnum:9,indiaAyanamsa:'krishnamurti',indiaHsys:3,indiaNodeType:'true'}}],
  ['non-default-avastha',{options:{dashaVariants:JSON.stringify({deeptadiKhala:'debilitation'})}}],
  ['varga-stream',{options:{chartnum:5,vargaSet:'1,5,8,9,11',vargaVariant:JSON.stringify({5:'parashara',11:'cyclic'})}}],
  ...['yogini','ashtottari','tribhagi','chara'].map(dashaSystem=>[`system-${dashaSystem}`,{options:{dashaSystem,dashaYearLength:360}}]),
  ['seed-asc',{options:{dashaSeed:'asc'}}], ['birth-zone-india',{zone:'+05:30'}], ['birth-zone-west',{zone:'-07:00'}],
  ['pre-reform',{date:'1500-02-29'}], ['reform-before',{date:'1582-10-04',time:'23:30:00'}],
  ['reform-after',{date:'1582-10-15',time:'00:30:00'}], ['bce',{date:'-0044-03-15'}],
  ['custom-transit',{options:{transitDate:'2030-01-01',dashaSystem:'yogini'}}],
];
const report={generatedAt:new Date().toISOString(),reference:'v3.12.0 e31e684315804409818fcc9a89f7e7d714b03b19',cases:[]};
const direction=(n,lat)=>{const m=Math.round(Math.abs(n)*60);return `${Math.floor(m/60)}${lat?n<0?'s':'n':n<0?'w':'e'}${String(m%60).padStart(2,'0')}`;};
for(const [id,patch] of cases) {
  const params={...base,...patch,options:{transitDate:date,...patch.options}};
  const referenceParams={date:params.date,time:params.time,zone:params.zone,lat:direction(params.latitude,true),lon:direction(params.longitude,false),gender:params.gender==='male',hsys:params.hsys,zodiacal:params.zodiacal,ad:1,...params.options};
  const row={id};
  try {
    const source=await client('/india/chart',referenceParams);
    const response=await fetch('http://127.0.0.1:8090/api/v1/charts/calculate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'india',name:'边界对照',params}),signal:AbortSignal.timeout(120000)});
    const target=await response.json();
    row.referenceStatus=source.status;row.migratedStatus=response.status;
    if(source.status!==200||String(source.data.ResultCode)!=='0'||!response.ok) {
      row.status='error';row.error={reference:source.data,migrated:target};
    } else {
      row.differences=exactDifferences(source.data.Result,target.result);
      row.status=row.differences.count?'different':'exact';
      await writeFile(path.join(out,`${id}.json`),JSON.stringify({params,referenceParams,reference:source.data.Result,migrated:target.result}));
    }
  }catch(error){row.status='error';row.error=String(error);}
  report.cases.push(row);
  await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(`${id}: ${row.status}${row.differences?.count?` (${row.differences.count})`:''}`);
}
if(report.cases.some(row=>row.status!=='exact'))process.exitCode=1;
